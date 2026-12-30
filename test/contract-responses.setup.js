// Runs on existing HTTP suites: observations use actual service results and PostgreSQL fixtures.
import request from 'supertest';
import { readFileSync } from 'node:fs';
import { assertResponse } from '../scripts/contracts/schema.mjs';
const document = JSON.parse(
  readFileSync('docs/contracts/circleup-api-v0.13.0.json', 'utf8'),
);
const original = request.Test.prototype.assert;
request.Test.prototype.assert = function (error, response, callback) {
  // Probe is registered only by foundation.test.js, never by the production AppModule.
  if (
    ['/api/v1/probe', '/api/v1/probe/fail'].includes(new URL(this.url).pathname)
  )
    return original.call(this, error, response, callback);
  let contractError;
  if (response) {
    try {
      assertResponse(document, this.method, this.url, response);
    } catch (e) {
      contractError = e;
    }
  }
  return original.call(this, error, response, function (existingError, result) {
    callback.call(this, contractError ?? existingError, result);
  });
};
