import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { Environment } from '../config/environment.js';
import { createLogger } from './logger.js';
@Catch()
export class SafeExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const status =
      exception instanceof HttpException ? exception.getStatus() : 500;
    if (status === 429 && exception instanceof HttpException) {
      const detail = exception.getResponse();
      if (
        typeof detail === 'object' &&
        'retryAfter' in detail &&
        typeof detail.retryAfter === 'number'
      )
        response.setHeader('Retry-After', String(detail.retryAfter));
    }
    response.status(status).json({
      code: `HTTP_${status}`,
      message:
        status === 400
          ? 'Invalid request'
          : status === 404
            ? 'Not found'
            : status === 500
              ? 'Internal server error'
              : 'Request failed',
      correlationId: response.getHeader('x-request-id'),
    });
  }
}
export function configureHttp(
  app: INestApplication,
  env: Pick<Environment, 'CORS_ALLOWED_ORIGINS'>,
  logger = createLogger(),
) {
  app.use((request: Request, response: Response, next: NextFunction) => {
    // Caller-controlled correlation text could contain credentials or PII.
    const requestId = randomUUID();
    response.setHeader('x-request-id', requestId);
    if (
      request.path === '/api/v1/me/privacy' ||
      request.path.startsWith('/api/v1/me/privacy/') ||
      request.path.startsWith('/api/v1/dm') ||
      request.path.startsWith('/api/v1/files') ||
      request.path.startsWith('/api/v1/notifications') ||
      request.path.startsWith('/api/v1/notification-preferences') ||
      request.path.startsWith('/api/v1/moderation/') ||
      request.path.startsWith('/api/v1/management/moderation/') ||
      request.path.startsWith('/api/v1/management/delivery') ||
      request.path === '/api/v1/workspaces' ||
      request.path.startsWith('/api/v1/workspaces/')
    )
      response.setHeader('Cache-Control', 'no-store');
    response.on('finish', () =>
      logger.request(requestId, request.method, response.statusCode),
    );
    next();
  });
  app.setGlobalPrefix('api/v1', { exclude: ['health', 'api/v1/health'] });
  app.enableCors({ origin: env.CORS_ALLOWED_ORIGINS, credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      validationError: { target: false, value: false },
    }),
  );
  app.useGlobalFilters(new SafeExceptionFilter());
  app.enableShutdownHooks();
}
