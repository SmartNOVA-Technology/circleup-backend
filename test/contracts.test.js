import 'reflect-metadata';
import { beforeAll, afterAll, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { ValidationPipe } from '@nestjs/common';
import { getMetadataStorage } from 'class-validator';
import SwaggerParser from '@apidevtools/swagger-parser';
import request from 'supertest';
import { contractApplication } from '../scripts/contracts/context.mjs';
import {
  controllerRoutes,
  registeredRoutes,
} from '../scripts/contracts/routes.mjs';
import { assertRouteContract } from '../scripts/contracts/invariants.mjs';
import {
  assertSchema,
  assertResponse,
  resolve,
} from '../scripts/contracts/schema.mjs';
const document = JSON.parse(
  readFileSync('docs/contracts/circleup-api-v0.13.0.json', 'utf8'),
);
const domains = {
  'customer-auth': 12,
  'management-auth': 18,
  workspaces: 20,
  'plans-tasks': 17,
  assistance: 9,
  notifications: 9,
  chat: 16,
  dm: 24,
  files: 11,
  discussions: 6,
  moderation: 13,
  'privacy-review': 4,
};
let app, routes;
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  validationError: { target: false, value: false },
});
beforeAll(async () => {
  app = await contractApplication();
  routes = controllerRoutes(app);
});
afterAll(async () => {
  await app?.close();
});
function schemaFor(route, input) {
  const op = document.paths[route.path][route.method];
  return input.kind === 3
    ? resolve(document, op.requestBody?.content?.['application/json']?.schema)
    : {
        type: 'object',
        additionalProperties: false,
        properties: Object.fromEntries(
          (op.parameters ?? [])
            .filter((p) => p.in === 'query')
            .map((p) => [p.name, p.schema]),
        ),
        required: (op.parameters ?? [])
          .filter((p) => p.in === 'query' && p.required)
          .map((p) => p.name),
      };
}
function valueFor(field, name) {
  field = resolve(document, field);
  if (field.enum) return field.enum.find((v) => v !== null);
  if (field.nullable) return null;
  if (field.type === 'integer' || field.type === 'number')
    return field.default ?? field.minimum ?? 1;
  if (field.type === 'boolean') return true;
  if (field.type === 'array') return [valueFor(field.items, name)];
  if (field.format === 'uuid') return randomUUID();
  if (field.format === 'email') return 'synthetic@example.invalid';
  if (name.endsWith('At')) return new Date(Date.now() + 3600000).toISOString();
  if (name === 'locale') return 'en-US';
  if (name === 'timeZone') return 'UTC';
  if (name === 'purposeCode') return 'CONTRACT_TEST';
  if (name === 'password') return 'Synthetic contract password 123!';
  if (field.pattern?.includes('{64}')) return 'a'.repeat(64);
  if (field.pattern?.includes('{6}')) return '123456';
  if (field.pattern?.includes('{43}')) return 'a'.repeat(43);
  return 'Synthetic';
}
function sample(schema) {
  return Object.fromEntries(
    Object.entries(schema.properties ?? {}).map(([name, field]) => [
      name,
      valueFor(field, name),
    ]),
  );
}
function inputs() {
  return routes.flatMap((route) =>
    route.inputs
      .filter((i) => [3, 4].includes(i.kind) && i.type)
      .map((input) => ({ route, input, schema: schemaFor(route, input) })),
  );
}
it('counts actual registered 159 business routes and 2 liveness aliases independently of Swagger', () => {
  const registered = registeredRoutes(app);
  expect(registered).toHaveLength(161);
  expect(routes.filter((r) => !r.health)).toHaveLength(159);
  expect(
    routes
      .filter((r) => r.health)
      .map((r) => r.path)
      .sort(),
  ).toEqual(['/api/v1/health', '/health']);
  expect(registered).toEqual(
    routes.map(({ method, path }) => ({ method, path })),
  );
  assertRouteContract(document, routes);
});
it('preserves twelve domain contracts and reconciles every method/path/schema to the unified document', () => {
  let count = 0;
  for (const [name, expected] of Object.entries(domains)) {
    const domain = JSON.parse(
      readFileSync(`docs/contracts/${name}.openapi.json`, 'utf8'),
    );
    const operations = Object.entries(domain.paths).flatMap(([path, methods]) =>
      Object.entries(methods).map(([method, op]) => ({ path, method, op })),
    );
    expect(operations).toHaveLength(expected);
    count += operations.length;
    for (const { path, method, op } of operations) {
      const unified = document.paths[path]?.[method];
      expect(unified).toBeTruthy();
      expect(unified['x-domain-operation-id']).toBe(op.operationId);
      expect(unified.security).toEqual(op.security);
      expect(unified.requestBody).toEqual(op.requestBody);
      expect(unified.responses).toEqual(op.responses);
    }
    for (const [key, schema] of Object.entries(domain.components.schemas))
      expect(document.components.schemas[key]).toEqual(schema);
  }
  expect(count).toBe(159);
});
it('defines required UUID path parameters, pagination, version conflicts and error correlation schemas', () => {
  for (const r of routes) {
    const op = document.paths[r.path][r.method];
    for (const p of op.parameters ?? []) {
      if (p.in === 'path') {
        expect(p.required).toBe(true);
        expect(p.schema.format).toBe('uuid');
      }
      if (p.in === 'query' && p.name === 'limit')
        expect(p.schema).toMatchObject({
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: r.path.includes('/chat') || r.path.includes('/dm') ? 30 : 20,
        });
    }
    if (!r.health)
      expect(
        op.responses.default.content['application/json'].schema.$ref,
      ).toContain('ApiErrorResponse');
  }
  expect(
    document.components.schemas.ApiErrorResponse.properties.correlationId
      .format,
  ).toBe('uuid');
});
it('security schemes match real guard metadata and body proofs are never mistaken for staff JWTs', () => {
  expect(Object.keys(document.components.securitySchemes).sort()).toEqual([
    'customerBearer',
    'staffBearer',
  ]);
  for (const r of routes) {
    const op = document.paths[r.path][r.method];
    expect(op.security).toEqual(r.scheme ? [{ [r.scheme]: [] }] : []);
    if (r.path.includes('/management/'))
      expect(r.scheme).not.toBe('customerBearer');
    if (r.scheme === 'customerBearer')
      expect(r.path).not.toContain('/management/');
  }
  const setup = routes.find((r) => r.handler === 'rotatePassword');
  expect(document.paths[setup.path][setup.method].security).toEqual([]);
  expect(document.paths[setup.path][setup.method].requestBody).toBeTruthy();
});
it('all reflected body/query DTOs accept contract-generated valid shapes through the actual ValidationPipe', async () => {
  const rows = inputs();
  expect(rows.length).toBeGreaterThan(50);
  for (const { route, input, schema } of rows) {
    expect(schema, route.controller + '.' + route.handler).toBeTruthy();
    const value = sample(schema);
    assertSchema(document, schema, value);
    try {
      await pipe.transform(value, {
        type: input.kind === 3 ? 'body' : 'query',
        metatype: input.type,
      });
    } catch (error) {
      throw new Error(
        input.type.name + ': ' + JSON.stringify(error.getResponse?.() ?? {}),
      );
    }
  }
});
it('all reflected DTOs reject unapproved request fields rather than trusting frontend authority', async () => {
  for (const { input, schema } of inputs())
    await expect(
      pipe.transform(
        { ...sample(schema), unapprovedRecipientId: randomUUID() },
        { type: input.kind === 3 ? 'body' : 'query', metatype: input.type },
      ),
    ).rejects.toMatchObject({ status: 400 });
});
it('documented input fields exactly match the runtime validator allowlists', () => {
  for (const { input, schema } of inputs()) {
    const accepted = [
      ...new Set(
        getMetadataStorage()
          .getTargetValidationMetadatas(input.type, '', false, false)
          .map((m) => m.propertyName),
      ),
    ].sort();
    expect(
      Object.keys(schema.properties ?? {}).sort(),
      input.type.name,
    ).toEqual(accepted);
  }
});
it('required body fields fail validation when removed, including inherited DTO requirements', async () => {
  let checks = 0;
  for (const { input, schema } of inputs().filter((i) => i.input.kind === 3))
    for (const key of schema.required ?? []) {
      const value = sample(schema);
      delete value[key];
      await expect(
        pipe.transform(value, { type: 'body', metatype: input.type }),
      ).rejects.toMatchObject({ status: 400 });
      checks++;
    }
  expect(checks).toBeGreaterThan(50);
});
it('nullable profile text and permissive ISO expiry inputs reflect existing accepted behavior', async () => {
  const profile = routes.find((r) => r.handler === 'updateProfile'),
    input = profile.inputs.find((i) => i.kind === 3);
  for (const givenName of ['Synthetic', null]) {
    const value = { givenName };
    assertSchema(
      document,
      { $ref: '#/components/schemas/UpdateProfileInput' },
      value,
    );
    await pipe.transform(value, { type: 'body', metatype: input.type });
  }
  expect(() =>
    assertSchema(
      document,
      { $ref: '#/components/schemas/UpdateProfileInput' },
      { givenName: {} },
    ),
  ).toThrow();
  for (const row of inputs().filter((r) => r.schema.properties?.expiresAt)) {
    const value = { ...sample(row.schema), expiresAt: '2035-01-01' };
    assertSchema(document, row.schema, value);
    await pipe.transform(value, { type: 'body', metatype: row.input.type });
  }
});
it('response schemas exclude storage/auth internals and constrain one-time secret disclosure to authentication', () => {
  const forbidden =
    /^(passwordHash|tokenHash|refreshTokenHash|emailNormalized|avatarObjectKey|objectKey|encryptedSecret|ciphertext|requestMessage|reviewReason|safePayload|safeMetadata)$/;
  function walk(schema, path, seen = new Set()) {
    if (schema?.$ref) {
      if (seen.has(schema.$ref)) return;
      seen.add(schema.$ref);
      schema = resolve(document, schema);
    }
    for (const [name, field] of Object.entries(schema?.properties ?? {})) {
      const permittedOwnStaffEmail =
        name === 'emailNormalized' &&
        ['/api/v1/management/auth/me', '/api/v1/management/me'].includes(path);
      expect(
        forbidden.test(name) && !permittedOwnStaffEmail,
        path + '.' + name,
      ).toBe(false);
      if (
        [
          'accessToken',
          'refreshToken',
          'challengeToken',
          'secret',
          'otpauthUri',
          'recoveryCodes',
        ].includes(name)
      )
        expect(path).toMatch(/\/auth\//);
      walk(field, path, seen);
    }
    if (schema?.items) walk(schema.items, path, seen);
  }
  for (const [path, methods] of Object.entries(document.paths))
    for (const op of Object.values(methods))
      for (const [status, response] of Object.entries(op.responses))
        if (status.startsWith('2'))
          walk(response.content?.['application/json']?.schema, path);
});
it('actual liveness aliases and safe 404 responses validate against concrete response schemas', async () => {
  for (const path of ['/health', '/api/v1/health']) {
    const response = await request(app.getHttpServer()).get(path).expect(200);
    assertResponse(document, 'GET', path, response);
  }
  const response = await request(app.getHttpServer())
    .get('/not-an-endpoint')
    .expect(404);
  assertSchema(
    document,
    { $ref: '#/components/schemas/ApiErrorResponse' },
    response.body,
  );
});
it('strict response validation detects incorrect projections, unsafe extra fields and wrong statuses', () => {
  const response = {
    status: 200,
    headers: { 'x-request-id': randomUUID() },
    body: { status: 'ok' },
  };
  expect(() =>
    assertResponse(document, 'GET', '/health', {
      ...response,
      body: { status: 'ok', passwordHash: 'synthetic' },
    }),
  ).toThrow();
  expect(() =>
    assertResponse(document, 'GET', '/health', { ...response, status: 201 }),
  ).toThrow();
  expect(() =>
    assertResponse(document, 'GET', '/health', {
      ...response,
      body: { status: 'incorrect' },
    }),
  ).toThrow();
});
for (const name of [
  'missing route',
  'undocumented route',
  'duplicate operation ID',
  'security mismatch',
  'wrong status',
  'missing path parameter',
])
  it(`contract negative control detects ${name}`, () => {
    const changed = structuredClone(document),
      protectedRoute = routes.find(
        (r) => r.path.includes('{') && r.scheme === 'customerBearer',
      ),
      op = changed.paths[protectedRoute.path][protectedRoute.method];
    if (name === 'missing route')
      delete changed.paths[protectedRoute.path][protectedRoute.method];
    if (name === 'undocumented route')
      changed.paths['/api/v1/unimplemented'] = { get: structuredClone(op) };
    if (name === 'duplicate operation ID')
      op.operationId = changed.paths['/health'].get.operationId;
    if (name === 'security mismatch') op.security = [{ staffBearer: [] }];
    if (name === 'wrong status')
      delete op.responses[String(protectedRoute.status)];
    if (name === 'missing path parameter') op.parameters = [];
    expect(() => assertRouteContract(changed, routes)).toThrow();
  });
it('consolidated OpenAPI is structurally valid', async () => {
  await SwaggerParser.validate(structuredClone(document));
});
