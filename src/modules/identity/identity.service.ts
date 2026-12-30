import { WorkspaceAccess } from '../workspaces/access.js';
import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.module.js';
import type { CustomerContext } from '../customer-auth/customer-auth.service.js';
import type { UpdateProfileInput } from '../customer-auth/dto.js';
const profileSelect = {
  id: true,
  displayName: true,
  givenName: true,
  familyName: true,
  locale: true,
  timeZone: true,
} as const;
@Injectable()
export class IdentityService {
  constructor(
    private readonly db: DatabaseService,
    private readonly access: WorkspaceAccess,
  ) {}
  async account(context: CustomerContext) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      const userId = context.userId;
      const u = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          id: true,
          emailNormalized: true,
          status: true,
          emailVerifiedAt: true,
          passwordChangedAt: true,
          lastLoginAt: true,
          createdAt: true,
        },
      });
      return {
        id: u.id,
        email: u.emailNormalized,
        status: u.status,
        emailVerifiedAt: u.emailVerifiedAt,
        passwordChangedAt: u.passwordChangedAt,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
      };
    });
  }
  async profile(context: CustomerContext) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      const userId = context.userId;
      const p = await tx.profile.findUnique({
        where: { userId, deletedAt: null },
        select: profileSelect,
      });
      if (!p) throw new NotFoundException();
      return p;
    });
  }
  async update(context: CustomerContext, input: UpdateProfileInput) {
    return this.db.$transaction(async (tx) => {
      await this.access.actor(tx, context);
      await tx.$queryRaw`SELECT id FROM "User" WHERE id=${context.userId}::uuid FOR UPDATE`;
      const session = await tx.session.findUnique({
        where: { id: context.sessionId },
        include: { user: true },
      });
      if (
        !session ||
        session.revokedAt ||
        session.rotatedAt ||
        session.expiresAt <= new Date() ||
        session.user.status !== 'ACTIVE' ||
        !session.user.emailVerifiedAt ||
        session.user.deletedAt
      )
        throw new UnauthorizedException();
      return tx.profile.update({
        where: { userId: context.userId, deletedAt: null },
        data: {
          displayName: input.displayName,
          givenName: input.givenName,
          familyName: input.familyName,
          locale: input.locale,
          timeZone: input.timeZone,
        },
        select: profileSelect,
      });
    });
  }
}
