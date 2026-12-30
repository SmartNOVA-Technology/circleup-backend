import { Module } from '@nestjs/common';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import { ManagementAuthModule } from '../management-auth/management-auth.module.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { NotificationsController } from './notifications.controller.js';
import { DeliveryOperationsController } from './operations.controller.js';
import { NotificationsService } from './notifications.service.js';
import { DeliveryOperations } from './operations.service.js';
import { OutboxWorker, DeliveryClock } from './outbox.worker.js';
import { NotificationEmail, GatewayNotificationEmail } from './email.js';
@Module({
  imports: [CustomerAuthModule, ManagementAuthModule, WorkspacesModule],
  controllers: [NotificationsController, DeliveryOperationsController],
  providers: [
    NotificationsService,
    DeliveryOperations,
    OutboxWorker,
    DeliveryClock,
    { provide: NotificationEmail, useClass: GatewayNotificationEmail },
  ],
})
export class NotificationsModule {}
