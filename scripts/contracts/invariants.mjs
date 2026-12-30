import assert from 'node:assert/strict';
import { operationId } from './routes.mjs';
export function assertRouteContract(document, routes) {
  const documented = Object.entries(document.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, operation]) => ({
      path,
      method,
      operation,
    })),
  );
  const key = (r) => r.method + ' ' + r.path;
  assert.equal(
    new Set(routes.map(key)).size,
    routes.length,
    'Duplicate registered route',
  );
  assert.deepEqual(
    documented.map(key).sort(),
    routes.map(key).sort(),
    'Missing/undocumented routes',
  );
  assert.equal(
    new Set(documented.map((r) => r.operation.operationId)).size,
    documented.length,
    'Duplicate operation IDs',
  );
  for (const r of routes) {
    const op = document.paths[r.path][r.method];
    assert.equal(
      op.operationId,
      operationId(r.method, r.path),
      'Unstable operation ID',
    );
    const expected = r.scheme ? [{ [r.scheme]: [] }] : [];
    assert.deepEqual(op.security, expected, 'Authentication scheme mismatch');
    assert.deepEqual(
      op['x-management-permissions'] ?? [],
      r.permissions,
      'Management permission mismatch',
    );
    assert.ok(op.responses[String(r.status)], 'Success status mismatch');
    const pathNames = [...r.path.matchAll(/\{([^}]+)\}/g)]
      .map((m) => m[1])
      .sort();
    const params = (op.parameters ?? []).filter((p) => p.in === 'path');
    assert.deepEqual(
      params.map((p) => p.name).sort(),
      pathNames,
      'Path parameter mismatch',
    );
    for (const p of params) {
      assert.equal(p.required, true, 'Path parameter not required');
      assert.equal(p.schema?.format, 'uuid', 'UUID pipe contract mismatch');
    }
  }
}
