import { MessagePolicyClock } from './policy-clock.js';
import { DmRealtime } from '../direct-messages/dm.realtime.js';
import { DmService } from '../direct-messages/dm.service.js';
import { DmController } from '../direct-messages/dm.controller.js';
import { Module } from '@nestjs/common';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { PlansModule } from '../plans/plans.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { ChatGateway } from './chat.gateway.js';
@Module({
  imports: [CustomerAuthModule, WorkspacesModule, PlansModule],
  controllers: [ChatController, DmController],
  providers: [
    MessagePolicyClock,
    ChatService,
    DmService,
    DmRealtime,
    ChatGateway,
  ],
  exports: [ChatService, DmService],
})
export class ChatModule {}
