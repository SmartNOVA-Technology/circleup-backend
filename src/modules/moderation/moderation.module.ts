import { Module } from '@nestjs/common';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import { ManagementAuthModule } from '../management-auth/management-auth.module.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { ModerationService } from './moderation.service.js';
import {
  ManagementModerationController,
  CustomerModerationController,
} from './moderation.controller.js';
@Module({
  imports: [CustomerAuthModule, ManagementAuthModule, WorkspacesModule],
  providers: [ModerationService],
  controllers: [ManagementModerationController, CustomerModerationController],
})
export class ModerationModule {}
