import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  CustomerAuthService,
  type CustomerContext,
} from './customer-auth.service.js';
export type CustomerRequest = Request & { customer: CustomerContext };
@Injectable()
export class CustomerGuard implements CanActivate {
  constructor(private readonly auth: CustomerAuthService) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<CustomerRequest>();
    const header = request.headers.authorization;
    if (!header || !/^Bearer [^\s]+$/.test(header))
      throw new UnauthorizedException();
    request.customer = await this.auth.authenticate(header.slice(7));
    return true;
  }
}
