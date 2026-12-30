import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { Module } from '@nestjs/common';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import { IdentityService } from './identity.service.js';
import { IdentityController } from './identity.controller.js';
@Module({
  imports: [WorkspacesModule, CustomerAuthModule],
  providers: [IdentityService],
  controllers: [IdentityController],
})
export class IdentityModule {}
