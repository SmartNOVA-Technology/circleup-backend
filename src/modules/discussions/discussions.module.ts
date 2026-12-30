import { Module } from '@nestjs/common';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { PlansModule } from '../plans/plans.module.js';
import { ChatModule } from '../chat/chat.module.js';
import { DiscussionsService } from './discussions.service.js';
import { DiscussionsController } from './discussions.controller.js';
@Module({
  imports: [CustomerAuthModule, WorkspacesModule, PlansModule, ChatModule],
  providers: [DiscussionsService],
  controllers: [DiscussionsController],
})
export class DiscussionsModule {}
