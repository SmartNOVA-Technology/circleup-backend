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
    response.status(status).json({
      error: {
        code: status,
        message:
          status === 400
            ? 'Invalid request'
            : status === 404
              ? 'Not found'
              : status === 500
                ? 'Internal server error'
                : 'Request failed',
      },
      requestId: response.getHeader('x-request-id'),
    });
  }
}
export function configureHttp(
  app: INestApplication,
  env: Environment,
  logger = createLogger(),
) {
  app.use((request: Request, response: Response, next: NextFunction) => {
    const candidate = request.headers['x-request-id'];
    const requestId =
      typeof candidate === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(candidate)
        ? candidate
        : randomUUID();
    response.setHeader('x-request-id', requestId);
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
