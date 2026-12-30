import { Module } from '@nestjs/common';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { PrivacyReviewController } from './privacy-review.controller.js';
import { PrivacyReviewService } from './privacy-review.service.js';
@Module({
  imports: [CustomerAuthModule, WorkspacesModule],
  controllers: [PrivacyReviewController],
  providers: [PrivacyReviewService],
})
export class AuditPrivacyModule {}
