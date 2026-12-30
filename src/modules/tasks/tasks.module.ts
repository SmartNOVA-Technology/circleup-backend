import { Module } from '@nestjs/common';
import { PlansModule } from '../plans/plans.module.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import { TasksController } from './tasks.controller.js';
import { TasksService } from './tasks.service.js';
@Module({
  imports: [PlansModule, WorkspacesModule, CustomerAuthModule],
  controllers: [TasksController],
  providers: [TasksService],
})
export class TasksModule {}
