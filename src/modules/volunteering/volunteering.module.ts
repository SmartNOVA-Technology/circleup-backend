import { Module } from '@nestjs/common';
import { PlansModule } from '../plans/plans.module.js';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { AssistanceService, AssistanceClock } from './assistance.service.js';
import { AssistanceWorker } from './assistance.worker.js';
import { AssistanceController } from './assistance.controller.js';
@Module({
  imports: [PlansModule, CustomerAuthModule, WorkspacesModule],
  controllers: [AssistanceController],
  providers: [AssistanceService, AssistanceClock, AssistanceWorker],
})
export class VolunteeringModule {}
