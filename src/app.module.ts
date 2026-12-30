import { DiscussionsModule } from './modules/discussions/discussions.module.js';
import { ModerationModule } from './modules/moderation/moderation.module.js';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './config/environment.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { CustomerAuthModule } from './modules/customer-auth/customer-auth.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { WorkspacesModule } from './modules/workspaces/workspaces.module.js';
import { TasksModule } from './modules/tasks/tasks.module.js';
import { PlansModule } from './modules/plans/plans.module.js';
import { InvitationsModule } from './modules/invitations/invitations.module.js';
import { VolunteeringModule } from './modules/volunteering/volunteering.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { AttachmentsModule } from './modules/attachments/attachments.module.js';
import { ManagementAuthModule } from './modules/management-auth/management-auth.module.js';
import { ManagementModule } from './modules/management/management.module.js';
import { AuditPrivacyModule } from './modules/audit-privacy/audit-privacy.module.js';
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    DatabaseModule,
    HealthModule,
    CustomerAuthModule,
    IdentityModule,
    WorkspacesModule,
    PlansModule,
    TasksModule,
    InvitationsModule,
    VolunteeringModule,
    NotificationsModule,
    ChatModule,
    AttachmentsModule,
    DiscussionsModule,
    ModerationModule,
    ManagementAuthModule,
    ManagementModule,
    AuditPrivacyModule,
  ],
})
export class AppModule {}
