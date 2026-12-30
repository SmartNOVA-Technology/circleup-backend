import { Module } from '@nestjs/common';
import {
  ManagementAuthController,
  ManagementInvitationsController,
  ManagementIdentityController,
} from './management-auth.controller.js';
import { ManagementAuthService } from './management-auth.service.js';
import { ManagementAccessTokens } from './access-tokens.js';
import { ManagementGuard, ManagementPermissionGuard } from './guards.js';
import { ManagementClock, ManagementMfa } from './mfa.js';
import { ManagementRateLimit } from './rate-limit.js';
import {
  ManagementEmailDelivery,
  WebhookManagementEmailDelivery,
} from './email.js';
@Module({
  controllers: [
    ManagementAuthController,
    ManagementInvitationsController,
    ManagementIdentityController,
  ],
  providers: [
    ManagementAuthService,
    ManagementAccessTokens,
    ManagementGuard,
    ManagementPermissionGuard,
    ManagementClock,
    ManagementMfa,
    ManagementRateLimit,
    {
      provide: ManagementEmailDelivery,
      useClass: WebhookManagementEmailDelivery,
    },
  ],
  exports: [
    ManagementGuard,
    ManagementPermissionGuard,
    ManagementAuthService,
    ManagementRateLimit,
  ],
})
export class ManagementAuthModule {}
