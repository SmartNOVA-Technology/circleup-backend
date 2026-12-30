import { LifecycleCompatibility } from '../../database/lifecycle-compatibility.js';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID, createHash } from 'node:crypto';
import { mkdtemp, chmod, rm } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { DatabaseService } from '../../database/database.module.js';
import { PrivateObjectStore, MalwareScanner } from './adapters.js';
import { MAX_FILE_BYTES } from './policy.js';
import { FileFormatError } from './formats.js';
import { verifyIsolated } from './format-runner.js';
import { fileEvent, lockFile } from './binding.js';
import { dbTime } from '../chat/chat.service.js';
import type { FileScanJob } from '../../generated/prisma/client.js';
class IntegrityError extends Error {}
@Injectable()
export class FileScanWorker {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
    private readonly store: PrivateObjectStore,
    private readonly scanner: MalwareScanner,
    private readonly compatibility: LifecycleCompatibility,
  ) {}
  settings() {
    const max = Number(this.config.get('FILE_SCAN_MAX_ATTEMPTS')),
      timeout = Number(this.config.get('FILE_SCAN_TIMEOUT_MS')),
      lease = Number(this.config.get('FILE_SCAN_LEASE_MS')),
      retry = Number(this.config.get('FILE_SCAN_RETRY_SECONDS'));
    if (
      !this.store.enabled() ||
      !this.scanner.enabled() ||
      ![max, timeout, lease, retry].every(Number.isInteger) ||
      max < 1 ||
      timeout < 1 ||
      lease <= timeout ||
      retry < 1
    )
      return null;
    return { max, timeout, lease, retry };
  }
  async runOne() {
    const settings = this.settings();
    if (!settings) return false;
    const token = randomUUID();
    const job = await this.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        FileScanJob[]
      >`SELECT * FROM "FileScanJob" WHERE state IN ('QUEUED','RETRY','LEASED') AND "availableAt"<=clock_timestamp() AND (state<>'LEASED' OR "leaseUntil"<=clock_timestamp()) ORDER BY "availableAt",id FOR UPDATE SKIP LOCKED LIMIT 1`;
      if (!rows[0]) return null;
      const now = await dbTime(tx);
      const leased = await tx.fileScanJob.update({
        where: { id: rows[0].id },
        data: {
          state: 'LEASED',
          leaseToken: token,
          leaseUntil: new Date(now.getTime() + settings.lease),
          attempts: { increment: 1 },
        },
      });
      const file = await tx.storedFile.findUniqueOrThrow({
        where: { id: leased.fileId },
      });
      return {
        ...leased,
        compatibilityCapture: await this.compatibility.capture(
          tx,
          [file.ownerUserId],
          file.workspaceId,
        ),
      };
    });
    if (!job) return false;
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), settings.timeout);
    timer.unref();
    let dir: string | undefined,
      mime: string | undefined,
      digest: string | undefined,
      outcome: 'CLEAN' | 'REJECTED' | 'RETRY' = 'RETRY',
      code = 'SCAN_UNAVAILABLE';
    try {
      if (job.attempts > settings.max)
        throw new Error('Attempt budget exhausted');
      const f = await this.db.storedFile.findUniqueOrThrow({
        where: { id: job.fileId },
      });
      if (f.state !== 'SCANNING') {
        await this.finish(
          job.id,
          token,
          'CANCELLED',
          undefined,
          undefined,
          settings,
          job.compatibilityCapture,
        );
        return true;
      }
      if (!f.objectVersion || !f.observedBytes) throw new IntegrityError();
      const head = await this.store.head(
        f.storageKey,
        f.objectVersion,
        controller.signal,
      );
      if (
        !head ||
        head.version !== f.objectVersion ||
        head.bytes !== Number(f.observedBytes) ||
        head.bytes > MAX_FILE_BYTES
      )
        throw new IntegrityError();
      dir = await mkdtemp(join(tmpdir(), 'circleup-scan-'));
      await chmod(dir, 0o700);
      const path = join(dir, 'object');
      const hash = createHash('sha256');
      let size = 0;
      const limit = new Transform({
        transform(chunk: Buffer, _encoding, cb) {
          size += chunk.length;
          if (size > Number(f.observedBytes) || size > MAX_FILE_BYTES)
            cb(new IntegrityError());
          else {
            hash.update(chunk);
            cb(null, chunk);
          }
        },
      });
      await pipeline(
        await this.store.read(f.storageKey, f.objectVersion, controller.signal),
        limit,
        createWriteStream(path, { flags: 'wx', mode: 0o600 }),
        { signal: controller.signal },
      );
      digest = hash.digest('hex');
      if (size !== Number(f.observedBytes) || digest !== f.expectedSha256)
        throw new IntegrityError();
      try {
        mime = await verifyIsolated(path, f.extension, controller.signal);
      } catch (e) {
        if (controller.signal.aborted) throw e;
        throw new FileFormatError();
      }
      const verdict = await this.scanner.scan(path, controller.signal);
      controller.signal.throwIfAborted();
      if (verdict === 'CLEAN') outcome = 'CLEAN';
      else if (verdict === 'REJECTED') {
        outcome = 'REJECTED';
        code = 'MALWARE';
      }
    } catch (e) {
      if (e instanceof FileFormatError) {
        outcome = 'REJECTED';
        code = 'FORMAT';
      } else if (e instanceof IntegrityError) {
        outcome = 'REJECTED';
        code = 'INTEGRITY';
      } else if (controller.signal.aborted) code = 'SCAN_TIMEOUT';
    } finally {
      clearTimeout(timer);
      if (dir) await rm(dir, { recursive: true, force: true });
    }
    await this.finish(
      job.id,
      token,
      outcome === 'CLEAN'
        ? 'CLEAN'
        : outcome === 'REJECTED'
          ? code
          : code === 'SCAN_TIMEOUT'
            ? 'TIMEOUT'
            : 'RETRY',
      mime,
      digest,
      settings,
      job.compatibilityCapture,
    );
    return true;
  }
  private async finish(
    id: string,
    token: string,
    outcome: string,
    mime: string | undefined,
    digest: string | undefined,
    settings: { max: number; retry: number },
    capture?: Awaited<ReturnType<LifecycleCompatibility['capture']>>,
  ) {
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "FileScanJob" WHERE id=${id}::uuid FOR UPDATE`;
      const job = await tx.fileScanJob.findUniqueOrThrow({ where: { id } }),
        now = await dbTime(tx);
      if (
        job.state !== 'LEASED' ||
        job.leaseToken !== token ||
        !job.leaseUntil ||
        job.leaseUntil <= now
      )
        return;
      await this.compatibility.recheck(tx, capture);
      const f = await lockFile(tx, job.fileId);
      const cancel = f.state !== 'SCANNING' || outcome === 'CANCELLED';
      const clean = outcome === 'CLEAN' && !cancel;
      const terminal =
        cancel ||
        clean ||
        ['FORMAT', 'INTEGRITY', 'MALWARE'].includes(outcome) ||
        job.attempts >= settings.max;
      await tx.fileScanJob.update({
        where: { id },
        data: {
          state: terminal ? (cancel || clean ? 'COMPLETE' : 'DEAD') : 'RETRY',
          leaseToken: null,
          leaseUntil: null,
          completedAt: terminal ? now : null,
          availableAt: new Date(now.getTime() + settings.retry * 1000),
          failureCode: cancel || clean ? null : outcome,
        },
      });
      if (!cancel) {
        const next = await tx.storedFile.update({
          where: { id: f.id },
          data: clean
            ? {
                state: 'READY',
                verifiedMime: mime,
                verifiedSha256: digest,
                scannedAt: now,
                failureCode: null,
              }
            : terminal
              ? { state: 'REJECTED', failureCode: outcome }
              : { failureCode: outcome },
        });
        await fileEvent(
          tx,
          next,
          clean ? 'FILE_READY' : terminal ? 'FILE_REJECTED' : 'FILE_SCAN_RETRY',
        );
      }
    });
  }
  // Only never-started, expired, provably absent uploads release a reservation.
  // No object deletion, retained-byte release, hold bypass or hard purge is implemented.
  async reconcileOne() {
    if (!this.store.enabled()) return false;
    const initial = await this.db.storedFile.findFirst({
      where: {
        state: 'PENDING_UPLOAD',
        uploadStartedAt: null,
        expiresAt: { lte: new Date() },
      },
      orderBy: { expiresAt: 'asc' },
    });
    if (!initial) return false;
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id=${initial.ownerUserId}::uuid FOR NO KEY UPDATE`;
      await this.compatibility.account(tx, initial.ownerUserId);
      await this.compatibility.workspaceIfPresent(tx, initial.workspaceId);
      const f = await lockFile(tx, initial.id),
        now = await dbTime(tx);
      if (
        f.state !== 'PENDING_UPLOAD' ||
        f.uploadStartedAt ||
        !f.expiresAt ||
        f.expiresAt > now
      )
        return false;
      if (await this.store.head(f.storageKey)) {
        const orphan = await tx.storedFile.update({
          where: { id: f.id },
          data: { state: 'EXPIRED', failureCode: 'ORPHAN_REVIEW_REQUIRED' },
        });
        await fileEvent(tx, orphan, 'FILE_UPLOAD_EXPIRED');
        return true;
      }
      const expired = await tx.storedFile.update({
        where: { id: f.id },
        data: { state: 'EXPIRED', chargedBytes: 0, reservationReleasedAt: now },
      });
      await fileEvent(tx, expired, 'FILE_UPLOAD_EXPIRED');
      return true;
    });
  }
}
