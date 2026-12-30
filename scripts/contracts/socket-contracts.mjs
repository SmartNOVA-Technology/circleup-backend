import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const catalog = JSON.parse(
  readFileSync('docs/direct-messages/events.v1.json', 'utf8'),
);
const source = readFileSync(
  'src/modules/direct-messages/dm.realtime.ts',
  'utf8',
);
const unique = (values) => [...new Set(values)].sort();
const clients = unique(
  [...source.matchAll(/event === '(dm\.[a-z.]+)'/g)].map((m) => m[1]),
);
const servers = unique(
  [...source.matchAll(/'(dm\.[a-z.]+\.v1)'/g)].map((m) => m[1]),
);
assert.equal(catalog.version, '1.0.0');
assert.equal(catalog.path, '/api/v1/chat/socket.io');
assert.deepEqual(
  Object.keys(catalog.clientEvents).sort(),
  clients,
  'DM handler/catalog drift',
);
assert.deepEqual(
  Object.keys(catalog.serverEvents).sort(),
  servers,
  'DM emitted event/catalog drift',
);
for (const contract of Object.values(catalog.clientEvents)) {
  assert.equal(typeof contract.required, 'object');
  assert.equal(typeof contract.optional, 'object');
  assert.equal(typeof contract.success, 'string');
}
console.log(
  `DM socket catalog verified: ${clients.length} client handlers, ${servers.length} server event names; payload projections additionally checked by actual Socket.IO integration tests`,
);
