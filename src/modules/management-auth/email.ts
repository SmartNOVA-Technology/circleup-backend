import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
export type ManagementMail =
  | { to: string; kind: 'VERIFY_EMAIL' | 'INVITATION'; token: string }
  | { to: string; kind: 'SECURITY_CHANGED' };
export abstract class ManagementEmailDelivery {
  abstract send(message: ManagementMail): Promise<void>;
}
@Injectable()
export class WebhookManagementEmailDelivery extends ManagementEmailDelivery {
  constructor(private readonly config: ConfigService) {
    super();
  }
  async send(message: ManagementMail) {
    const url = this.config.get<string>('MANAGEMENT_EMAIL_WEBHOOK_URL');
    if (!url) return; // Development only; production environment validation requires a configured adapter.
    const result = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.config.getOrThrow<string>('MANAGEMENT_EMAIL_WEBHOOK_SECRET')}`,
      },
      body: JSON.stringify(message),
    });
    if (!result.ok) throw new Error('Email delivery failed');
  }
}
