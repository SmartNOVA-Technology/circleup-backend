import { normalizeDocument } from '../contracts/normalize.mjs';
import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { writeFileSync, readFileSync } from 'node:fs';
import { Test } from '@nestjs/testing';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import SwaggerParser from '@apidevtools/swagger-parser';
process.env.NODE_ENV = 'test';
process.env.MANAGEMENT_ACCESS_TOKEN_SECRET ??= randomBytes(32).toString('hex');
process.env.MANAGEMENT_MFA_ENCRYPTION_KEY ??= randomBytes(32).toString('hex');
process.env.CUSTOMER_ACCESS_TOKEN_SECRET ??= randomBytes(32).toString('hex');
process.env.DATABASE_URL ??= 'postgresql://localhost/circleup_docs';
process.env.CORS_ALLOWED_ORIGINS ??= 'http://localhost:3001';
const { AppModule } = await import('../../dist/app.module.js');
const { DatabaseService } =
  await import('../../dist/database/database.module.js');
const { DiscussionsModule } =
  await import('../../dist/modules/discussions/discussions.module.js');
const { configureHttp } = await import('../../dist/common/http.js');
const module = await Test.createTestingModule({ imports: [AppModule] })
  .overrideProvider(DatabaseService)
  .useValue({})
  .compile();
const app = module.createNestApplication({ logger: false });
try {
  configureHttp(
    app,
    { CORS_ALLOWED_ORIGINS: ['http://localhost:3001'] },
    { request() {} },
  );
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('CircleUp Task discussions — v3.7 / BR-MOD-008')
      .setVersion('0.13.0')
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'customerBearer',
      )
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'staffBearer',
      )
      .build(),
    { include: [DiscussionsModule] },
  );
  normalizeDocument(document, app);
  await SwaggerParser.validate(structuredClone(document));
  const output = JSON.stringify(document, null, 2) + '\n';
  const target = 'docs/contracts/discussions.openapi.json';
  if (process.argv.includes('--check')) {
    if (readFileSync(target, 'utf8') !== output)
      throw new Error('Task discussions OpenAPI drift; regenerate artifact');
  } else writeFileSync(target, output);
  console.log(
    `Task discussions OpenAPI validated: ${Object.values(document.paths).reduce((n, path) => n + Object.keys(path).length, 0)} operations`,
  );
} finally {
  await app.close();
}
