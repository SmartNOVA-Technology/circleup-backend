import {
  LifecycleCompatibility,
  inspectCompatibilitySchema,
} from './lifecycle-compatibility.js';
import {
  Global,
  Injectable,
  Module,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
export function databaseOptions(url: string) {
  return {
    connectionString: url,
    max: 10,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
  };
}
@Injectable()
export class DatabaseService
  extends PrismaClient
  implements OnModuleInit, OnApplicationShutdown
{
  constructor(config: ConfigService) {
    super({
      omit: {
        user: { lifecycleVersion: true, authorizationGeneration: true },
        workspace: { authorizationGeneration: true },
      },
      adapter: new PrismaPg(
        databaseOptions(config.getOrThrow<string>('DATABASE_URL')),
      ),
      errorFormat: 'minimal',
      log: [],
    });
  }
  async onModuleInit() {
    await this.$connect();
    await inspectCompatibilitySchema(this, true);
  }
  async onApplicationShutdown() {
    await this.$disconnect();
  }
}
@Global()
@Module({
  providers: [DatabaseService, LifecycleCompatibility],
  exports: [DatabaseService, LifecycleCompatibility],
})
export class DatabaseModule {}
