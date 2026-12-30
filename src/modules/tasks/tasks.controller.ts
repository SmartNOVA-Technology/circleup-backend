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
import { TasksService } from './tasks.service.js';
import {
  UpdatePlanInput,
  CreateTaskInput,
  VersionInput,
  AssignmentInput,
  StatusInput,
  CollaboratorsInput,
  TaskResponse,
  TaskPageResponse,
} from '../plans/dto.js';
@ApiTags('Customer tasks')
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
@Controller('workspaces/:workspaceId/plans/:planId/tasks')
export class TasksController {
  constructor(private readonly service: TasksService) {}
  @Post('')
  @HttpCode(201)
  @ApiResponse({ status: 201, type: TaskResponse })
  create(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Body() input: CreateTaskInput,
  ) {
    return this.service.create(req.customer, w, p, input);
  }
  @Get('')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: TaskPageResponse })
  list(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Query() input: PageInput,
  ) {
    return this.service.list(req.customer, w, p, input);
  }
  @Get(':taskId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: TaskResponse })
  get(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
  ) {
    return this.service.get(req.customer, w, p, t);
  }
  @Patch(':taskId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: TaskResponse })
  update(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
    @Body() input: UpdatePlanInput,
  ) {
    return this.service.update(req.customer, w, p, t, input);
  }
  @Patch(':taskId/assignment')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: TaskResponse })
  assignment(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
    @Body() input: AssignmentInput,
  ) {
    return this.service.assignment(req.customer, w, p, t, input);
  }
  @Patch(':taskId/status')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: TaskResponse })
  status(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
    @Body() input: StatusInput,
  ) {
    return this.service.status(req.customer, w, p, t, input);
  }
  @Patch(':taskId/collaborators')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: TaskResponse })
  collaborators(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
    @Body() input: CollaboratorsInput,
  ) {
    return this.service.collaborators(req.customer, w, p, t, input);
  }
  @Delete(':taskId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: TaskResponse })
  remove(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
    @Body() input: VersionInput,
  ) {
    return this.service.lifecycle(req.customer, w, p, t, input.version, false);
  }
  @Post(':taskId/restore')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: TaskResponse })
  restore(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
    @Body() input: VersionInput,
  ) {
    return this.service.lifecycle(req.customer, w, p, t, input.version, true);
  }
}
