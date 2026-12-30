import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
export type NotificationMail = {
  to: string;
  template: 'SECURITY_NOTICE' | 'WORKSPACE_NOTICE' | 'ACTIVITY_NOTICE';
  notificationId: string;
  eventKind: string;
};
export class DeliveryFailure extends Error {
  constructor(
    readonly safeCode: string,
    readonly retryable: boolean,
  ) {
    super(safeCode);
  }
}
export abstract class NotificationEmail {
  abstract send(mail: NotificationMail, idempotencyKey: string): Promise<void>;
}
@Injectable()
export class GatewayNotificationEmail extends NotificationEmail {
  constructor(private readonly config: ConfigService) {
    super();
  }
  async send(mail: NotificationMail, idempotencyKey: string) {
    if (!this.config.get<boolean>('NOTIFICATION_EMAIL_ENABLED'))
      throw new DeliveryFailure('EMAIL_DISABLED', false);
    if (
      !['SECURITY_NOTICE', 'WORKSPACE_NOTICE', 'ACTIVITY_NOTICE'].includes(
        mail.template,
      )
    )
      throw new DeliveryFailure('TEMPLATE_DENIED', false);
    try {
      const result = await fetch(
        this.config.getOrThrow<string>('NOTIFICATION_EMAIL_WEBHOOK_URL'),
        {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
          headers: {
            'content-type': 'application/json',
            authorization:
              'Bearer ' +
              this.config.getOrThrow<string>(
                'NOTIFICATION_EMAIL_WEBHOOK_SECRET',
              ),
            'idempotency-key': idempotencyKey,
          },
          body: JSON.stringify(mail),
        },
      );
      // Never persist/log gateway response bodies, headers, URLs or reflected recipient information.
      await result.body?.cancel();
      if (!result.ok)
        throw new DeliveryFailure(
          result.status === 429 || result.status >= 500
            ? 'PROVIDER_RETRYABLE'
            : 'PROVIDER_REJECTED',
          result.status === 429 || result.status >= 500,
        );
    } catch (error) {
      if (error instanceof DeliveryFailure) throw error;
      throw new DeliveryFailure('PROVIDER_ACK_UNKNOWN', true);
    }
  }
}
