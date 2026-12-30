import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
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
import { ApiErrorResponse, EmptyInput } from '../customer-auth/dto.js';
import { PageInput } from '../workspaces/dto.js';
import { NotificationsService } from './notifications.service.js';
import {
  NotificationPageResponse,
  NotificationResponse,
  PreferencesInput,
  PreferencesResponse,
  CountResponse,
  ReadStateInput,
} from './dto.js';
@ApiTags('Customer notifications')
@ApiBearerAuth('customerBearer')
@ApiResponse({ status: 400, type: ApiErrorResponse })
@ApiResponse({ status: 401, type: ApiErrorResponse })
@ApiResponse({ status: 403, type: ApiErrorResponse })
@ApiResponse({ status: 404, type: ApiErrorResponse })
@ApiResponse({ status: 409, type: ApiErrorResponse })
@ApiResponse({ status: 429, type: ApiErrorResponse })
@ApiResponse({ status: 500, type: ApiErrorResponse })
@UseGuards(CustomerRateLimit, CustomerGuard)
@Controller()
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}
  @Get('notifications')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: NotificationPageResponse })
  list(@Req() req: CustomerRequest, @Query() input: PageInput) {
    return this.service.list(req.customer, input);
  }
  @Get('notifications/unread-count')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: CountResponse })
  count(@Req() req: CustomerRequest) {
    return this.service.count(req.customer);
  }
  @Post('notifications/read-all')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: CountResponse })
  all(@Req() req: CustomerRequest, @Body() input: EmptyInput) {
    void input;
    return this.service.readAll(req.customer);
  }
  @Patch('notifications/:notificationId/read-state')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: NotificationResponse })
  state(
    @Req() req: CustomerRequest,
    @Param('notificationId', new ParseUUIDPipe()) id: string,
    @Body() input: ReadStateInput,
  ) {
    return this.service.read(req.customer, id, input.read);
  }
  @Get('notification-preferences')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: PreferencesResponse })
  preferences(@Req() req: CustomerRequest) {
    return this.service.preferences(req.customer);
  }
  @Patch('notification-preferences')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: PreferencesResponse })
  updatePreferences(
    @Req() req: CustomerRequest,
    @Body() input: PreferencesInput,
  ) {
    return this.service.preferences(req.customer, input);
  }
}
