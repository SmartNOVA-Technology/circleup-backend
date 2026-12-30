import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test } from '@nestjs/testing';
import { Controller, Post, Body } from '@nestjs/common';
import { IsString } from 'class-validator';
import request from 'supertest';
import { Writable } from 'node:stream';
import { validateEnvironment } from '../dist/config/environment.js';
import {
  databaseOptions,
  DatabaseService,
} from '../dist/database/database.module.js';
import { configureHttp } from '../dist/common/http.js';
import { createLogger } from '../dist/common/logger.js';
import { hashStaffPassword } from '../dist/common/password.js';
import { verify } from 'argon2';
const base = {
  MANAGEMENT_ACCESS_TOKEN_SECRET: 'b'.repeat(64),
  MANAGEMENT_MFA_ENCRYPTION_KEY: 'c'.repeat(64),
  CUSTOMER_ACCESS_TOKEN_SECRET: 'a'.repeat(64),
  DATABASE_URL: 'postgresql://user:secret@localhost:5432/test',
  CORS_ALLOWED_ORIGINS: 'http://localhost:3001',
};
describe('configuration and security', () => {
  it('validates configuration without exposing input', () => {
    expect(validateEnvironment(base).PORT).toBe(3000);
    for (const override of [
      { PORT: 0 },
      { DATABASE_URL: 'secret' },
      { CORS_ALLOWED_ORIGINS: '*' },
      { BOOTSTRAP_SUPER_ADMIN_ENABLED: 'true' },
    ]) {
      expect(() => validateEnvironment({ ...base, ...override })).toThrow(
        'Invalid environment configuration',
      );
    }
    try {
      validateEnvironment({ ...base, DATABASE_URL: 'private-secret' });
    } catch (error) {
      expect(error.message).not.toContain('private-secret');
    }
  });
  it('accepts blank bootstrap fields only when disabled', () => {
    const input = {
      ...base,
      BOOTSTRAP_SUPER_ADMIN_EMAIL: '',
      BOOTSTRAP_SUPER_ADMIN_PASSWORD: '',
    };
    expect(validateEnvironment(input).BOOTSTRAP_SUPER_ADMIN_ENABLED).toBe(
      false,
    );
    expect(() =>
      validateEnvironment({ ...input, BOOTSTRAP_SUPER_ADMIN_ENABLED: 'true' }),
    ).toThrow();
  });
  it('configures bounded database connections', () => {
    expect(databaseOptions(base.DATABASE_URL)).toEqual({
      connectionString: base.DATABASE_URL,
      max: 10,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
    });
  });
  it('only logs operational allowlisted fields', () => {
    let output = '';
    const sink = new Writable({
      write(chunk, _, done) {
        output += chunk.toString();
        done();
      },
    });
    const logger = createLogger(sink);
    logger.request('id-123', 'POST', 400, {
      password: 'private-secret',
      email: 'person@example.com',
      authorization: 'Bearer private-secret',
    });
    expect(output).not.toContain('private-secret');
    expect(output).not.toContain('person@example.com');
    expect(JSON.parse(output)).toMatchObject({
      requestId: 'id-123',
      method: 'POST',
      statusCode: 400,
    });
  });
  it('uses verifiable Argon2id hashes', async () => {
    const hash = await hashStaffPassword('unit-test-password-only');
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(await verify(hash, 'unit-test-password-only')).toBe(true);
  });
});
// Apply decorators explicitly in JS; production TypeScript emits design metadata.
class Input {}
IsString()(Input.prototype, 'name');
class Probe {
  submit(input) {
    return input;
  }
  fail() {
    throw new Error('postgresql://private:secret@host/customer-email');
  }
}
Controller('probe')(Probe);
Post()(
  Probe.prototype,
  'submit',
  Object.getOwnPropertyDescriptor(Probe.prototype, 'submit'),
);
Body()(Probe.prototype, 'submit', 0);
Reflect.defineMetadata('design:paramtypes', [Input], Probe.prototype, 'submit');
Post('fail')(
  Probe.prototype,
  'fail',
  Object.getOwnPropertyDescriptor(Probe.prototype, 'fail'),
);
describe('application HTTP integration (mocked database)', () => {
  let app;
  beforeAll(async () => {
    Object.assign(process.env, base, { NODE_ENV: 'test' });
    const { AppModule } = await import('../dist/app.module.js');
    const module = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [Probe],
    })
      .overrideProvider(DatabaseService)
      .useValue({})
      .compile();
    app = module.createNestApplication({ logger: false });
    configureHttp(app, validateEnvironment(base), { request() {} });
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
  });
  it('serves both health paths and no configuration', async () => {
    for (const path of ['/health', '/api/v1/health']) {
      const response = await request(app.getHttpServer()).get(path).expect(200);
      expect(response.body).toEqual({ status: 'ok' });
      expect(response.headers['x-request-id']).toBeTruthy();
    }
  });
  it('applies prefix and DTO allowlists', async () => {
    await request(app.getHttpServer())
      .post('/probe')
      .send({ name: 'test' })
      .expect(404);
    await request(app.getHttpServer())
      .post('/api/v1/probe')
      .send({ name: 'test' })
      .expect(201);
    const response = await request(app.getHttpServer())
      .post('/api/v1/probe')
      .send({ name: 123, password: 'private-secret' })
      .expect(400);
    expect(response.text).not.toContain('private-secret');
  });
  it('sanitizes unexpected errors and correlation IDs', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/probe/fail')
      .set('x-request-id', 'unsafe@example.com')
      .expect(500);
    expect(response.text).not.toContain('private');
    expect(response.headers['x-request-id']).not.toContain('@');
    expect(response.body).toEqual({
      code: 'HTTP_500',
      message: 'Internal server error',
      correlationId: response.headers['x-request-id'],
    });
  });
  it('permits only configured CORS origins', async () => {
    const allowed = await request(app.getHttpServer())
      .get('/health')
      .set('Origin', base.CORS_ALLOWED_ORIGINS);
    expect(allowed.headers['access-control-allow-origin']).toBe(
      base.CORS_ALLOWED_ORIGINS,
    );
    const denied = await request(app.getHttpServer())
      .get('/health')
      .set('Origin', 'https://unknown.example');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });
});
