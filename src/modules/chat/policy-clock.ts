import { Injectable } from '@nestjs/common';

// Policy evaluation uses the authoritative database instant in production.
// A Nest testing-module override can evaluate exact boundaries without changing
// persisted timestamps, PostgreSQL clocks, authentication clocks or SQL guards.
// There is no runtime configuration or request-controlled clock override.
@Injectable()
export class MessagePolicyClock {
  now(databaseTime: Date): Date {
    return databaseTime;
  }
}
