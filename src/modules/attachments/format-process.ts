// Bounded, secret-free parser subprocess. Deployment still requires OS/container isolation.
import { verifyFormat } from './formats.js';
const [path, extension] = process.argv.slice(2);
if (!path || !extension) process.exitCode = 1;
else
  verifyFormat(path, extension, new AbortController().signal)
    .then((mime) => process.stdout.write(JSON.stringify(mime)))
    .catch(() => {
      process.exitCode = 1;
    });
