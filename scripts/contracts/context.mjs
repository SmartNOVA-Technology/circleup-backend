import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { Test } from '@nestjs/testing';
process.env.NODE_ENV = 'test';
process.env.MANAGEMENT_ACCESS_TOKEN_SECRET ??= randomBytes(32).toString('hex');
process.env.MANAGEMENT_MFA_ENCRYPTION_KEY ??= randomBytes(32).toString('hex');
process.env.CUSTOMER_ACCESS_TOKEN_SECRET ??= randomBytes(32).toString('hex');
process.env.DATABASE_URL ??= 'postgresql://localhost/circleup_docs';
process.env.CORS_ALLOWED_ORIGINS ??= 'http://localhost:3001';
export async function contractApplication() {
  const { AppModule } = await import('../../dist/app.module.js');
  const { DatabaseService } =
    await import('../../dist/database/database.module.js');
  const { configureHttp } = await import('../../dist/common/http.js');
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DatabaseService)
    .useValue({})
    .compile();
  const app = module.createNestApplication({ logger: false });
  configureHttp(
    app,
    { CORS_ALLOWED_ORIGINS: ['http://localhost:3001'] },
    { request() {} },
  );
  await app.init();
  return app;
}
