import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FileFormatError } from './formats.js';
import { MIME } from './policy.js';
const execute = promisify(execFile);
export async function verifyIsolated(
  path: string,
  extension: string,
  signal: AbortSignal,
) {
  try {
    const { stdout } = await execute(
      process.execPath,
      [
        '--max-old-space-size=192',
        fileURLToPath(new URL('./format-process.js', import.meta.url)),
        path,
        extension,
      ],
      {
        cwd: dirname(path),
        env: { LANG: 'C.UTF-8', VIPS_CONCURRENCY: '1' },
        signal,
        maxBuffer: 1024,
        encoding: 'utf8',
        killSignal: 'SIGKILL',
      },
    );
    const mime: unknown = JSON.parse(stdout);
    if (mime !== MIME[extension]) throw new FileFormatError();
    return mime as string;
  } catch {
    signal.throwIfAborted();
    throw new FileFormatError();
  }
}
