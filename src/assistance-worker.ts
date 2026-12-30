import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { AssistanceWorker } from './modules/volunteering/assistance.worker.js';
import { createLogger } from './common/logger.js';
const logger = createLogger();
async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
    abortOnError: false,
  });
  let stopped = false;
  const stop = () => {
    stopped = true;
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    const worker = app.get(AssistanceWorker);
    while (!stopped) {
      try {
        const result = await worker.runBatch();
        if (result.failed) logger.event('assistance_worker_batch_failed');
      } catch {
        logger.event('assistance_worker_poll_failed');
      }
      if (!stopped) await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  } finally {
    await app.close();
    process.removeListener('SIGINT', stop);
    process.removeListener('SIGTERM', stop);
  }
}
main().catch(() => {
  logger.event('assistance_worker_start_failed');
  process.exitCode = 1;
});
