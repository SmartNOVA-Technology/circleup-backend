// Controlled local transport/verdict simulation ONLY; never a production scanner.
import { mkdtemp, chmod, rm, stat } from 'node:fs/promises';
import { createWriteStream, createReadStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
export class ControlledPrivateStore {
  active = true;
  objects = new Map();
  invalidHead = false;
  enabled() {
    return this.active;
  }
  async init() {
    this.root = await mkdtemp(join(tmpdir(), 'circleup-file-test-'));
    await chmod(this.root, 0o700);
  }
  async close() {
    await rm(this.root, { recursive: true, force: true });
  }
  async put(key, body, bytes, _sha, signal) {
    if (this.objects.has(key)) throw new Error('Overwrite prohibited');
    const version = randomUUID(),
      path = join(this.root, version);
    await pipeline(
      body,
      createWriteStream(path, { mode: 0o600, flags: 'wx' }),
      { signal },
    );
    this.objects.set(key, { version, path });
    return { version, bytes };
  }
  async head(key, version) {
    const o = this.objects.get(key);
    if (!o) return null;
    if (version && o.version !== version) throw new Error('Wrong version');
    return {
      version: this.invalidHead ? 'tampered' : o.version,
      bytes: (await stat(o.path)).size,
    };
  }
  async read(key, version, signal) {
    const o = this.objects.get(key);
    if (!o || o.version !== version) throw new Error('Wrong version');
    return createReadStream(o.path, { highWaterMark: 65536, signal });
  }
}
export class ControlledScanner {
  active = true;
  verdict = 'CLEAN';
  calls = 0;
  delay = 0;
  enabled() {
    return this.active;
  }
  async scan(_path, signal) {
    this.calls++;
    if (this.delay)
      await new Promise((resolve, reject) => {
        const t = setTimeout(resolve, this.delay);
        signal.addEventListener(
          'abort',
          () => {
            clearTimeout(t);
            reject(new Error('Simulated timeout'));
          },
          { once: true },
        );
      });
    if (this.verdict === 'ERROR') throw new Error('Simulated outage');
    return this.verdict;
  }
}
