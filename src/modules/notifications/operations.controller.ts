import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  ParseUUIDPipe,
  Req,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ManagementGuard,
  ManagementPermissionGuard,
  ManagementPermissions,
  type ManagementRequest,
} from '../management-auth/guards.js';
import { ManagementRateLimit } from '../management-auth/rate-limit.js';
import { ApiErrorResponse } from '../customer-auth/dto.js';
import { DeliveryOperations } from './operations.service.js';
import {
  OperationInput,
  HealthResponse,
  JobResponse,
  CountResponse,
} from './dto.js';
@ApiTags('Management delivery operations')
@ApiBearerAuth('staffBearer')
@ApiResponse({ status: 400, type: ApiErrorResponse })
@ApiResponse({ status: 401, type: ApiErrorResponse })
@ApiResponse({ status: 403, type: ApiErrorResponse })
@ApiResponse({ status: 404, type: ApiErrorResponse })
@ApiResponse({ status: 409, type: ApiErrorResponse })
@ApiResponse({ status: 429, type: ApiErrorResponse })
@ApiResponse({ status: 500, type: ApiErrorResponse })
@UseGuards(ManagementRateLimit, ManagementGuard, ManagementPermissionGuard)
@Controller('management/delivery')
export class DeliveryOperationsController {
  constructor(private readonly service: DeliveryOperations) {}
  @Get('health')
  @ManagementPermissions('outbox:diagnostics')
  @ApiResponse({ status: 200, type: HealthResponse })
  health(@Req() req: ManagementRequest) {
    return this.service.health(req.management);
  }
  @Post('outbox/:id/replay')
  @HttpCode(200)
  @ManagementPermissions('outbox:replay')
  @ApiResponse({ status: 200, type: JobResponse })
  replay(
    @Req() req: ManagementRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: OperationInput,
  ) {
    return this.service.replay(req.management, id, input.purposeCode);
  }
  @Post('notifications/:id/retire')
  @HttpCode(200)
  @ManagementPermissions('notifications:retire')
  @ApiResponse({ status: 200, type: CountResponse })
  retire(
    @Req() req: ManagementRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: OperationInput,
  ) {
    return this.service.retire(req.management, id, input.purposeCode);
  }
}
