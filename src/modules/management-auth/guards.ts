import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  SetMetadata,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.module.js';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import {
  ManagementAuthService,
  type ManagementContext,
} from './management-auth.service.js';
export type ManagementRequest = Request & { management: ManagementContext };
export type ManagementPermission =
  | 'moderation:metadata'
  | 'moderation:intake'
  | 'moderation:escalate'
  | 'moderation:evidence'
  | 'moderation:decide'
  | 'moderation:appeals'
  | 'staff:invite'
  | 'staff:invitations:read'
  | 'staff:invitations:revoke'
  | 'outbox:diagnostics'
  | 'outbox:replay'
  | 'notifications:retire';
export const ManagementPermissions = (...permissions: ManagementPermission[]) =>
  SetMetadata('management:permissions', permissions);
export const MANAGEMENT_POLICY = {
  SUPER_ADMIN: [
    'moderation:metadata',
    'moderation:intake',
    'moderation:escalate',
    'moderation:evidence',
    'moderation:decide',
    'moderation:appeals',
    'outbox:diagnostics',
    'outbox:replay',
    'notifications:retire',
    'staff:invite',
    'staff:invitations:read',
    'staff:invitations:revoke',
  ],
  ADMIN: [
    'moderation:metadata',
    'moderation:intake',
    'moderation:escalate',
    'moderation:evidence',
    'moderation:decide',
    'moderation:appeals',
  ],
  OPS: ['moderation:metadata'],
  CUSTOMER_SERVICE: [
    'moderation:metadata',
    'moderation:intake',
    'moderation:escalate',
  ],
} as const;
@Injectable()
export class ManagementGuard implements CanActivate {
  constructor(private readonly auth: ManagementAuthService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<ManagementRequest>();
    const header = req.headers.authorization;
    if (!header || !/^Bearer [^\s]+$/.test(header))
      throw new UnauthorizedException();
    req.management = await this.auth.authenticate(header.slice(7));
    return true;
  }
}
@Injectable()
export class ManagementPermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly db: DatabaseService,
  ) {}
  async canActivate(context: ExecutionContext) {
    const permissions =
      this.reflector.getAllAndOverride<ManagementPermission[]>(
        'management:permissions',
        [context.getHandler(), context.getClass()],
      ) ?? [];
    const identity = context
      .switchToHttp()
      .getRequest<ManagementRequest>().management;
    if (!identity) throw new UnauthorizedException();
    const allowed: readonly string[] = MANAGEMENT_POLICY[identity.role];
    if (!permissions.every((p) => allowed.includes(p))) {
      await this.db.managementAuditEvent.create({
        data: {
          actorStaffId: identity.staffId,
          action: 'STAFF_PERMISSION_DENIED',
          targetType: 'ManagementStaff',
          targetId: identity.staffId,
          outcome: 'DENIED',
          safeMetadata: { permissions },
        },
      });
      throw new ForbiddenException();
    }
    return true;
  }
}
