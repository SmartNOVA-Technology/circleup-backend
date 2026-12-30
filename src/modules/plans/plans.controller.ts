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
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  CustomerGuard,
  type CustomerRequest,
} from '../customer-auth/customer.guard.js';
import { CustomerRateLimit } from '../customer-auth/rate-limit.js';
import { ApiErrorResponse } from '../customer-auth/dto.js';
import { PageInput } from '../workspaces/dto.js';
import { PlansService } from './plans.service.js';
import {
  CreatePlanInput,
  UpdatePlanInput,
  VersionInput,
  PlanResponse,
  PlanPageResponse,
  ProgressResponse,
} from '../plans/dto.js';
@ApiTags('Customer plans')
@ApiBearerAuth('customerBearer')
@ApiResponse({
  status: 400,
  type: ApiErrorResponse,
  description: 'Invalid input',
})
@ApiResponse({
  status: 401,
  type: ApiErrorResponse,
  description: 'Verified active customer required',
})
@ApiResponse({
  status: 403,
  type: ApiErrorResponse,
  description: 'Action not permitted',
})
@ApiResponse({
  status: 404,
  type: ApiErrorResponse,
  description: 'Resource not accessible in this workspace and plan',
})
@ApiResponse({
  status: 409,
  type: ApiErrorResponse,
  description: 'Stale version or lifecycle conflict',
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
@Controller('workspaces/:workspaceId/plans')
export class PlansController {
  constructor(private readonly service: PlansService) {}
  @Post('')
  @HttpCode(201)
  @ApiResponse({ status: 201, type: PlanResponse })
  create(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Body() input: CreatePlanInput,
  ) {
    return this.service.create(req.customer, w, input);
  }
  @Get('')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: PlanPageResponse })
  list(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Query() input: PageInput,
  ) {
    return this.service.list(req.customer, w, input);
  }
  @Get(':planId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: PlanResponse })
  get(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
  ) {
    return this.service.get(req.customer, w, p);
  }
  @Patch(':planId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: PlanResponse })
  update(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Body() input: UpdatePlanInput,
  ) {
    return this.service.update(req.customer, w, p, input);
  }
  @Post(':planId/archive')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: PlanResponse })
  archive(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Body() input: VersionInput,
  ) {
    return this.service.lifecycle(req.customer, w, p, input.version, 'archive');
  }
  @Post(':planId/restore')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: PlanResponse })
  restore(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Body() input: VersionInput,
  ) {
    return this.service.lifecycle(req.customer, w, p, input.version, 'restore');
  }
  @Delete(':planId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: PlanResponse })
  remove(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Body() input: VersionInput,
  ) {
    return this.service.lifecycle(req.customer, w, p, input.version, 'delete');
  }
  @Get(':planId/progress')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ProgressResponse })
  progress(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
  ) {
    return this.service.get(req.customer, w, p, true);
  }
}
