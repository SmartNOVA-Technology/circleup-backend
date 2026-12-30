import { Module } from '@nestjs/common';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { PlanTaskAccess } from './access.js';
import { TaskReconciliation } from './reconciliation.js';
import { PlansService } from './plans.service.js';
import { PlansController } from './plans.controller.js';
@Module({
  imports: [CustomerAuthModule, WorkspacesModule],
  controllers: [PlansController],
  providers: [PlanTaskAccess, TaskReconciliation, PlansService],
  exports: [PlanTaskAccess, TaskReconciliation],
})
export class PlansModule {}
