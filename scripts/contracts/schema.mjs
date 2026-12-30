import assert from 'node:assert/strict';
export function resolve(document, schema) {
  return schema?.$ref
    ? resolve(
        document,
        document.components.schemas[schema.$ref.split('/').at(-1)],
      )
    : schema;
}
export function assertSchema(document, schema, value, path = 'body') {
  schema = resolve(document, schema);
  if (!schema) return;
  if (value === null && schema.nullable) return;
  if (schema.allOf)
    for (const s of schema.allOf) assertSchema(document, s, value, path);
  if (schema.oneOf || schema.anyOf) {
    const matches = (schema.oneOf ?? schema.anyOf).filter((s) => {
      try {
        assertSchema(document, s, value, path);
        return true;
      } catch {
        return false;
      }
    });
    assert.ok(
      schema.oneOf ? matches.length === 1 : matches.length > 0,
      `${path}: union mismatch`,
    );
  }
  if (schema.not) {
    let matches = true;
    try {
      assertSchema(document, schema.not, value, path);
    } catch {
      matches = false;
    }
    assert.ok(!matches, `${path}: forbidden value`);
  }
  if (schema.enum)
    assert.ok(schema.enum.includes(value), `${path}: enum mismatch`);
  if (schema.type === 'object' || schema.properties) {
    assert.ok(
      value !== null && typeof value === 'object' && !Array.isArray(value),
      `${path}: expected object`,
    );
    for (const key of schema.required ?? [])
      assert.ok(Object.hasOwn(value, key), `${path}.${key}: required`);
    if (schema.minProperties !== undefined)
      assert.ok(
        Object.keys(value).length >= schema.minProperties,
        `${path}: too few fields`,
      );
    for (const [key, v] of Object.entries(value)) {
      if (!schema.properties?.[key])
        assert.notEqual(
          schema.additionalProperties,
          false,
          `${path}.${key}: unexpected field`,
        );
      else assertSchema(document, schema.properties[key], v, `${path}.${key}`);
    }
  } else if (schema.type === 'array') {
    assert.ok(Array.isArray(value), `${path}: expected array`);
    if (schema.minItems !== undefined)
      assert.ok(value.length >= schema.minItems, `${path}: too few items`);
    if (schema.maxItems !== undefined)
      assert.ok(value.length <= schema.maxItems, `${path}: too many items`);
    if (schema.uniqueItems)
      assert.equal(
        new Set(value.map((v) => JSON.stringify(v))).size,
        value.length,
        `${path}: duplicate items`,
      );
    for (const [i, v] of value.entries())
      assertSchema(document, schema.items, v, `${path}[${i}]`);
  } else if (schema.type === 'string') {
    assert.equal(typeof value, 'string', `${path}: expected string`);
    if (schema.minLength !== undefined)
      assert.ok([...value].length >= schema.minLength, `${path}: too short`);
    if (schema.maxLength !== undefined)
      assert.ok([...value].length <= schema.maxLength, `${path}: too long`);
    if (schema.pattern)
      assert.ok(
        new RegExp(schema.pattern).test(value),
        `${path}: pattern mismatch`,
      );
    if (schema.format === 'uuid')
      assert.ok(
        /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value),
        `${path}: invalid UUID`,
      );
    if (schema.format === 'date-time')
      assert.ok(
        value.includes('T') && Number.isFinite(Date.parse(value)),
        `${path}: invalid timestamp`,
      );
  } else if (schema.type === 'integer' || schema.type === 'number') {
    assert.equal(typeof value, 'number', `${path}: expected number`);
    assert.ok(Number.isFinite(value), `${path}: finite number required`);
    if (schema.type === 'integer')
      assert.ok(Number.isInteger(value), `${path}: integer required`);
    if (schema.minimum !== undefined)
      assert.ok(value >= schema.minimum, `${path}: below minimum`);
    if (schema.maximum !== undefined)
      assert.ok(value <= schema.maximum, `${path}: above maximum`);
  } else if (schema.type === 'boolean')
    assert.equal(typeof value, 'boolean', `${path}: expected boolean`);
}
export function findOperation(document, method, pathname) {
  for (const [path, methods] of Object.entries(document.paths)) {
    const pattern =
      '^' +
      path.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[^}]+\}/g, '[^/]+') +
      '/?$';
    if (new RegExp(pattern).test(pathname) && methods[method.toLowerCase()])
      return { path, operation: methods[method.toLowerCase()] };
  }
  return null;
}
export function assertResponse(document, method, url, response) {
  if (['HEAD', 'OPTIONS'].includes(method.toUpperCase())) return;
  const match = findOperation(
    document,
    method,
    new URL(url, 'http://localhost').pathname,
  );
  if (!match) {
    assert.equal(
      response.status,
      404,
      'Unmapped HTTP response must be scoped 404; route inventory separately detects undocumented registration',
    );
    return;
  }
  const { operation, path } = match;
  const schema =
    operation.responses[String(response.status)] ??
    (response.status >= 400 ? operation.responses.default : null);
  assert.ok(
    schema,
    `${method} ${path}: undocumented status ${response.status}`,
  );
  assertSchema(
    document,
    { type: 'string', format: 'uuid' },
    response.headers['x-request-id'],
    'correlation header',
  );
  if (response.status === 204) {
    assert.ok(!response.text, '204 must have empty body');
    return;
  }
  if (schema.content?.['application/octet-stream']) {
    assert.ok(
      response.headers['content-type'].startsWith('application/octet-stream'),
    );
    assert.ok(Buffer.isBuffer(response.body), 'Binary response must be bytes');
    assert.equal(
      response.body.length,
      Number(response.headers['content-length']),
    );
    assert.ok(response.headers['cache-control'].includes('no-store'));
    assert.equal(response.headers['x-content-type-options'], 'nosniff');
    assert.ok(
      response.headers['content-disposition'].startsWith('attachment;'),
    );
    assert.ok(response.headers['content-security-policy'].includes('sandbox'));
    return;
  }
  const bodySchema = schema.content?.['application/json']?.schema;
  assert.ok(bodySchema, `${method} ${path}: missing response schema`);
  assertSchema(document, bodySchema, response.body, `${method} ${path}`);
  if (response.status >= 400) {
    assert.equal(
      response.body.code,
      'HTTP_' + response.status,
      'Error code/status mismatch',
    );
    assert.equal(
      response.body.correlationId,
      response.headers['x-request-id'],
      'Correlation mismatch',
    );
  }
}
