import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  UseGuards,
  Header,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExtraModels,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CustomerAuthService } from './customer-auth.service.js';
import { CustomerRateLimit } from './rate-limit.js';
import { CustomerGuard, type CustomerRequest } from './customer.guard.js';
import {
  AcceptedResponse,
  ApiErrorResponse,
  EmptyInput,
  EmailInput,
  LoginInput,
  RefreshInput,
  RegisterInput,
  ResetInput,
  TokenInput,
  TokensResponse,
} from './dto.js';
@ApiTags('Customer authentication')
@ApiExtraModels(ApiErrorResponse)
@ApiResponse({
  status: 400,
  type: ApiErrorResponse,
  description: 'Invalid request or unusable one-time token',
})
@ApiResponse({
  status: 401,
  type: ApiErrorResponse,
  description: 'Authentication failed',
})
@ApiResponse({
  status: 429,
  type: ApiErrorResponse,
  description: 'Rate limit exceeded; Retry-After header gives seconds',
})
@ApiResponse({
  status: 500,
  type: ApiErrorResponse,
  description: 'Internal failure; no credentials or private details exposed',
})
@UseGuards(CustomerRateLimit)
@Controller('auth')
export class CustomerAuthController {
  constructor(private readonly auth: CustomerAuthService) {}
  @Post('register')
  @HttpCode(202)
  @ApiResponse({
    status: 202,
    type: AcceptedResponse,
    description:
      'Generic response for new and existing emails; no authentication tokens',
  })
  register(@Body() input: RegisterInput) {
    return this.auth.register(input);
  }
  @Post('verify-email')
  @HttpCode(204)
  @ApiResponse({
    status: 204,
    description:
      'Activated atomically or idempotent retry of the same unexpired consumed verification link',
  })
  verifyEmail(@Body() input: TokenInput) {
    return this.auth.verifyEmail(input.token);
  }
  @Post('resend-verification')
  @HttpCode(202)
  @ApiResponse({
    status: 202,
    type: AcceptedResponse,
    description:
      'Generic response; supersedes earlier verification links when eligible',
  })
  resendVerification(@Body() input: EmailInput) {
    return this.auth.resendVerification(input.email);
  }
  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: TokensResponse,
    description:
      'Verified ACTIVE customer; access token 600 seconds, opaque refresh credential',
  })
  login(@Body() input: LoginInput) {
    return this.auth.login(input.email, input.password);
  }
  @Post('refresh')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: TokensResponse,
    description:
      'Rotates refresh credential; replay revokes the entire family, including access sessions',
  })
  refresh(@Body() input: RefreshInput) {
    return this.auth.refresh(input.refreshToken);
  }
  @Post('logout')
  @HttpCode(204)
  @UseGuards(CustomerGuard)
  @ApiBearerAuth('customerBearer')
  @ApiResponse({
    status: 204,
    description: 'Revokes current customer session family',
  })
  logout(@Req() request: CustomerRequest, @Body() input: EmptyInput) {
    void input;
    return this.auth.logout(request.customer);
  }
  @Post('logout-all')
  @HttpCode(204)
  @UseGuards(CustomerGuard)
  @ApiBearerAuth('customerBearer')
  @ApiResponse({
    status: 204,
    description: 'Revokes every session for the authenticated customer',
  })
  logoutAll(@Req() request: CustomerRequest, @Body() input: EmptyInput) {
    void input;
    return this.auth.logout(request.customer, true);
  }
  @Post('forgot-password')
  @HttpCode(202)
  @ApiResponse({
    status: 202,
    type: AcceptedResponse,
    description: 'Generic response regardless of identity or eligibility',
  })
  forgotPassword(@Body() input: EmailInput) {
    return this.auth.forgotPassword(input.email);
  }
  @Post('reset-password')
  @HttpCode(204)
  @ApiResponse({
    status: 204,
    description:
      'Consumes reset link, changes password, revokes all sessions and remaining action tokens; no automatic login',
  })
  resetPassword(@Body() input: ResetInput) {
    return this.auth.resetPassword(input.token, input.password);
  }
}
