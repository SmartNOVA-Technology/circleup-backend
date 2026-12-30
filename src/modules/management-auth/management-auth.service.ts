import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../database/database.module.js';
import type { Prisma, ManagementStaff } from '../../generated/prisma/client.js';
import {
  hashPassword,
  verifyPassword,
  normalizeEmail,
  opaqueToken,
  tokenHash,
} from '../customer-auth/crypto.js';
import { ManagementAccessTokens } from './access-tokens.js';
import { ManagementClock, ManagementMfa } from './mfa.js';
import { ManagementEmailDelivery, type ManagementMail } from './email.js';
import { createLogger } from '../../common/logger.js';
export type ManagementContext = {
  staffId: string;
  sessionId: string;
  familyId: string;
  role: ManagementStaff['role'];
};
const active = (s: ManagementStaff) =>
  s.status === 'ACTIVE' &&
  !s.disabledAt &&
  !s.mustChangePassword &&
  !!s.emailVerifiedAt &&
  !!s.mfaEnrolledAt;
@Injectable()
export class ManagementAuthService {
  private readonly dummy = hashPassword(opaqueToken());
  private readonly logger = createLogger();
  constructor(
    private readonly db: DatabaseService,
    private readonly tokens: ManagementAccessTokens,
    private readonly mfa: ManagementMfa,
    private readonly clock: ManagementClock,
    private readonly email: ManagementEmailDelivery,
  ) {}
  private now() {
    return this.clock.now();
  }
  private async lock(tx: Prisma.TransactionClient, id: string) {
    await tx.$queryRaw`SELECT id FROM "ManagementStaff" WHERE id=${id}::uuid FOR UPDATE`;
  }
  private audit(
    tx: Prisma.TransactionClient,
    staffId: string,
    action: string,
    outcome = 'SUCCESS',
    targetId = staffId,
    targetType = 'ManagementStaff',
  ) {
    return tx.managementAuditEvent.create({
      data: { actorStaffId: staffId, action, targetType, targetId, outcome },
    });
  }
  private dispatch(message: ManagementMail) {
    setImmediate(() => {
      void Promise.resolve()
        .then(() => this.email.send(message))
        .catch(() => this.logger.event('management_email_delivery_failed'));
    });
  }
  private async issue(
    tx: Prisma.TransactionClient,
    staffId: string,
    purpose: 'SETUP' | 'LOGIN' | 'VERIFY_EMAIL',
  ) {
    const raw = opaqueToken(),
      seconds = purpose === 'LOGIN' ? 300 : purpose === 'SETUP' ? 900 : 1800;
    await tx.managementAuthToken.create({
      data: {
        staffId,
        purpose,
        tokenHash: tokenHash(raw),
        expiresAt: new Date(this.now().getTime() + seconds * 1000),
      },
    });
    return { challengeToken: raw, expiresIn: seconds, stage: purpose };
  }
  private async failed(
    tx: Prisma.TransactionClient,
    staffId: string,
    action: string,
  ) {
    const credential = await tx.managementCredential.update({
      where: { staffId },
      data: { failedLoginCount: { increment: 1 } },
    });
    if (credential.failedLoginCount >= 5)
      await tx.managementCredential.update({
        where: { staffId },
        data: { lockedUntil: new Date(this.now().getTime() + 900000) },
      });
    await this.audit(tx, staffId, action, 'DENIED');
  }
  private async available(tx: Prisma.TransactionClient, staffId: string) {
    const staff = await tx.managementStaff.findUnique({
      where: { id: staffId },
      include: { credential: true },
    });
    return staff &&
      staff.credential &&
      !staff.disabledAt &&
      !['SUSPENDED', 'DISABLED'].includes(staff.status) &&
      !(
        staff.credential.lockedUntil &&
        staff.credential.lockedUntil > this.now()
      )
      ? staff
      : null;
  }
  private async challenge(
    raw: string,
    purpose: 'SETUP' | 'LOGIN',
    fn: (
      tx: Prisma.TransactionClient,
      staff: ManagementStaff,
      token: { id: string },
    ) => Promise<unknown>,
  ) {
    const initial = await this.db.managementAuthToken.findUnique({
      where: { tokenHash: tokenHash(raw) },
      select: { staffId: true },
    });
    if (!initial) throw new UnauthorizedException();
    const result = await this.db.$transaction(async (tx) => {
      await this.lock(tx, initial.staffId);
      const token = await tx.managementAuthToken.findUnique({
        where: { tokenHash: tokenHash(raw) },
      });
      const staff = await this.available(tx, initial.staffId);
      if (
        !token ||
        !staff ||
        token.purpose !== purpose ||
        token.consumedAt ||
        token.revokedAt ||
        token.expiresAt <= this.now() ||
        (purpose === 'SETUP' && staff.status !== 'PENDING_SETUP') ||
        (purpose === 'LOGIN' && !active(staff))
      )
        return null;
      return fn(tx, staff, token);
    });
    if (!result) throw new UnauthorizedException();
    return result;
  }
  async login(email: string, password: string) {
    const initial = await this.db.managementStaff.findUnique({
      where: { emailNormalized: normalizeEmail(email) },
      include: { credential: true },
    });
    const valid = await verifyPassword(
      initial?.credential?.passwordHash ?? (await this.dummy),
      password,
    );
    if (!initial) throw new UnauthorizedException();
    const result = await this.db.$transaction(async (tx) => {
      await this.lock(tx, initial.id);
      const staff = await this.available(tx, initial.id);
      if (!staff) return null;
      if (
        !valid ||
        staff.credential!.passwordHash !== initial.credential?.passwordHash
      ) {
        await this.failed(tx, staff.id, 'STAFF_PASSWORD_FAILED');
        return null;
      }
      await this.audit(tx, staff.id, 'STAFF_PASSWORD_VERIFIED');
      return this.issue(
        tx,
        staff.id,
        staff.status === 'PENDING_SETUP' ? 'SETUP' : 'LOGIN',
      );
    });
    if (!result) throw new UnauthorizedException();
    return result;
  }
  async rotatePassword(raw: string, password: string) {
    const digest = await hashPassword(password);
    return this.challenge(raw, 'SETUP', async (tx, staff) => {
      const old = await tx.managementCredential.findUniqueOrThrow({
        where: { staffId: staff.id },
      });
      if (await verifyPassword(old.passwordHash, password))
        throw new BadRequestException();
      await tx.managementCredential.update({
        where: { staffId: staff.id },
        data: { passwordHash: digest, passwordChangedAt: this.now() },
      });
      await tx.managementStaff.update({
        where: { id: staff.id },
        data: { mustChangePassword: false },
      });
      await this.audit(tx, staff.id, 'STAFF_FIRST_PASSWORD_ROTATED');
      return this.issue(tx, staff.id, 'SETUP');
    });
  }
  async requestEmail(raw: string) {
    const result = (await this.challenge(raw, 'SETUP', async (tx, staff) => {
      await tx.managementAuthToken.updateMany({
        where: {
          staffId: staff.id,
          purpose: 'VERIFY_EMAIL',
          revokedAt: null,
          consumedAt: null,
        },
        data: { revokedAt: this.now() },
      });
      const token = await this.issue(tx, staff.id, 'VERIFY_EMAIL');
      return { to: staff.emailNormalized, token: token.challengeToken };
    })) as { to: string; token: string };
    this.dispatch({ ...result, kind: 'VERIFY_EMAIL' });
    return { message: 'If eligible, further instructions will be sent.' };
  }
  async verifyEmail(raw: string) {
    const initial = await this.db.managementAuthToken.findUnique({
      where: { tokenHash: tokenHash(raw) },
    });
    if (!initial) throw new BadRequestException();
    const success = await this.db.$transaction(async (tx) => {
      await this.lock(tx, initial.staffId);
      const staff = await this.available(tx, initial.staffId),
        token = await tx.managementAuthToken.findUnique({
          where: { id: initial.id },
        });
      if (
        !staff ||
        staff.status !== 'PENDING_SETUP' ||
        !token ||
        token.purpose !== 'VERIFY_EMAIL' ||
        token.revokedAt ||
        token.consumedAt ||
        token.expiresAt <= this.now()
      )
        return false;
      await tx.managementAuthToken.update({
        where: { id: token.id },
        data: { consumedAt: this.now() },
      });
      await tx.managementStaff.update({
        where: { id: staff.id },
        data: { emailVerifiedAt: this.now() },
      });
      await this.audit(tx, staff.id, 'STAFF_EMAIL_VERIFIED');
      return true;
    });
    if (!success) throw new BadRequestException();
  }
  async enroll(raw: string) {
    return this.challenge(raw, 'SETUP', async (tx, staff) => {
      if (staff.mustChangePassword || !staff.emailVerifiedAt)
        throw new ForbiddenException();
      const existing = await tx.managementMfaFactor.findFirst({
        where: { staffId: staff.id, type: 'TOTP', revokedAt: null },
      });
      // No replacement endpoint can reset an active factor using password alone.
      if (existing) {
        if (
          existing.enabledAt ||
          !existing.enrollmentExpiresAt ||
          existing.enrollmentExpiresAt > this.now()
        )
          throw new BadRequestException();
        await tx.managementMfaFactor.update({
          where: { id: existing.id },
          data: { revokedAt: this.now() },
        });
      }
      const id = randomUUID(),
        secret = this.mfa.secret();
      await tx.managementMfaFactor.create({
        data: {
          id,
          staffId: staff.id,
          type: 'TOTP',
          encryptedSecret: this.mfa.encrypt(secret, staff.id, id),
          enrollmentExpiresAt: new Date(this.now().getTime() + 900000),
        },
      });
      await this.audit(tx, staff.id, 'STAFF_MFA_ENROLLMENT_STARTED');
      return {
        factorId: id,
        secret,
        otpauthUri: `otpauth://totp/CircleUp%20Management:${encodeURIComponent(staff.emailNormalized)}?secret=${secret}&issuer=CircleUp%20Management&algorithm=SHA1&digits=6&period=30`,
      };
    });
  }
  private async recoveryCodes(tx: Prisma.TransactionClient, staffId: string) {
    await tx.managementRecoveryCode.updateMany({
      where: { staffId, usedAt: null, revokedAt: null },
      data: { revokedAt: this.now() },
    });
    const codes = Array.from({ length: 10 }, () => opaqueToken());
    await tx.managementRecoveryCode.createMany({
      data: codes.map((code) => ({ staffId, codeHash: tokenHash(code) })),
    });
    return codes;
  }
  async confirm(raw: string, code: string) {
    return this.challenge(raw, 'SETUP', async (tx, staff) => {
      if (staff.mustChangePassword || !staff.emailVerifiedAt)
        throw new ForbiddenException();
      const factor = await tx.managementMfaFactor.findFirst({
        where: {
          staffId: staff.id,
          type: 'TOTP',
          enabledAt: null,
          revokedAt: null,
        },
      });
      if (
        !factor?.encryptedSecret ||
        !factor.enrollmentExpiresAt ||
        factor.enrollmentExpiresAt <= this.now()
      )
        return null;
      const step = this.mfa.verify(
        factor.encryptedSecret,
        staff.id,
        factor.id,
        code,
        factor.lastAcceptedStep,
      );
      if (step === null) {
        await this.failed(tx, staff.id, 'STAFF_MFA_CONFIRM_FAILED');
        return null;
      }
      await tx.managementMfaFactor.update({
        where: { id: factor.id },
        data: {
          enabledAt: this.now(),
          lastAcceptedStep: step,
          enrollmentExpiresAt: null,
        },
      });
      await tx.managementStaff.update({
        where: { id: staff.id },
        data: { mfaEnrolledAt: this.now(), status: 'ACTIVE' },
      });
      await tx.managementAuthToken.updateMany({
        where: { staffId: staff.id, consumedAt: null, revokedAt: null },
        data: { revokedAt: this.now() },
      });
      await tx.managementCredential.update({
        where: { staffId: staff.id },
        data: { failedLoginCount: 0, lockedUntil: null },
      });
      const codes = await this.recoveryCodes(tx, staff.id);
      await this.audit(tx, staff.id, 'STAFF_MFA_ENROLLED');
      return { status: 'ACTIVE', recoveryCodes: codes };
    });
  }
  private async newSession(
    tx: Prisma.TransactionClient,
    staffId: string,
    familyId: string = randomUUID(),
    expiresAt = new Date(this.now().getTime() + 43200000),
    mfaVerifiedAt = this.now(),
  ) {
    const raw = opaqueToken(),
      session = await tx.managementSession.create({
        data: {
          staffId,
          tokenFamilyId: familyId,
          refreshTokenHash: tokenHash(raw),
          expiresAt,
          mfaVerifiedAt,
        },
      });
    return {
      accessToken: await this.tokens.sign(staffId, session.id),
      refreshToken: raw,
      tokenType: 'Bearer',
      expiresIn: this.tokens.lifetime,
    };
  }
  async verifyMfa(raw: string, code: string) {
    return this.challenge(raw, 'LOGIN', async (tx, staff, token) => {
      const factor = await tx.managementMfaFactor.findFirst({
        where: {
          staffId: staff.id,
          type: 'TOTP',
          enabledAt: { not: null },
          revokedAt: null,
        },
      });
      if (!factor?.encryptedSecret) return null;
      const step = this.mfa.verify(
        factor.encryptedSecret,
        staff.id,
        factor.id,
        code,
        factor.lastAcceptedStep,
      );
      if (step === null) {
        await this.failed(tx, staff.id, 'STAFF_MFA_LOGIN_FAILED');
        return null;
      }
      await tx.managementMfaFactor.update({
        where: { id: factor.id },
        data: { lastAcceptedStep: step },
      });
      await tx.managementAuthToken.update({
        where: { id: token.id },
        data: { consumedAt: this.now() },
      });
      await tx.managementCredential.update({
        where: { staffId: staff.id },
        data: { failedLoginCount: 0, lockedUntil: null },
      });
      await this.audit(tx, staff.id, 'STAFF_LOGIN');
      return this.newSession(tx, staff.id);
    });
  }
  async recover(raw: string, code: string) {
    let recipient: string | undefined;
    const result = await this.challenge(raw, 'LOGIN', async (tx, staff) => {
      const recovery = await tx.managementRecoveryCode.findUnique({
        where: { codeHash: tokenHash(code) },
      });
      if (
        !recovery ||
        recovery.staffId !== staff.id ||
        recovery.usedAt ||
        recovery.revokedAt
      ) {
        await this.failed(tx, staff.id, 'STAFF_RECOVERY_FAILED');
        return null;
      }
      await tx.managementRecoveryCode.update({
        where: { id: recovery.id },
        data: { usedAt: this.now() },
      });
      await tx.managementMfaFactor.updateMany({
        where: { staffId: staff.id, revokedAt: null },
        data: { revokedAt: this.now() },
      });
      await tx.managementRecoveryCode.updateMany({
        where: { staffId: staff.id, usedAt: null, revokedAt: null },
        data: { revokedAt: this.now() },
      });
      await tx.managementStaff.update({
        where: { id: staff.id },
        data: {
          status: 'PENDING_SETUP',
          mfaEnrolledAt: null,
          mustChangePassword: true,
        },
      });
      recipient = staff.emailNormalized;
      await this.audit(tx, staff.id, 'STAFF_MFA_RECOVERED');
      return this.issue(tx, staff.id, 'SETUP');
    });
    if (recipient) this.dispatch({ to: recipient, kind: 'SECURITY_CHANGED' });
    return result;
  }
  async regenerateRecovery(context: ManagementContext, code: string) {
    let recipient: string | undefined;
    const result = await this.db.$transaction(async (tx) => {
      await this.lock(tx, context.staffId);
      const session = await tx.managementSession.findUnique({
        where: { id: context.sessionId },
        include: { staff: true },
      });
      const staff = await this.available(tx, context.staffId);
      if (
        !session ||
        !staff ||
        session.staffId !== context.staffId ||
        session.revokedAt ||
        session.rotatedAt ||
        session.expiresAt <= this.now() ||
        !active(staff)
      )
        return null;
      const factor = await tx.managementMfaFactor.findFirst({
        where: {
          staffId: staff.id,
          type: 'TOTP',
          enabledAt: { not: null },
          revokedAt: null,
        },
      });
      if (!factor?.encryptedSecret) return null;
      const step = this.mfa.verify(
        factor.encryptedSecret,
        staff.id,
        factor.id,
        code,
        factor.lastAcceptedStep,
      );
      if (step === null) {
        await this.failed(tx, staff.id, 'STAFF_RECOVERY_REGEN_FAILED');
        return null;
      }
      await tx.managementMfaFactor.update({
        where: { id: factor.id },
        data: { lastAcceptedStep: step },
      });
      const recoveryCodes = await this.recoveryCodes(tx, staff.id);
      await tx.managementCredential.update({
        where: { staffId: staff.id },
        data: { failedLoginCount: 0, lockedUntil: null },
      });
      await this.audit(tx, staff.id, 'STAFF_RECOVERY_CODES_REPLACED');
      recipient = staff.emailNormalized;
      return { recoveryCodes };
    });
    if (!result) throw new UnauthorizedException();
    if (recipient) this.dispatch({ to: recipient, kind: 'SECURITY_CHANGED' });
    return result;
  }
  async authenticate(raw: string): Promise<ManagementContext> {
    const claims = await this.tokens.verify(raw),
      session = await this.db.managementSession.findUnique({
        where: { id: claims.sessionId },
        include: { staff: true },
      });
    if (
      !session ||
      session.staffId !== claims.staffId ||
      session.revokedAt ||
      session.rotatedAt ||
      session.expiresAt <= this.now() ||
      !active(session.staff)
    )
      throw new UnauthorizedException();
    return {
      staffId: session.staffId,
      sessionId: session.id,
      familyId: session.tokenFamilyId,
      role: session.staff.role,
    };
  }
  async refresh(raw: string) {
    const initial = await this.db.managementSession.findUnique({
      where: { refreshTokenHash: tokenHash(raw) },
    });
    if (!initial) throw new UnauthorizedException();
    const result = await this.db.$transaction(async (tx) => {
      await this.lock(tx, initial.staffId);
      const old = await tx.managementSession.findUnique({
          where: { id: initial.id },
        }),
        staff = await this.available(tx, initial.staffId);
      if (!old) return null;
      if (old.revokedAt || old.rotatedAt) {
        await tx.managementSession.updateMany({
          where: {
            staffId: initial.staffId,
            tokenFamilyId: old.tokenFamilyId,
            revokedAt: null,
          },
          data: { revokedAt: this.now() },
        });
        await this.audit(tx, initial.staffId, 'STAFF_REFRESH_REPLAY', 'DENIED');
        return null;
      }
      if (!staff || !active(staff) || old.expiresAt <= this.now()) return null;
      await tx.managementSession.update({
        where: { id: old.id },
        data: { revokedAt: this.now(), rotatedAt: this.now() },
      });
      await this.audit(tx, staff.id, 'STAFF_SESSION_ROTATED');
      return this.newSession(
        tx,
        staff.id,
        old.tokenFamilyId,
        old.expiresAt,
        old.mfaVerifiedAt,
      );
    });
    if (!result) throw new UnauthorizedException();
    return result;
  }
  async logout(context: ManagementContext, all = false) {
    await this.db.$transaction(async (tx) => {
      await this.lock(tx, context.staffId);
      await tx.managementSession.updateMany({
        where: {
          staffId: context.staffId,
          ...(!all ? { tokenFamilyId: context.familyId } : {}),
          revokedAt: null,
        },
        data: { revokedAt: this.now() },
      });
      await this.audit(
        tx,
        context.staffId,
        all ? 'STAFF_LOGOUT_ALL' : 'STAFF_LOGOUT',
      );
    });
  }
  async me(context: ManagementContext) {
    return this.db.managementStaff.findUniqueOrThrow({
      where: { id: context.staffId },
      select: {
        id: true,
        emailNormalized: true,
        role: true,
        status: true,
        emailVerifiedAt: true,
        mfaEnrolledAt: true,
        mustChangePassword: true,
      },
    });
  }
  private async requireSuper(
    tx: Prisma.TransactionClient,
    context: ManagementContext,
  ) {
    await this.lock(tx, context.staffId);
    const session = await tx.managementSession.findUnique({
      where: { id: context.sessionId },
      include: { staff: true },
    });
    if (
      !session ||
      session.revokedAt ||
      session.rotatedAt ||
      session.expiresAt <= this.now() ||
      !active(session.staff)
    )
      throw new UnauthorizedException();
    if (session.staff.role !== 'SUPER_ADMIN') throw new ForbiddenException();
  }
  async invite(
    context: ManagementContext,
    email: string,
    role: ManagementStaff['role'],
    expiresAt: Date,
  ) {
    if (expiresAt <= this.now()) throw new BadRequestException();
    const normalized = normalizeEmail(email),
      raw = opaqueToken();
    const invitation = await this.db.$transaction(async (tx) => {
      await this.requireSuper(tx, context);
      if (
        await tx.managementStaff.findUnique({
          where: { emailNormalized: normalized },
        })
      )
        throw new BadRequestException();
      const invitation = await tx.managementInvitation.create({
        data: {
          invitedEmail: normalized,
          assignedRole: role,
          tokenHash: tokenHash(raw),
          createdByStaffId: context.staffId,
          expiresAt,
        },
      });
      await this.audit(
        tx,
        context.staffId,
        'STAFF_INVITATION_CREATED',
        'SUCCESS',
        invitation.id,
        'ManagementInvitation',
      );
      return {
        id: invitation.id,
        email: invitation.invitedEmail,
        role: invitation.assignedRole,
        expiresAt: invitation.expiresAt,
      };
    });
    this.dispatch({ to: normalized, kind: 'INVITATION', token: raw });
    return invitation;
  }
  async invitations(context: ManagementContext) {
    return this.db.$transaction(async (tx) => {
      await this.requireSuper(tx, context);
      return tx.managementInvitation.findMany({
        take: 100,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          invitedEmail: true,
          assignedRole: true,
          expiresAt: true,
          acceptedAt: true,
          revokedAt: true,
        },
      });
    });
  }
  async revokeInvitation(context: ManagementContext, id: string) {
    await this.db.$transaction(async (tx) => {
      await this.requireSuper(tx, context);
      await tx.$queryRaw`SELECT id FROM "ManagementInvitation" WHERE id=${id}::uuid FOR UPDATE`;
      const invitation = await tx.managementInvitation.findUnique({
        where: { id },
      });
      if (!invitation || invitation.acceptedAt) throw new BadRequestException();
      if (!invitation.revokedAt) {
        await tx.managementInvitation.update({
          where: { id },
          data: { revokedAt: this.now() },
        });
        await this.audit(
          tx,
          context.staffId,
          'STAFF_INVITATION_REVOKED',
          'SUCCESS',
          id,
          'ManagementInvitation',
        );
      }
    });
  }
  async acceptInvitation(raw: string, email: string, password: string) {
    const normalized = normalizeEmail(email),
      digest = await hashPassword(password);
    const result = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "ManagementInvitation" WHERE "tokenHash"=${tokenHash(raw)} FOR UPDATE`;
      const invitation = await tx.managementInvitation.findUnique({
        where: { tokenHash: tokenHash(raw) },
      });
      if (
        !invitation ||
        invitation.acceptedAt ||
        invitation.revokedAt ||
        invitation.expiresAt <= this.now() ||
        invitation.invitedEmail !== normalized
      )
        return null;
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${normalized}, 2))::text`;
      if (
        await tx.managementStaff.findUnique({
          where: { emailNormalized: normalized },
        })
      )
        return null;
      const staff = await tx.managementStaff.create({
        data: {
          emailNormalized: normalized,
          role: invitation.assignedRole,
          status: 'PENDING_SETUP',
          emailVerifiedAt: this.now(),
          mustChangePassword: true,
          credential: { create: { passwordHash: digest } },
        },
      });
      await tx.managementInvitation.update({
        where: { id: invitation.id },
        data: { acceptedByStaffId: staff.id, acceptedAt: this.now() },
      });
      await this.audit(tx, staff.id, 'STAFF_INVITATION_ACCEPTED');
      return this.issue(tx, staff.id, 'SETUP');
    });
    if (!result) throw new BadRequestException();
    return result;
  }
}
