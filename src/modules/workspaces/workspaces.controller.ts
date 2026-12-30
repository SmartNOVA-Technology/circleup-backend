import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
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
import { WorkspacesService } from './workspaces.service.js';
import { MembershipService } from './membership.service.js';
import { OwnershipService } from './ownership.service.js';
import {
  CreateWorkspaceInput,
  UpdateWorkspaceInput,
  PageInput,
  RoleInput,
  TransferInput,
  WorkspaceResponse,
  WorkspacePageResponse,
  MemberResponse,
  MemberPageResponse,
  TransferResponse,
} from './dto.js';
@ApiTags('Customer workspaces')
@ApiBearerAuth('customerBearer')
@ApiResponse({
  status: 400,
  type: ApiErrorResponse,
  description: 'Invalid payload/query/identifier',
})
@ApiResponse({
  status: 401,
  type: ApiErrorResponse,
  description: 'Verified ACTIVE customer session required',
})
@ApiResponse({
  status: 403,
  type: ApiErrorResponse,
  description: 'Workspace role or PERSONAL boundary forbids action',
})
@ApiResponse({
  status: 404,
  type: ApiErrorResponse,
  description: 'Workspace/member/transfer not accessible in this scope',
})
@ApiResponse({
  status: 409,
  type: ApiErrorResponse,
  description: 'Lifecycle, ownership, membership or transfer conflict',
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
export class WorkspacesController {
  constructor(
    private readonly workspaces: WorkspacesService,
    private readonly membership: MembershipService,
    private readonly ownership: OwnershipService,
  ) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: WorkspacePageResponse,
    description:
      'Own active memberships; includes archived, never deleted workspaces; keyset pagination',
  })
  listWorkspaces(@Req() req: CustomerRequest, @Query() page: PageInput) {
    return this.workspaces.list(req.customer, page);
  }
  @Post()
  @ApiResponse({
    status: 201,
    type: WorkspaceResponse,
    description:
      'Atomic GROUP/BUSINESS creation with exactly one OWNER; PERSONAL provisioned only by activation',
  })
  createWorkspace(
    @Req() req: CustomerRequest,
    @Body() input: CreateWorkspaceInput,
  ) {
    return this.workspaces.create(req.customer, input);
  }
  @Get(':workspaceId')
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: WorkspaceResponse,
    description:
      'Metadata for current active member; archived is readable, deleted is hidden',
  })
  getWorkspace(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) id: string,
  ) {
    return this.workspaces.get(req.customer, id);
  }
  @Patch(':workspaceId')
  @ApiResponse({
    status: 200,
    type: WorkspaceResponse,
    description:
      'OWNER/ADMIN permitted name/description updates on ACTIVE workspace',
  })
  updateWorkspace(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) id: string,
    @Body() input: UpdateWorkspaceInput,
  ) {
    return this.workspaces.update(req.customer, id, input);
  }
  @Post(':workspaceId/archive')
  @HttpCode(200)
  @ApiResponse({
    status: 200,
    type: WorkspaceResponse,
    description:
      'OWNER-only shared workspace archive; descendants retained, pending transfers cancelled',
  })
  archiveWorkspace(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) id: string,
    @Body() input: EmptyInput,
  ) {
    void input;
    return this.workspaces.lifecycle(req.customer, id, 'archive');
  }
  @Post(':workspaceId/restore')
  @HttpCode(200)
  @ApiResponse({
    status: 200,
    type: WorkspaceResponse,
    description:
      'OWNER-only explicit restoration of archived/deleted shared workspace to ACTIVE; ordinary deleted reads remain hidden',
  })
  restoreWorkspace(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) id: string,
    @Body() input: EmptyInput,
  ) {
    void input;
    return this.workspaces.lifecycle(req.customer, id, 'restore');
  }
  @Delete(':workspaceId')
  @HttpCode(204)
  @ApiResponse({
    status: 204,
    description:
      'OWNER-only soft deletion of shared workspace; never physical erasure',
  })
  async deleteWorkspace(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) id: string,
    @Body() input: EmptyInput,
  ) {
    void input;
    await this.workspaces.lifecycle(req.customer, id, 'delete');
  }
  @Get(':workspaceId/members')
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    type: MemberPageResponse,
    description:
      'Current active member display identities and workspace roles only; no email/security fields',
  })
  members(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) id: string,
    @Query() page: PageInput,
  ) {
    return this.membership.list(req.customer, id, page);
  }
  @Patch(':workspaceId/members/:memberId')
  @ApiResponse({
    status: 200,
    type: MemberResponse,
    description:
      'OWNER may change non-owner ADMIN/MEMBER roles; no direct OWNER assignment',
  })
  updateMemberRole(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) id: string,
    @Param('memberId', new ParseUUIDPipe()) memberId: string,
    @Body() input: RoleInput,
  ) {
    return this.membership.role(req.customer, id, memberId, input.role);
  }
  @Delete(':workspaceId/members/:memberId')
  @HttpCode(204)
  @ApiResponse({
    status: 204,
    description:
      'OWNER removes non-owner; ADMIN removes MEMBER only; transactional active assignment cleanup and historical retention',
  })
  removeMember(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) id: string,
    @Param('memberId', new ParseUUIDPipe()) memberId: string,
    @Body() input: EmptyInput,
  ) {
    void input;
    return this.membership.remove(req.customer, id, memberId);
  }
  @Post(':workspaceId/leave')
  @HttpCode(204)
  @ApiResponse({
    status: 204,
    description:
      'Non-owner voluntary departure from ACTIVE shared workspace; OWNER must transfer first',
  })
  leaveWorkspace(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) id: string,
    @Body() input: EmptyInput,
  ) {
    void input;
    return this.membership.remove(req.customer, id);
  }
  @Post(':workspaceId/ownership-transfers')
  @ApiResponse({
    status: 201,
    type: TransferResponse,
    description:
      'OWNER-only initiation to eligible member; explicit recipient consent required; one pending transfer',
  })
  initiateOwnershipTransfer(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) id: string,
    @Body() input: TransferInput,
  ) {
    return this.ownership.initiate(
      req.customer,
      id,
      input.toUserId,
      new Date(input.expiresAt),
    );
  }
  @Post(':workspaceId/ownership-transfers/:transferId/accept')
  @HttpCode(200)
  @ApiResponse({
    status: 200,
    type: TransferResponse,
    description:
      'Recipient-only atomic transition; former OWNER becomes ADMIN; expires safely',
  })
  acceptOwnershipTransfer(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) id: string,
    @Param('transferId', new ParseUUIDPipe()) transferId: string,
    @Body() input: EmptyInput,
  ) {
    void input;
    return this.ownership.accept(req.customer, id, transferId);
  }
  @Post(':workspaceId/ownership-transfers/:transferId/decline')
  @HttpCode(200)
  @ApiResponse({
    status: 503,
    type: ApiErrorResponse,
    description:
      'Reviewed decline schema and enabled integrity guards are required',
  })
  @ApiResponse({
    status: 200,
    type: TransferResponse,
    description:
      'Eligible designated recipient declines an unexpired pending transfer in an ACTIVE shared workspace; terminal, no ownership change. Exact authorized repeats return the same result without duplicate events.',
  })
  declineOwnershipTransfer(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) id: string,
    @Param('transferId', new ParseUUIDPipe()) transferId: string,
    @Body() input: EmptyInput,
  ) {
    void input;
    return this.ownership.decline(req.customer, id, transferId);
  }
  @Delete(':workspaceId/ownership-transfers/:transferId')
  @HttpCode(204)
  @ApiResponse({
    status: 204,
    description:
      'Current OWNER cancels pending transfer; expired state resolved transactionally',
  })
  cancelOwnershipTransfer(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) id: string,
    @Param('transferId', new ParseUUIDPipe()) transferId: string,
    @Body() input: EmptyInput,
  ) {
    void input;
    return this.ownership.cancel(req.customer, id, transferId);
  }
}
