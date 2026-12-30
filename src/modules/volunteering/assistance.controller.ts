import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  CustomerGuard,
  type CustomerRequest,
} from '../customer-auth/customer.guard.js';
import { CustomerRateLimit } from '../customer-auth/rate-limit.js';
import { ApiErrorResponse } from '../customer-auth/dto.js';
import { VersionInput, TaskResponse } from '../plans/dto.js';
import { PageInput } from '../workspaces/dto.js';
import {
  AssistanceResponse,
  AssistancePageResponse,
  RequestHelpInput,
  ReviewInput,
} from './dto.js';
import { AssistanceService } from './assistance.service.js';
@ApiTags('Task volunteering and assistance')
@ApiBearerAuth('customerBearer')
@ApiResponse({ status: 400, type: ApiErrorResponse })
@ApiResponse({ status: 401, type: ApiErrorResponse })
@ApiResponse({ status: 403, type: ApiErrorResponse })
@ApiResponse({ status: 404, type: ApiErrorResponse })
@ApiResponse({ status: 409, type: ApiErrorResponse })
@ApiResponse({ status: 429, type: ApiErrorResponse })
@ApiResponse({ status: 500, type: ApiErrorResponse })
@UseGuards(CustomerRateLimit, CustomerGuard)
@Controller('workspaces/:workspaceId/plans/:planId/tasks/:taskId')
export class AssistanceController {
  constructor(private readonly service: AssistanceService) {}
  @Post('claim')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: TaskResponse })
  claim(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
    @Body() input: VersionInput,
  ) {
    return this.service.claim(req.customer, w, p, t, input.version);
  }
  @Post('assistance')
  @HttpCode(201)
  @ApiResponse({ status: 201, type: AssistanceResponse })
  request(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
    @Body() input: RequestHelpInput,
  ) {
    return this.service.request(req.customer, w, p, t, input);
  }
  @Get('assistance')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: AssistancePageResponse })
  list(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
    @Query() input: PageInput,
  ) {
    return this.service.read(req.customer, w, p, t, input);
  }
  @Get('assistance/:requestId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: AssistanceResponse })
  inspect(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
    @Param('requestId', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.read(req.customer, w, p, t, { limit: 20 }, id);
  }
  @Post('assistance/:requestId/accept')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: AssistanceResponse })
  accept(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
    @Param('requestId', new ParseUUIDPipe()) id: string,
    @Body() input: VersionInput,
  ) {
    return this.service.decision(
      req.customer,
      w,
      p,
      t,
      id,
      input.version,
      'accept',
    );
  }
  @Post('assistance/:requestId/decline')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: AssistanceResponse })
  decline(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
    @Param('requestId', new ParseUUIDPipe()) id: string,
    @Body() input: VersionInput,
  ) {
    return this.service.decision(
      req.customer,
      w,
      p,
      t,
      id,
      input.version,
      'decline',
    );
  }
  @Post('assistance/:requestId/approve')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: AssistanceResponse })
  approve(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
    @Param('requestId', new ParseUUIDPipe()) id: string,
    @Body() input: VersionInput,
  ) {
    return this.service.decision(
      req.customer,
      w,
      p,
      t,
      id,
      input.version,
      'approve',
    );
  }
  @Post('assistance/:requestId/reject')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: AssistanceResponse })
  reject(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
    @Param('requestId', new ParseUUIDPipe()) id: string,
    @Body() input: ReviewInput,
  ) {
    return this.service.decision(
      req.customer,
      w,
      p,
      t,
      id,
      input.version,
      'reject',
      input.reason,
    );
  }
  @Post('assistance/:requestId/cancel')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: AssistanceResponse })
  cancel(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
    @Param('requestId', new ParseUUIDPipe()) id: string,
    @Body() input: VersionInput,
  ) {
    return this.service.decision(
      req.customer,
      w,
      p,
      t,
      id,
      input.version,
      'cancel',
    );
  }
}
