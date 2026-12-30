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
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  CustomerGuard,
  type CustomerRequest,
} from '../customer-auth/customer.guard.js';
import { ApiErrorResponse } from '../customer-auth/dto.js';
import { DiscussionsService } from './discussions.service.js';
import {
  CommentCreateInput,
  CommentEditInput,
  CommentPageInput,
  CommentReportInput,
  CommentVersionInput,
  CommentResponse,
  CommentPageResponse,
  CommentReportResponse,
} from './dto.js';
@ApiTags('Task discussions')
@ApiBearerAuth('customerBearer')
@UseGuards(CustomerGuard)
@ApiResponse({ status: 400, type: ApiErrorResponse })
@ApiResponse({ status: 401, type: ApiErrorResponse })
@ApiResponse({ status: 403, type: ApiErrorResponse })
@ApiResponse({ status: 404, type: ApiErrorResponse })
@ApiResponse({ status: 409, type: ApiErrorResponse })
@ApiResponse({ status: 429, type: ApiErrorResponse })
@ApiResponse({ status: 503, type: ApiErrorResponse })
@Controller('workspaces/:workspaceId/plans/:planId/tasks/:taskId/comments')
export class DiscussionsController {
  constructor(private readonly service: DiscussionsService) {}
  @Get() @ApiResponse({ status: 200, type: CommentPageResponse }) list(
    @Req() r: CustomerRequest,
    @Param('workspaceId', ParseUUIDPipe) w: string,
    @Param('planId', ParseUUIDPipe) p: string,
    @Param('taskId', ParseUUIDPipe) t: string,
    @Query() q: CommentPageInput,
  ) {
    return this.service.list(r.customer!, w, p, t, q);
  }
  @Post() @ApiResponse({ status: 201, type: CommentResponse }) create(
    @Req() r: CustomerRequest,
    @Param('workspaceId', ParseUUIDPipe) w: string,
    @Param('planId', ParseUUIDPipe) p: string,
    @Param('taskId', ParseUUIDPipe) t: string,
    @Body() b: CommentCreateInput,
  ) {
    return this.service.create(r.customer!, w, p, t, b);
  }
  @Get(':commentId') @ApiResponse({ status: 200, type: CommentResponse }) get(
    @Req() r: CustomerRequest,
    @Param('workspaceId', ParseUUIDPipe) w: string,
    @Param('planId', ParseUUIDPipe) p: string,
    @Param('taskId', ParseUUIDPipe) t: string,
    @Param('commentId', ParseUUIDPipe) i: string,
  ) {
    return this.service.get(r.customer!, w, p, t, i);
  }
  @Patch(':commentId')
  @ApiResponse({ status: 200, type: CommentResponse })
  edit(
    @Req() r: CustomerRequest,
    @Param('workspaceId', ParseUUIDPipe) w: string,
    @Param('planId', ParseUUIDPipe) p: string,
    @Param('taskId', ParseUUIDPipe) t: string,
    @Param('commentId', ParseUUIDPipe) i: string,
    @Body() b: CommentEditInput,
  ) {
    return this.service.edit(r.customer!, w, p, t, i, b);
  }
  @Delete(':commentId')
  @ApiResponse({ status: 200, type: CommentResponse })
  remove(
    @Req() r: CustomerRequest,
    @Param('workspaceId', ParseUUIDPipe) w: string,
    @Param('planId', ParseUUIDPipe) p: string,
    @Param('taskId', ParseUUIDPipe) t: string,
    @Param('commentId', ParseUUIDPipe) i: string,
    @Body() b: CommentVersionInput,
  ) {
    return this.service.remove(r.customer!, w, p, t, i, b.version);
  }
  @Post(':commentId/reports')
  @ApiResponse({ status: 201, type: CommentReportResponse })
  report(
    @Req() r: CustomerRequest,
    @Param('workspaceId', ParseUUIDPipe) w: string,
    @Param('planId', ParseUUIDPipe) p: string,
    @Param('taskId', ParseUUIDPipe) t: string,
    @Param('commentId', ParseUUIDPipe) i: string,
    @Body() b: CommentReportInput,
  ) {
    return this.service.report(r.customer!, w, p, t, i, b);
  }
}
