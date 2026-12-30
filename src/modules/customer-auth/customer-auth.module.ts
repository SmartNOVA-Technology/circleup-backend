import { Module } from '@nestjs/common';
import { CustomerAuthController } from './customer-auth.controller.js';
import { CustomerAuthService } from './customer-auth.service.js';
import { CustomerAccessTokens } from './access-tokens.js';
import { CustomerGuard } from './customer.guard.js';
import { CustomerRateLimit } from './rate-limit.js';
import { EmailDelivery, WebhookEmailDelivery } from './email.js';
@Module({
  controllers: [CustomerAuthController],
  providers: [
    CustomerAuthService,
    CustomerAccessTokens,
    CustomerGuard,
    CustomerRateLimit,
    { provide: EmailDelivery, useClass: WebhookEmailDelivery },
  ],
  exports: [
    CustomerAuthService,
    CustomerGuard,
    CustomerRateLimit,
    EmailDelivery,
  ],
})
export class CustomerAuthModule {}
