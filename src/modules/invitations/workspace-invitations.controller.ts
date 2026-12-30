import {
  Body,
  Controller,
  Get,
  Post,
  Delete,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  UseGuards,
  HttpCode,
  Header,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  CustomerGuard,
  type CustomerRequest,
} from '../customer-auth/customer.guard.js';
import { CustomerRateLimit } from '../customer-auth/rate-limit.js';
import { ApiErrorResponse, EmptyInput } from '../customer-auth/dto.js';
import {
  WorkspaceInvitationInput,
  InvitationTokenInput,
  InvitationAcceptInput,
  PageInput,
  InvitationResponse,
  InvitationPageResponse,
  InvitationPreviewResponse,
  WorkspaceResponse,
} from '../workspaces/dto.js';
import { WorkspaceInvitationsService } from './workspace-invitations.service.js';
@ApiTags('Customer workspace invitations')
@ApiBearerAuth('customerBearer')
@ApiResponse({
  status: 400,
  type: ApiErrorResponse,
  description: 'Invalid input/query/identifier',
})
@ApiResponse({
  status: 401,
  type: ApiErrorResponse,
  description: 'Verified ACTIVE customer required; management tokens rejected',
})
@ApiResponse({
  status: 403,
  type: ApiErrorResponse,
  description: 'Workspace OWNER/ADMIN permission required',
})
@ApiResponse({
  status: 404,
  type: ApiErrorResponse,
  description: 'Inaccessible scope or unusable/mismatched invitation',
})
@ApiResponse({
  status: 409,
  type: ApiErrorResponse,
  description:
    'Inactive workspace, existing member or outstanding invitation conflict',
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
@UseGuards(CustomerRateLimit, CustomerGuard)
@Controller('workspaces')
export class WorkspaceInvitationsController {
  constructor(private readonly invitations: WorkspaceInvitationsService) {}
  @Post(':workspaceId/invitations')
  @ApiResponse({
    status: 201,
    type: InvitationResponse,
    description:
      'OWNER/ADMIN issues email-bound MEMBER invitation; bearer sent through customer email adapter, never response',
  })
  createInvitation(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) id: string,
    @Body() input: WorkspaceInvitationInput,
  ) {
    return this.invitations.create(
      req.customer,
      id,
      input.email,
      new Date(input.expiresAt),
    );
  }
  @Get(':workspaceId/invitations')
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: InvitationPageResponse,
    description:
      'OWNER/ADMIN-only paginated invitation metadata, including historical state; no hashes',
  })
  listInvitations(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) id: string,
    @Query() page: PageInput,
  ) {
    return this.invitations.list(req.customer, id, page);
  }
  @Delete(':workspaceId/invitations/:invitationId')
  @HttpCode(204)
  @ApiResponse({
    status: 204,
    description:
      'OWNER/ADMIN revokes unconsumed invitation; repeated revocation idempotent',
  })
  revokeInvitation(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) id: string,
    @Param('invitationId', new ParseUUIDPipe()) invitationId: string,
    @Body() input: EmptyInput,
  ) {
    void input;
    return this.invitations.revoke(req.customer, id, invitationId);
  }
  @Post('invitations/inspect')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: InvitationPreviewResponse,
    description:
      'Verified matching-email token holder sees only destination name/kind/expiry; no member list or workspace contents',
  })
  inspectInvitation(
    @Req() req: CustomerRequest,
    @Body() input: InvitationTokenInput,
  ) {
    return this.invitations.inspect(req.customer, input.token);
  }
  @Post('invitations/accept')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: WorkspaceResponse,
    description:
      'Atomic single-use acceptance; creates/reactivates one MEMBER row, never restores old elevated role',
  })
  acceptInvitation(
    @Req() req: CustomerRequest,
    @Body() input: InvitationAcceptInput,
  ) {
    return this.invitations.accept(
      req.customer,
      input.token,
      input.historyPolicyVersion,
    );
  }
}
