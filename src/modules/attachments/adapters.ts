import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Readable } from 'node:stream';
import { createReadStream } from 'node:fs';
import { connect } from 'node:tls';
import { once } from 'node:events';
import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
  GetBucketVersioningCommand,
  GetPublicAccessBlockCommand,
  GetBucketPolicyStatusCommand,
} from '@aws-sdk/client-s3';
export type ObjectIdentity = { version: string; bytes: number };
export abstract class PrivateObjectStore {
  abstract enabled(): boolean;
  abstract put(
    key: string,
    body: Readable,
    bytes: number,
    sha256: string,
    signal: AbortSignal,
  ): Promise<ObjectIdentity>;
  abstract head(
    key: string,
    version?: string,
    signal?: AbortSignal,
  ): Promise<ObjectIdentity | null>;
  abstract read(
    key: string,
    version: string,
    signal?: AbortSignal,
  ): Promise<Readable>;
}
export type ScanVerdict = 'CLEAN' | 'REJECTED' | 'INCONCLUSIVE';
export abstract class MalwareScanner {
  abstract enabled(): boolean;
  abstract scan(path: string, signal: AbortSignal): Promise<ScanVerdict>;
}
const yes = (v: unknown) => v === true || v === 'true';
@Injectable()
export class S3PrivateObjectStore extends PrivateObjectStore {
  private client?: S3Client;
  constructor(private readonly config: ConfigService) {
    super();
  }
  enabled() {
    return (
      yes(this.config.get('FILE_STORAGE_ENABLED')) &&
      yes(this.config.get('FILE_STORAGE_APPROVED'))
    );
  }
  private connection() {
    if (!this.enabled()) throw new ServiceUnavailableException();
    this.client ??= new S3Client({
      endpoint: this.config.getOrThrow<string>('FILE_S3_ENDPOINT'),
      region: this.config.getOrThrow<string>('FILE_S3_REGION'),
      forcePathStyle: true,
      credentials: {
        accessKeyId: this.config.getOrThrow<string>('FILE_S3_ACCESS_KEY_ID'),
        secretAccessKey: this.config.getOrThrow<string>(
          'FILE_S3_SECRET_ACCESS_KEY',
        ),
      },
      maxAttempts: 1,
      requestChecksumCalculation: 'WHEN_REQUIRED',
    });
    return {
      client: this.client,
      Bucket: this.config.getOrThrow<string>('FILE_S3_BUCKET'),
    };
  }
  // Recheck bucket controls at each operation; unsupported controls fail closed.
  private async privateBucket(signal?: AbortSignal) {
    const { client, Bucket } = this.connection();
    const [versioning, block, policy] = await Promise.all([
      client.send(new GetBucketVersioningCommand({ Bucket }), {
        abortSignal: signal,
      }),
      client.send(new GetPublicAccessBlockCommand({ Bucket }), {
        abortSignal: signal,
      }),
      client.send(new GetBucketPolicyStatusCommand({ Bucket }), {
        abortSignal: signal,
      }),
    ]);
    const b = block.PublicAccessBlockConfiguration;
    if (
      versioning.Status !== 'Enabled' ||
      policy.PolicyStatus?.IsPublic !== false ||
      !b?.BlockPublicAcls ||
      !b.IgnorePublicAcls ||
      !b.BlockPublicPolicy ||
      !b.RestrictPublicBuckets
    )
      throw new ServiceUnavailableException();
    return { client, Bucket };
  }
  async put(
    key: string,
    body: Readable,
    bytes: number,
    sha256: string,
    signal: AbortSignal,
  ) {
    const { client, Bucket } = await this.privateBucket(signal);
    const r = await client.send(
      new PutObjectCommand({
        Bucket,
        Key: key,
        Body: body,
        ContentLength: bytes,
        ContentType: 'application/octet-stream',
        ContentDisposition: 'attachment',
        IfNoneMatch: '*',
        ServerSideEncryption: 'AES256',
        ChecksumSHA256: Buffer.from(sha256, 'hex').toString('base64'),
      }),
      { abortSignal: signal },
    );
    if (!r.VersionId || r.VersionId === 'null')
      throw new ServiceUnavailableException();
    return { version: r.VersionId, bytes };
  }
  async head(key: string, version?: string, signal?: AbortSignal) {
    const { client, Bucket } = await this.privateBucket(
      AbortSignal.timeout(10_000),
    );
    try {
      const r = await client.send(
        new HeadObjectCommand({ Bucket, Key: key, VersionId: version }),
        { abortSignal: signal ?? AbortSignal.timeout(10_000) },
      );
      if (
        !r.VersionId ||
        r.VersionId === 'null' ||
        !Number.isSafeInteger(r.ContentLength) ||
        r.ServerSideEncryption !== 'AES256'
      )
        throw new ServiceUnavailableException();
      return { version: r.VersionId, bytes: r.ContentLength! };
    } catch (e) {
      if (
        (e as { $metadata?: { httpStatusCode?: number } }).$metadata
          ?.httpStatusCode === 404
      )
        return null;
      throw new ServiceUnavailableException();
    }
  }
  async read(key: string, version: string, signal?: AbortSignal) {
    const { client, Bucket } = await this.privateBucket(
      signal ?? AbortSignal.timeout(10_000),
    );
    const r = await client.send(
      new GetObjectCommand({ Bucket, Key: key, VersionId: version }),
      { abortSignal: signal },
    );
    if (
      r.VersionId !== version ||
      r.ServerSideEncryption !== 'AES256' ||
      !(r.Body instanceof Readable)
    )
      throw new ServiceUnavailableException();
    return r.Body;
  }
}
// An explicitly approved TLS terminator around a trusted clamd INSTREAM service.
// This implements transport, not an AV engine or a provider approval.
@Injectable()
export class TlsClamScanner extends MalwareScanner {
  constructor(private readonly config: ConfigService) {
    super();
  }
  enabled() {
    return (
      yes(this.config.get('FILE_SCANNER_ENABLED')) &&
      yes(this.config.get('FILE_SCANNER_APPROVED'))
    );
  }
  async scan(path: string, signal: AbortSignal): Promise<ScanVerdict> {
    if (!this.enabled()) throw new ServiceUnavailableException();
    signal.throwIfAborted();
    const host = this.config.getOrThrow<string>('FILE_SCANNER_HOST');
    const socket = connect({
      host,
      servername: host,
      port: Number(this.config.getOrThrow('FILE_SCANNER_PORT')),
      rejectUnauthorized: true,
      ca: this.config.get<string>('FILE_SCANNER_CA_PEM') || undefined,
    });
    const cancel = () => socket.destroy(new Error('Scanner operation aborted'));
    signal.addEventListener('abort', cancel, { once: true });
    const source = createReadStream(path, { highWaterMark: 64 * 1024, signal });
    // An abort before TLS connects must not leave a paused file stream unhandled.
    source.on('error', () => undefined);
    let reply = Buffer.alloc(0);
    let endFrameSent = false;
    const result = new Promise<ScanVerdict>((resolve, reject) => {
      socket.on('error', reject);
      socket.on('data', (chunk: Buffer) => {
        reply = Buffer.concat([reply, chunk]);
        if (reply.length > 1024) {
          reject(new Error('Invalid scanner response'));
          socket.destroy();
        } else if (reply.includes(0)) {
          const text = reply.toString('utf8');
          resolve(
            endFrameSent && text === 'stream: OK\0'
              ? 'CLEAN'
              : /^stream: [^\x00\r\n]+ FOUND\0$/.test(text)
                ? 'REJECTED'
                : 'INCONCLUSIVE',
          );
        }
      });
      socket.on('end', () => resolve('INCONCLUSIVE'));
      socket.on('close', () => resolve('INCONCLUSIVE'));
    });
    // Register rejection before connecting/writing, avoiding unhandled failures.
    void result.catch(() => undefined);
    try {
      await once(socket, 'secureConnect', { signal });
      const write = async (data: Buffer) => {
        if (!socket.write(data)) await once(socket, 'drain', { signal });
      };
      await write(Buffer.from('zINSTREAM\0'));
      for await (const part of source) {
        const chunk = part as Buffer;
        const size = Buffer.alloc(4);
        size.writeUInt32BE(chunk.length);
        await write(size);
        await write(chunk);
      }
      await write(Buffer.alloc(4));
      endFrameSent = true;
      return await result;
    } finally {
      signal.removeEventListener('abort', cancel);
      source.destroy();
      socket.destroy();
    }
  }
}
