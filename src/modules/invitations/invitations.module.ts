import { Module } from '@nestjs/common';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { WorkspaceInvitationsService } from './workspace-invitations.service.js';
import { WorkspaceInvitationsController } from './workspace-invitations.controller.js';
@Module({
  imports: [CustomerAuthModule, WorkspacesModule],
  controllers: [WorkspaceInvitationsController],
  providers: [WorkspaceInvitationsService],
})
export class InvitationsModule {}
