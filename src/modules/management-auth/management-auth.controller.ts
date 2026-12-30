import {
  Body,
  Controller,
  Get,
  Post,
  Delete,
  Param,
  ParseUUIDPipe,
  Req,
  UseGuards,
  HttpCode,
  Header,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorResponse,
  AcceptedResponse,
  EmptyInput,
} from '../customer-auth/dto.js';
import { ManagementAuthService } from './management-auth.service.js';
import {
  ManagementGuard,
  ManagementPermissionGuard,
  ManagementPermissions,
  type ManagementRequest,
} from './guards.js';
import { ManagementRateLimit } from './rate-limit.js';
import {
  ManagementLoginInput,
  ManagementChallengeInput,
  ManagementCodeInput,
  ManagementRotateInput,
  ManagementRecoveryInput,
  ManagementTokenInput,
  ManagementRefreshInput,
  StaffInvitationInput,
  StaffAcceptInput,
  ManagementChallengeResponse,
  ManagementTokensResponse,
  ManagementEnrollmentResponse,
  ManagementConfirmationResponse,
  ManagementIdentityResponse,
  StaffInvitationResponse,
  StaffInvitationListItem,
  ManagementCurrentCodeInput,
  ManagementRecoveryCodesResponse,
} from './dto.js';
@ApiTags('Management authentication')
@ApiResponse({
  status: 400,
  type: ApiErrorResponse,
  description: 'Invalid request or unusable invitation/email token',
})
@ApiResponse({
  status: 401,
  type: ApiErrorResponse,
  description: 'Staff authentication/challenge failed',
})
@ApiResponse({
  status: 403,
  type: ApiErrorResponse,
  description: 'Required setup step or management permission missing',
})
@ApiResponse({
  status: 429,
  type: ApiErrorResponse,
  description: 'Rate limit exceeded; Retry-After seconds',
})
@ApiResponse({
  status: 500,
  type: ApiErrorResponse,
  description: 'Safe internal failure',
})
@UseGuards(ManagementRateLimit)
@Controller('management/auth')
export class ManagementAuthController {
  constructor(private readonly auth: ManagementAuthService) {}
  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: ManagementChallengeResponse,
    description:
      'Password proof only; SETUP or LOGIN challenge, never access tokens',
  })
  login(@Body() input: ManagementLoginInput) {
    return this.auth.login(input.email, input.password);
  }
  @Post('first-login/password')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: ManagementChallengeResponse,
    description:
      'Rotates initial password and replaces setup proof; password must differ',
  })
  rotatePassword(@Body() input: ManagementRotateInput) {
    return this.auth.rotatePassword(input.challengeToken, input.password);
  }
  @Post('first-login/email/request')
  @HttpCode(202)
  @ApiResponse({
    status: 202,
    type: AcceptedResponse,
    description: 'Sends verification through staff-only injectable delivery',
  })
  requestEmail(@Body() input: ManagementChallengeInput) {
    return this.auth.requestEmail(input.challengeToken);
  }
  @Post('first-login/email/verify')
  @HttpCode(204)
  @ApiResponse({
    status: 204,
    description: 'Consumes staff email verification link',
  })
  verifyEmail(@Body() input: ManagementTokenInput) {
    return this.auth.verifyEmail(input.token);
  }
  @Post('first-login/mfa/enroll')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: ManagementEnrollmentResponse,
    description:
      'One-time secret/URI disclosure; requires email verification and password rotation',
  })
  enroll(@Body() input: ManagementChallengeInput) {
    return this.auth.enroll(input.challengeToken);
  }
  @Post('first-login/mfa/confirm')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: ManagementConfirmationResponse,
    description:
      'Verifies TOTP, activates staff, returns one-time recovery codes, no session',
  })
  confirm(@Body() input: ManagementCodeInput) {
    return this.auth.confirm(input.challengeToken, input.code);
  }
  @Post('mfa/verify')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: ManagementTokensResponse,
    description:
      'Consumes password-verified LOGIN challenge and unused TOTP time step',
  })
  verifyMfa(@Body() input: ManagementCodeInput) {
    return this.auth.verifyMfa(input.challengeToken, input.code);
  }
  @Post('mfa/recover')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: ManagementChallengeResponse,
    description:
      'Password-verified LOGIN challenge plus one recovery code; revokes sessions/factors and returns restricted setup proof',
  })
  recover(@Body() input: ManagementRecoveryInput) {
    return this.auth.recover(input.challengeToken, input.recoveryCode);
  }
  @Post('mfa/recovery-codes')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @UseGuards(ManagementGuard)
  @ApiBearerAuth('staffBearer')
  @ApiResponse({
    status: 200,
    type: ManagementRecoveryCodesResponse,
    description:
      'Replaces unused recovery codes only after active-session authentication and fresh TOTP step-up',
  })
  regenerateRecovery(
    @Req() req: ManagementRequest,
    @Body() input: ManagementCurrentCodeInput,
  ) {
    return this.auth.regenerateRecovery(req.management, input.code);
  }
  @Post('refresh')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: ManagementTokensResponse,
    description:
      'Rotates staff-only family credentials; replay revokes the family',
  })
  refresh(@Body() input: ManagementRefreshInput) {
    return this.auth.refresh(input.refreshToken);
  }
  @Post('logout')
  @HttpCode(204)
  @UseGuards(ManagementGuard)
  @ApiBearerAuth('staffBearer')
  @ApiResponse({ status: 204, description: 'Revokes staff session family' })
  logout(@Req() req: ManagementRequest, @Body() input: EmptyInput) {
    void input;
    return this.auth.logout(req.management);
  }
  @Post('logout-all')
  @HttpCode(204)
  @UseGuards(ManagementGuard)
  @ApiBearerAuth('staffBearer')
  @ApiResponse({ status: 204, description: 'Revokes all staff sessions' })
  logoutAll(@Req() req: ManagementRequest, @Body() input: EmptyInput) {
    void input;
    return this.auth.logout(req.management, true);
  }
  @Get('me')
  @Header('Cache-Control', 'no-store')
  @UseGuards(ManagementGuard)
  @ApiBearerAuth('staffBearer')
  @ApiResponse({
    status: 200,
    type: ManagementIdentityResponse,
    description:
      'Own staff identity only; no MFA material, hashes or session credentials',
  })
  me(@Req() req: ManagementRequest) {
    return this.auth.me(req.management);
  }
  @Post('onboarding/accept')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: ManagementChallengeResponse,
    description:
      'Consumes email-bound staff invitation and creates restricted identity/credentials; no public registration',
  })
  acceptInvitation(@Body() input: StaffAcceptInput) {
    return this.auth.acceptInvitation(input.token, input.email, input.password);
  }
}
@ApiTags('Staff invitations')
@ApiBearerAuth('staffBearer')
@ApiResponse({
  status: 400,
  type: ApiErrorResponse,
  description: 'Invalid invitation or input',
})
@ApiResponse({
  status: 401,
  type: ApiErrorResponse,
  description: 'Active MFA-verified staff session required',
})
@ApiResponse({
  status: 403,
  type: ApiErrorResponse,
  description: 'SUPER_ADMIN required',
})
@ApiResponse({
  status: 429,
  type: ApiErrorResponse,
  description: 'Rate limit exceeded',
})
@ApiResponse({
  status: 500,
  type: ApiErrorResponse,
  description: 'Safe internal failure',
})
@UseGuards(ManagementRateLimit, ManagementGuard, ManagementPermissionGuard)
@Controller('management/staff/invitations')
export class ManagementInvitationsController {
  constructor(private readonly auth: ManagementAuthService) {}
  @Post()
  @ManagementPermissions('staff:invite')
  @ApiResponse({
    status: 201,
    type: StaffInvitationResponse,
    description:
      'Issues a role-bound staff invitation; bearer token sent only to invited email',
  })
  invite(@Req() req: ManagementRequest, @Body() input: StaffInvitationInput) {
    return this.auth.invite(
      req.management,
      input.email,
      input.role,
      new Date(input.expiresAt),
    );
  }
  @Get()
  @Header('Cache-Control', 'no-store')
  @ManagementPermissions('staff:invitations:read')
  @ApiResponse({
    status: 200,
    type: [StaffInvitationListItem],
    description: 'Latest 100 staff invitations; no invitation token hashes',
  })
  invitations(@Req() req: ManagementRequest) {
    return this.auth.invitations(req.management);
  }
  @Delete(':id')
  @HttpCode(204)
  @ManagementPermissions('staff:invitations:revoke')
  @ApiResponse({
    status: 204,
    description:
      'Revokes an unaccepted invitation; already-revoked is idempotent',
  })
  revokeInvitation(
    @Req() req: ManagementRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.auth.revokeInvitation(req.management, id);
  }
}

// Compatibility with the existing management identity route in the handoff contract.
@ApiTags('Management identity')
@ApiBearerAuth('staffBearer')
@ApiResponse({
  status: 401,
  type: ApiErrorResponse,
  description: 'Active MFA-verified staff session required',
})
@ApiResponse({
  status: 429,
  type: ApiErrorResponse,
  description: 'Rate limit exceeded',
})
@ApiResponse({
  status: 500,
  type: ApiErrorResponse,
  description: 'Safe internal failure',
})
@UseGuards(ManagementRateLimit, ManagementGuard)
@Controller('management')
export class ManagementIdentityController {
  constructor(private readonly auth: ManagementAuthService) {}
  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: ManagementIdentityResponse,
    description:
      'Compatibility alias for /management/auth/me; own staff identity only',
  })
  me(@Req() req: ManagementRequest) {
    return this.auth.me(req.management);
  }
}
