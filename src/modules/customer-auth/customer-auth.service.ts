import { authorizeExistingContext } from '../../database/lifecycle-policy.js';
import { LifecycleCompatibility } from '../../database/lifecycle-compatibility.js';
import { securityNotice } from '../notifications/writer.js';
import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { randomUUID, randomInt } from 'node:crypto';
import { createLogger } from '../../common/logger.js';
import { DatabaseService } from '../../database/database.module.js';
import type { Prisma, User } from '../../generated/prisma/client.js';
import { CustomerAccessTokens } from './access-tokens.js';
import { EmailDelivery, type CustomerMail } from './email.js';
import {
  hashPassword,
  normalizeEmail,
  opaqueToken,
  tokenHash,
  verifyPassword,
} from './crypto.js';
export const ACCEPTED = {
  message: 'If eligible, further instructions will be sent.',
};
export type CustomerContext = {
  userId: string;
  sessionId: string;
  familyId: string;
};
const eligible = (u: Pick<User, 'status' | 'emailVerifiedAt' | 'deletedAt'>) =>
  u.status === 'ACTIVE' && u.emailVerifiedAt !== null && u.deletedAt === null;
@Injectable()
export class CustomerAuthService {
  private readonly dummyHash = hashPassword(opaqueToken());
  private readonly logger = createLogger();
  constructor(
    private readonly db: DatabaseService,
    private readonly access: CustomerAccessTokens,
    private readonly email: EmailDelivery,
    private readonly compatibility: LifecycleCompatibility,
  ) {}
  private async lockUser(tx: Prisma.TransactionClient, id: string) {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${id}::uuid FOR UPDATE`;
    await this.compatibility.account(tx, id);
  }
  private async audit(
    tx: Prisma.TransactionClient,
    userId: string,
    action: string,
  ) {
    const audit = await tx.auditEvent.create({
      data: {
        actorUserId: userId,
        entityType: 'User',
        entityId: userId,
        action,
      },
    });
    if (
      [
        'CUSTOMER_EMAIL_VERIFIED',
        'CUSTOMER_LOGIN',
        'CUSTOMER_REFRESH_REPLAY',
        'CUSTOMER_PASSWORD_RESET',
      ].includes(action)
    )
      await securityNotice(tx, userId, action, audit.id);
  }
  private dispatch(message: CustomerMail) {
    // Tokens exist only in request/process memory and the injected delivery channel.
    // Never persist bearer secrets into the outbox or log adapter exceptions.
    setImmediate(() => {
      void Promise.resolve()
        .then(() => this.email.send(message))
        .catch(() => this.logger.event('customer_email_delivery_failed'));
    });
  }
  async register(input: {
    email: string;
    password: string;
    displayName: string;
  }) {
    const email = normalizeEmail(input.email),
      digest = await hashPassword(input.password),
      raw = opaqueToken();
    const created = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${email}, 1))::text`;
      if (
        await tx.user.findUnique({
          where: { emailNormalized: email },
          select: { id: true },
        })
      )
        return false;
      const u = await tx.user.create({
        data: {
          emailNormalized: email,
          passwordHash: digest,
          profile: { create: { displayName: input.displayName } },
        },
      });
      await tx.authToken.create({
        data: {
          userId: u.id,
          purpose: 'VERIFY_EMAIL',
          tokenHash: tokenHash(raw),
          expiresAt: new Date(Date.now() + 86400000),
        },
      });
      await this.audit(tx, u.id, 'CUSTOMER_REGISTERED');
      return true;
    });
    if (created) this.dispatch({ to: email, kind: 'VERIFY_EMAIL', token: raw });
    return ACCEPTED;
  }
  async verifyEmail(raw: string) {
    const initial = await this.db.authToken.findUnique({
      where: { tokenHash: tokenHash(raw) },
      select: { userId: true },
    });
    if (!initial) throw new BadRequestException();
    const success = await this.db.$transaction(async (tx) => {
      await this.lockUser(tx, initial.userId);
      const token = await tx.authToken.findUnique({
        where: { tokenHash: tokenHash(raw) },
      });
      const u = await tx.user.findUnique({ where: { id: initial.userId } });
      if (
        !u ||
        !token ||
        token.purpose !== 'VERIFY_EMAIL' ||
        token.revokedAt ||
        token.expiresAt <= new Date() ||
        u.deletedAt
      )
        return false;
      if (token.consumedAt) return eligible(u); // Idempotent retry of this consumed link, never another activation.
      if (u.status !== 'PENDING_VERIFICATION') return false;
      const now = new Date();
      await tx.authToken.update({
        where: { id: token.id },
        data: { consumedAt: now },
      });
      await tx.user.update({
        where: { id: u.id },
        data: { status: 'ACTIVE', emailVerifiedAt: now },
      });
      const existing = await tx.workspace.findFirst({
        where: { ownerUserId: u.id, kind: 'PERSONAL' },
        select: { id: true },
      });
      if (!existing) {
        const ws = await tx.workspace.create({
          data: {
            kind: 'PERSONAL',
            name: 'Personal',
            createdById: u.id,
            ownerUserId: u.id,
          },
        });
        await tx.workspaceMember.create({
          data: { workspaceId: ws.id, userId: u.id, role: 'OWNER' },
        });
      }
      await tx.authToken.updateMany({
        where: {
          userId: u.id,
          purpose: 'VERIFY_EMAIL',
          consumedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });
      await this.audit(tx, u.id, 'CUSTOMER_EMAIL_VERIFIED');
      return true;
    });
    if (!success) throw new BadRequestException();
  }
  private async sendAction(
    emailInput: string,
    purpose: 'VERIFY_EMAIL' | 'RESET_PASSWORD',
  ) {
    const started = performance.now();
    const email = normalizeEmail(emailInput),
      raw = opaqueToken();
    const initial = await this.db.user.findUnique({
      where: { emailNormalized: email },
      select: { id: true },
    });
    if (initial) {
      const send = await this.db.$transaction(async (tx) => {
        await this.lockUser(tx, initial.id);
        const u = await tx.user.findUnique({ where: { id: initial.id } });
        if (
          !u ||
          u.deletedAt ||
          (purpose === 'VERIFY_EMAIL'
            ? u.status !== 'PENDING_VERIFICATION'
            : !eligible(u))
        )
          return false;
        await tx.authToken.updateMany({
          where: { userId: u.id, purpose, consumedAt: null, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.authToken.create({
          data: {
            userId: u.id,
            purpose,
            tokenHash: tokenHash(raw),
            expiresAt: new Date(
              Date.now() + (purpose === 'VERIFY_EMAIL' ? 86400000 : 1800000),
            ),
          },
        });
        return true;
      });
      if (send) this.dispatch({ to: email, kind: purpose, token: raw });
    }
    await new Promise((resolve) =>
      setTimeout(
        resolve,
        Math.max(0, 200 + randomInt(51) - (performance.now() - started)),
      ),
    );
    return ACCEPTED;
  }
  resendVerification(email: string) {
    return this.sendAction(email, 'VERIFY_EMAIL');
  }
  forgotPassword(email: string) {
    return this.sendAction(email, 'RESET_PASSWORD');
  }
  async login(emailInput: string, password: string) {
    const u = await this.db.user.findUnique({
      where: { emailNormalized: normalizeEmail(emailInput) },
    });
    const verified = await verifyPassword(
      u?.passwordHash ?? (await this.dummyHash),
      password,
    );
    if (!u || !verified || !eligible(u)) throw new UnauthorizedException();
    const refresh = opaqueToken();
    const session = await this.db.$transaction(async (tx) => {
      await this.lockUser(tx, u.id);
      const current = await tx.user.findUnique({ where: { id: u.id } });
      if (
        !current ||
        !eligible(current) ||
        current.passwordHash !== u.passwordHash
      )
        return null;
      const session = await tx.session.create({
        data: {
          userId: u.id,
          refreshTokenHash: tokenHash(refresh),
          tokenFamilyId: randomUUID(),
          expiresAt: new Date(Date.now() + 2592000000),
        },
      });
      await tx.user.update({
        where: { id: u.id },
        data: { lastLoginAt: new Date() },
      });
      await this.audit(tx, u.id, 'CUSTOMER_LOGIN');
      return session;
    });
    if (!session) throw new UnauthorizedException();
    return {
      accessToken: await this.access.sign(u.id, session.id),
      refreshToken: refresh,
      tokenType: 'Bearer' as const,
      expiresIn: this.access.lifetime,
    };
  }
  async refresh(raw: string) {
    const initial = await this.db.session.findUnique({
      where: { refreshTokenHash: tokenHash(raw) },
      select: { userId: true },
    });
    if (!initial) throw new UnauthorizedException();
    const nextRaw = opaqueToken();
    const result = await this.db.$transaction(async (tx) => {
      await this.lockUser(tx, initial.userId);
      const old = await tx.session.findUnique({
        where: { refreshTokenHash: tokenHash(raw) },
      });
      const u = await tx.user.findUnique({ where: { id: initial.userId } });
      if (!old || !u) return null;
      if (old.rotatedAt || old.revokedAt) {
        await tx.session.updateMany({
          where: {
            userId: u.id,
            tokenFamilyId: old.tokenFamilyId,
            revokedAt: null,
          },
          data: { revokedAt: new Date() },
        });
        await this.audit(tx, u.id, 'CUSTOMER_REFRESH_REPLAY');
        return null; // Commit revocation before returning an authentication failure.
      }
      if (!eligible(u) || old.expiresAt <= new Date()) return null;
      const now = new Date();
      await tx.session.update({
        where: { id: old.id },
        data: { rotatedAt: now, revokedAt: now, lastUsedAt: now },
      });
      const next = await tx.session.create({
        data: {
          userId: u.id,
          refreshTokenHash: tokenHash(nextRaw),
          tokenFamilyId: old.tokenFamilyId,
          expiresAt: old.expiresAt,
          lastUsedAt: now,
        },
      });
      return { userId: u.id, sessionId: next.id };
    });
    if (!result) throw new UnauthorizedException();
    return {
      accessToken: await this.access.sign(result.userId, result.sessionId),
      refreshToken: nextRaw,
      tokenType: 'Bearer' as const,
      expiresIn: this.access.lifetime,
    };
  }
  async authenticate(value: string): Promise<CustomerContext> {
    const claims = await this.access.verify(value);
    const session = await this.db.session.findUnique({
      where: { id: claims.sessionId },
      include: { user: true },
    });
    if (
      !session ||
      session.userId !== claims.userId ||
      session.revokedAt ||
      session.rotatedAt ||
      session.expiresAt <= new Date() ||
      !eligible(session.user)
    )
      throw new UnauthorizedException();
    if (this.compatibility.enabled)
      await this.db.$transaction(async (tx) => {
        const account = await this.compatibility.readAccountCompatibility(
          tx,
          claims.userId,
        );
        const current = await tx.session.findUnique({
          where: { id: claims.sessionId },
        });
        if (
          !current ||
          !authorizeExistingContext(account, {
            ...current,
            expectedSessionId: claims.sessionId,
          })
        )
          throw new UnauthorizedException();
      });
    return {
      userId: claims.userId,
      sessionId: session.id,
      familyId: session.tokenFamilyId,
    };
  }
  async logout(context: CustomerContext, all = false) {
    await this.db.$transaction(async (tx) => {
      await this.lockUser(tx, context.userId);
      await tx.session.updateMany({
        where: {
          userId: context.userId,
          ...(!all ? { tokenFamilyId: context.familyId } : {}),
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
      await this.audit(
        tx,
        context.userId,
        all ? 'CUSTOMER_LOGOUT_ALL' : 'CUSTOMER_LOGOUT',
      );
    });
  }
  async resetPassword(raw: string, password: string) {
    const digest = await hashPassword(password);
    const initial = await this.db.authToken.findUnique({
      where: { tokenHash: tokenHash(raw) },
      select: { userId: true },
    });
    if (!initial) throw new BadRequestException();
    const email = await this.db.$transaction(async (tx) => {
      await this.lockUser(tx, initial.userId);
      const token = await tx.authToken.findUnique({
        where: { tokenHash: tokenHash(raw) },
      });
      const u = await tx.user.findUnique({ where: { id: initial.userId } });
      if (
        !token ||
        !u ||
        token.purpose !== 'RESET_PASSWORD' ||
        token.consumedAt ||
        token.revokedAt ||
        token.expiresAt <= new Date() ||
        !eligible(u)
      )
        return null;
      const now = new Date();
      await tx.authToken.update({
        where: { id: token.id },
        data: { consumedAt: now },
      });
      await tx.user.update({
        where: { id: u.id },
        data: { passwordHash: digest, passwordChangedAt: now },
      });
      await tx.authToken.updateMany({
        where: { userId: u.id, consumedAt: null, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.session.updateMany({
        where: { userId: u.id, revokedAt: null },
        data: { revokedAt: now },
      });
      await this.audit(tx, u.id, 'CUSTOMER_PASSWORD_RESET');
      return u.emailNormalized;
    });
    if (!email) throw new BadRequestException();
    this.dispatch({ to: email, kind: 'PASSWORD_CHANGED' });
  }
}
