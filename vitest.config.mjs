import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { setupFiles: ['./test/contract-responses.setup.js'] },
});
