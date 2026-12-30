import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SignJWT, jwtVerify } from 'jose';
export const MANAGEMENT_AUDIENCE = 'circleup-management';
@Injectable()
export class ManagementAccessTokens {
  private readonly key: Uint8Array;
  private readonly issuer: string;
  readonly lifetime = 300;
  constructor(config: ConfigService) {
    this.key = Buffer.from(
      config.getOrThrow<string>('MANAGEMENT_ACCESS_TOKEN_SECRET'),
      'hex',
    );
    this.issuer = config.getOrThrow<string>('MANAGEMENT_TOKEN_ISSUER');
  }
  sign(staffId: string, sessionId: string) {
    return new SignJWT({ sid: sessionId })
      .setProtectedHeader({ alg: 'HS256', typ: 'at+jwt' })
      .setSubject(staffId)
      .setIssuer(this.issuer)
      .setAudience(MANAGEMENT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${this.lifetime}s`)
      .sign(this.key);
  }
  async verify(value: string) {
    try {
      const { payload } = await jwtVerify(value, this.key, {
        algorithms: ['HS256'],
        issuer: this.issuer,
        audience: MANAGEMENT_AUDIENCE,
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
      return { staffId: payload.sub, sessionId: payload.sid };
    } catch {
      throw new UnauthorizedException();
    }
  }
}
