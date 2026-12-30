import { OwnershipDependenciesService } from './ownership-dependencies.service.js';
import { AssistanceInvalidation } from './assistance-invalidation.js';
import { Module } from '@nestjs/common';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import { WorkspaceAccess } from './access.js';
import { WorkspaceEvents } from './events.js';
import { WorkspacesService } from './workspaces.service.js';
import { MembershipService } from './membership.service.js';
import { OwnershipService } from './ownership.service.js';
import { WorkspacesController } from './workspaces.controller.js';
@Module({
  imports: [CustomerAuthModule],
  controllers: [WorkspacesController],
  providers: [
    AssistanceInvalidation,
    WorkspaceAccess,
    WorkspaceEvents,
    WorkspacesService,
    MembershipService,
    OwnershipService,
    OwnershipDependenciesService,
  ],
  exports: [
    WorkspaceAccess,
    WorkspaceEvents,
    AssistanceInvalidation,
    OwnershipDependenciesService,
  ],
})
export class WorkspacesModule {}
