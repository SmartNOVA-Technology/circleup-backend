import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SignJWT, jwtVerify } from 'jose';
export const CUSTOMER_AUDIENCE = 'circleup-customer';
@Injectable()
export class CustomerAccessTokens {
  private readonly key: Uint8Array;
  private readonly issuer: string;
  readonly lifetime = 600;
  constructor(config: ConfigService) {
    this.key = Buffer.from(
      config.getOrThrow<string>('CUSTOMER_ACCESS_TOKEN_SECRET'),
      'hex',
    );
    this.issuer = config.getOrThrow<string>('CUSTOMER_TOKEN_ISSUER');
  }
  sign(userId: string, sessionId: string) {
    return new SignJWT({ sid: sessionId })
      .setProtectedHeader({ alg: 'HS256', typ: 'at+jwt' })
      .setSubject(userId)
      .setIssuer(this.issuer)
      .setAudience(CUSTOMER_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${this.lifetime}s`)
      .sign(this.key);
  }
  async verify(value: string) {
    try {
      const { payload } = await jwtVerify(value, this.key, {
        algorithms: ['HS256'],
        issuer: this.issuer,
        audience: CUSTOMER_AUDIENCE,
        typ: 'at+jwt',
        requiredClaims: ['sub', 'sid', 'iat', 'exp'],
      });
      const uuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (
        typeof payload.sub !== 'string' ||
        typeof payload.sid !== 'string' ||
        !uuid.test(payload.sub) ||
        !uuid.test(payload.sid)
      )
        throw new Error();
      return { userId: payload.sub, sessionId: payload.sid };
    } catch {
      throw new UnauthorizedException();
    }
  }
}
