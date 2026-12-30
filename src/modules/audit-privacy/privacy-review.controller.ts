import {
  Controller,
  Get,
  Post,
  Query,
  Body,
  Req,
  Res,
  Param,
  ParseUUIDPipe,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiBearerAuth,
  ApiTags,
  ApiResponse,
  ApiOperation,
} from '@nestjs/swagger';
import {
  CustomerGuard,
  type CustomerRequest,
} from '../customer-auth/customer.guard.js';
import { CustomerRateLimit } from '../customer-auth/rate-limit.js';
import { ApiErrorResponse } from '../customer-auth/dto.js';
import {
  CreatePrivacyReviewInput,
  PrivacyReviewPageInput,
  NoPrivacyQuery,
  PrivacyReviewResponse,
  PrivacyReviewPage,
  PrivacyDependencySummary,
} from './dto.js';
import { PrivacyReviewService } from './privacy-review.service.js';
@ApiTags('Customer privacy review intake')
@ApiBearerAuth('customerBearer')
@ApiResponse({ status: 400, type: ApiErrorResponse })
@ApiResponse({ status: 401, type: ApiErrorResponse })
@ApiResponse({ status: 404, type: ApiErrorResponse })
@ApiResponse({ status: 409, type: ApiErrorResponse })
@ApiResponse({ status: 429, type: ApiErrorResponse })
@ApiResponse({ status: 500, type: ApiErrorResponse })
@ApiResponse({ status: 503, type: ApiErrorResponse })
@UseGuards(CustomerRateLimit, CustomerGuard)
@Controller('me/privacy')
export class PrivacyReviewController {
  constructor(private readonly service: PrivacyReviewService) {}
  @Post('requests')
  @HttpCode(201)
  @ApiOperation({
    operationId: 'createPrivacyReviewRequest',
    summary: 'Record self-only review intent; no account action.',
  })
  @ApiResponse({ status: 201, type: PrivacyReviewResponse })
  @ApiResponse({ status: 200, type: PrivacyReviewResponse })
  async createPrivacyReviewRequest(
    @Req() req: CustomerRequest,
    @Body() input: CreatePrivacyReviewInput,
    @Query() query: NoPrivacyQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    void query;
    const result = await this.service.create(req.customer, input);
    res.status(result.created ? 201 : 200);
    return result.receipt;
  }
  @Get('requests')
  @HttpCode(200)
  @ApiOperation({ operationId: 'listPrivacyReviewRequests' })
  @ApiResponse({ status: 200, type: PrivacyReviewPage })
  listPrivacyReviewRequests(
    @Req() req: CustomerRequest,
    @Query() input: PrivacyReviewPageInput,
  ) {
    return this.service.list(req.customer, input);
  }
  @Get('requests/:requestId')
  @HttpCode(200)
  @ApiOperation({ operationId: 'getPrivacyReviewRequest' })
  @ApiResponse({ status: 200, type: PrivacyReviewResponse })
  getPrivacyReviewRequest(
    @Req() req: CustomerRequest,
    @Param('requestId', new ParseUUIDPipe()) id: string,
    @Query() query: NoPrivacyQuery,
  ) {
    void query;
    return this.service.get(req.customer, id);
  }
  @Get('dependencies')
  @HttpCode(200)
  @ApiOperation({ operationId: 'getPrivacyReviewDependencies' })
  @ApiResponse({ status: 200, type: PrivacyDependencySummary })
  getPrivacyReviewDependencies(
    @Req() req: CustomerRequest,
    @Query() query: NoPrivacyQuery,
  ) {
    void query;
    return this.service.dependencies(req.customer);
  }
}
