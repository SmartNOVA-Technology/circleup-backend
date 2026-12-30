import pino from 'pino';
// Only allowlisted operational fields may enter logs. Never serialize request bodies, headers, URLs or errors.
export function createLogger(destination?: pino.DestinationStream) {
  const options: pino.LoggerOptions = {
    base: undefined,
    redact: {
      paths: [
        'password',
        'email',
        'authorization',
        'cookie',
        'token',
        'databaseUrl',
      ],
      censor: '[REDACTED]',
    },
  };
  const logger = destination ? pino(options, destination) : pino(options);
  return {
    request(requestId: string, method: string, statusCode: number) {
      logger.info({ requestId, method, statusCode }, 'request completed');
    },
    event(
      event:
        | 'application_started'
        | 'application_start_failed'
        | 'customer_email_delivery_failed'
        | 'management_email_delivery_failed'
        | 'assistance_worker_batch_failed'
        | 'assistance_worker_poll_failed'
        | 'assistance_worker_start_failed'
        | 'notification_worker_start_failed'
        | 'notification_worker_poll_failed'
        | 'file_worker_start_failed'
        | 'file_worker_poll_failed',
    ) {
      logger.info({ event });
    },
  };
}
