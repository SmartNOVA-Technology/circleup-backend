import { format, resolveConfig } from 'prettier';
import { draftReconciliation } from './drafts.mjs';
import { writeFileSync, readFileSync } from 'node:fs';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import SwaggerParser from '@apidevtools/swagger-parser';
import { contractApplication } from './context.mjs';
import { controllerRoutes, registeredRoutes, operationId } from './routes.mjs';
import { normalizeDocument } from './normalize.mjs';
const app = await contractApplication();
try {
  const controllers = controllerRoutes(app),
    registered = registeredRoutes(app);
  const key = (r) => r.method + ' ' + r.path;
  if (
    JSON.stringify(controllers.map(key)) !== JSON.stringify(registered.map(key))
  )
    throw new Error('Registered Express/Nest controller route drift');
  if (new Set(registered.map(key)).size !== registered.length)
    throw new Error('Duplicate registered method/path');
  const document = normalizeDocument(
    SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('CircleUp implemented REST API')
        .setVersion('0.13.0')
        .setDescription(
          'Implemented backend contract: 159 business operations plus two public liveness aliases. Workspace chat and private DMs are implemented; secure file sharing is implemented with external storage/scanning disabled pending approval; this is not final backend readiness approval. Customer/staff audiences are separate.',
        )
        .addBearerAuth(
          { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
          'customerBearer',
        )
        .addBearerAuth(
          { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
          'staffBearer',
        )
        .build(),
    ),
    app,
  );
  const inventory = [];
  for (const [path, methods] of Object.entries(document.paths))
    for (const [method, op] of Object.entries(methods)) {
      const route = controllers.find((r) => key(r) === key({ method, path }));
      op['x-domain-operation-id'] = op.operationId;
      op.operationId = operationId(method, path);
      inventory.push({
        method,
        path,
        operationId: op.operationId,
        domainOperationId: op['x-domain-operation-id'],
        controller: route.controller,
        handler: route.handler,
        security: route.scheme ?? 'public/body-proof',
        successStatus: route.status,
        authorization: op['x-authorization'],
        health: route.health,
      });
    }
  document['x-implemented-operation-count'] = inventory.filter(
    (r) => !r.health,
  ).length;
  document['x-liveness-operation-count'] = inventory.filter(
    (r) => r.health,
  ).length;
  await SwaggerParser.validate(structuredClone(document));
  function output(target, value) {
    const text = JSON.stringify(value, null, 2) + '\n';
    if (process.argv.includes('--check')) {
      if (readFileSync(target, 'utf8') !== text)
        throw new Error(`Contract drift: ${target}`);
    } else writeFileSync(target, text);
  }
  output('docs/contracts/circleup-api-v0.13.0.json', document);
  output('docs/contracts/circleup-api-v0.12.0.json', document);
  output('docs/contracts/circleup-api-v0.11.0.json', document);
  output('docs/contracts/circleup-api-v0.10.0.json', document);
  output('docs/contracts/circleup-api-v0.9.0.json', document); // Compatibility filename alias; info.version is authoritative.
  output('docs/contracts/implemented-routes.json', {
    business: inventory.filter((r) => !r.health).length,
    liveness: inventory.filter((r) => r.health).length,
    total: registered.length,
    routes: inventory.sort((a, b) => key(a).localeCompare(key(b))),
  });
  output(
    'docs/contracts/draft-reconciliation.json',
    await draftReconciliation(document),
  );
  const summary = [
    '# Implemented API operation inventory — CU-BE-014A.1',
    '',
    'Generated from initialized Express registration and Nest controller/guard metadata. 159 business operations plus 2 liveness aliases = 161 explicit method/path registrations. Implicit HEAD/CORS OPTIONS handling is not a separate controller operation. The management identity compatibility alias remains within the prior 84 baseline.',
    '',
    'Full machine data: ../contracts/implemented-routes.json. Canonical contract: ../contracts/circleup-api-v0.13.0.json. Domain operation IDs remain mapped in x-domain-operation-id.',
    '',
    '| Method | Registered path | Success | Guard context | Source handler |',
    '| --- | --- | --- | --- | --- |',
    ...inventory.map(
      (r) =>
        `| ${r.method.toUpperCase()} | ${r.path} | ${r.successStatus} | ${r.security} | ${r.controller}.${r.handler} |`,
    ),
  ];
  const markdown = await format(summary.join('\n') + '\n', {
    ...(await resolveConfig('docs/readiness/api-operation-inventory.md')),
    parser: 'markdown',
  });
  const target = 'docs/readiness/api-operation-inventory.md';
  if (process.argv.includes('--check')) {
    if (readFileSync(target, 'utf8') !== markdown)
      throw new Error('Route inventory markdown drift');
  } else writeFileSync(target, markdown);
  console.log(
    `Unified OpenAPI: ${inventory.filter((r) => !r.health).length} business + ${inventory.filter((r) => r.health).length} liveness routes; verified against Express registration`,
  );
} finally {
  await app.close();
}
