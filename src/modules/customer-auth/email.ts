import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
export type CustomerMail =
  | {
      to: string;
      kind: 'VERIFY_EMAIL' | 'RESET_PASSWORD' | 'WORKSPACE_INVITATION';
      token: string;
    }
  | { to: string; kind: 'PASSWORD_CHANGED' };
export abstract class EmailDelivery {
  abstract send(message: CustomerMail): Promise<void>;
}
@Injectable()
export class WebhookEmailDelivery extends EmailDelivery {
  constructor(private readonly config: ConfigService) {
    super();
  }
  async send(message: CustomerMail) {
    const url = this.config.get<string>('CUSTOMER_EMAIL_WEBHOOK_URL');
    if (!url) return; // Development only; production environment validation requires a configured adapter.
    const result = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.config.getOrThrow<string>('CUSTOMER_EMAIL_WEBHOOK_SECRET')}`,
      },
      body: JSON.stringify(message),
    });
    if (!result.ok) throw new Error('Email delivery failed');
  }
}
