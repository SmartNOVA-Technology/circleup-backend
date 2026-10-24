import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module.js';
import { configureHttp } from './common/http.js';
import { createLogger } from './common/logger.js';
import type { Environment } from './config/environment.js';
const logger = createLogger();
async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  const config = app.get(ConfigService<Environment, true>);
  configureHttp(
    app,
    { CORS_ALLOWED_ORIGINS: config.get('CORS_ALLOWED_ORIGINS') } as Environment,
    logger,
  );
  try {
    await app.listen(config.get('PORT'), '0.0.0.0');
  } catch (error) {
    await app.close();
    throw error;
  }
  logger.event('application_started');
}
bootstrap().catch(() => {
  logger.event('application_start_failed');
  process.exitCode = 1;
});
