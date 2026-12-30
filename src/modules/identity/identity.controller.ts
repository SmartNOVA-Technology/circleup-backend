import {
  Body,
  Controller,
  Get,
  Header,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  CustomerGuard,
  type CustomerRequest,
} from '../customer-auth/customer.guard.js';
import {
  AccountResponse,
  ProfileResponse,
  UpdateProfileInput,
  ApiErrorResponse,
} from '../customer-auth/dto.js';
import { CustomerRateLimit } from '../customer-auth/rate-limit.js';
import { IdentityService } from './identity.service.js';
@ApiTags('Customer identity')
@ApiBearerAuth('customerBearer')
@ApiResponse({
  status: 400,
  type: ApiErrorResponse,
  description: 'Invalid field or payload',
})
@ApiResponse({
  status: 401,
  type: ApiErrorResponse,
  description: 'Customer session required',
})
@ApiResponse({
  status: 404,
  type: ApiErrorResponse,
  description: 'Profile unavailable',
})
@ApiResponse({
  status: 429,
  type: ApiErrorResponse,
  description: 'Rate limit exceeded',
})
@ApiResponse({
  status: 500,
  type: ApiErrorResponse,
  description: 'Internal failure',
})
@UseGuards(CustomerRateLimit, CustomerGuard)
@Controller('me')
export class IdentityController {
  constructor(private readonly identity: IdentityService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: AccountResponse,
    description: 'Own account/security summary only',
  })
  account(@Req() request: CustomerRequest) {
    return this.identity.account(request.customer);
  }
  @Get('profile')
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: ProfileResponse,
    description:
      'Own personal display fields, excluding email/security data and raw avatar storage keys',
  })
  profile(@Req() request: CustomerRequest) {
    return this.identity.profile(request.customer);
  }
  @Patch('profile')
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: ProfileResponse,
    description:
      'Updates only the explicit profile allowlist; no role, email, avatar key or identity changes',
  })
  updateProfile(
    @Req() request: CustomerRequest,
    @Body() input: UpdateProfileInput,
  ) {
    return this.identity.update(request.customer, input);
  }
}
