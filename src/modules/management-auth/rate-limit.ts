import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import type { Request, Response } from 'express';
import { DatabaseService } from '../../database/database.module.js';
import { normalizeEmail } from '../customer-auth/crypto.js';
@Injectable()
export class ManagementRateLimit implements CanActivate {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
  ) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    const action = context.getHandler().name;
    const sensitive = [
      'login',
      'acceptInvitation',
      'verifyMfa',
      'recover',
      'requestEmail',
    ];
    const rules: Array<[string, number, number]> = [
      [
        `ip:${request.ip ?? request.socket.remoteAddress}`,
        sensitive.includes(action) ? 20 : 60,
        900,
      ],
    ];
    const email: unknown = request.body?.email;
    if (
      sensitive.includes(action) &&
      typeof email === 'string' &&
      email.length <= 320
    ) {
      rules.push([`email:${normalizeEmail(email)}`, 10, 900]);
      if (action === 'requestEmail')
        rules.push([`email:${normalizeEmail(email)}`, 1, 60]);
    }
    for (const [identity, limit, seconds] of rules) {
      const epoch = Math.floor(Date.now() / 1000 / seconds);
      const key = createHmac(
        'sha256',
        Buffer.from(
          this.config.getOrThrow<string>('MANAGEMENT_ACCESS_TOKEN_SECRET'),
          'hex',
        ),
      )
        .update(`management-rate:${action}:${identity}:${seconds}:${epoch}`)
        .digest('hex');
      const expiresAt = new Date((epoch + 1) * seconds * 1000);
      const rows = await this.db.$queryRaw<
        Array<{ hits: number }>
      >`INSERT INTO "AuthRateLimit" ("bucketKey", hits, "expiresAt") VALUES (${key}, 1, ${expiresAt}) ON CONFLICT ("bucketKey") DO UPDATE SET hits = "AuthRateLimit".hits + 1 RETURNING hits`;
      if (rows[0].hits > limit) {
        context
          .switchToHttp()
          .getResponse<Response>()
          .setHeader(
            'retry-after',
            String(
              Math.max(1, Math.ceil((expiresAt.getTime() - Date.now()) / 1000)),
            ),
          );
        throw new HttpException('Request failed', 429);
      }
    }
    await this.db
      .$executeRaw`DELETE FROM "AuthRateLimit" WHERE "bucketKey" IN (SELECT "bucketKey" FROM "AuthRateLimit" WHERE "expiresAt" < now() LIMIT 100)`;
    return true;
  }
}
