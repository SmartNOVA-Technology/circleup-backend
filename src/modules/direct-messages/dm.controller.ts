import {
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Delete,
  Req,
  Body,
  Query,
  Param,
  ParseUUIDPipe,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import {
  CustomerGuard,
  type CustomerRequest,
} from '../customer-auth/customer.guard.js';
import { ApiErrorResponse, EmptyInput } from '../customer-auth/dto.js';
import {
  ChatSendInput,
  ChatEditInput,
  ChatVersionInput,
  ChatPageInput,
  ChatReactionInput,
  ChatReadInput,
  ChatReportInput,
  ChatMessageResponse,
  ChatPageResponse,
  ChatReadResponse,
  ChatReactionResponse,
  ChatReportResponse,
} from '../chat/dto.js';
import {
  DmRequestInput,
  DmBlockInput,
  DmConversationPageInput,
  DmRequestResponse,
  DmRequestPageResponse,
  DmConversationResponse,
  DmConversationPageResponse,
  DmBlockPageResponse,
} from './dto.js';
import { DmService } from './dm.service.js';
@ApiTags('Private direct messages')
@ApiBearerAuth('customerBearer')
@ApiResponse({ status: 400, type: ApiErrorResponse })
@ApiResponse({ status: 401, type: ApiErrorResponse })
@ApiResponse({ status: 403, type: ApiErrorResponse })
@ApiResponse({ status: 404, type: ApiErrorResponse })
@ApiResponse({ status: 409, type: ApiErrorResponse })
@ApiResponse({ status: 429, type: ApiErrorResponse })
@ApiResponse({ status: 500, type: ApiErrorResponse })
@ApiResponse({ status: 503, type: ApiErrorResponse })
@UseGuards(CustomerGuard)
@Controller('dm')
export class DmController {
  constructor(private readonly service: DmService) {}
  @Post('requests')
  @HttpCode(201)
  @ApiResponse({ status: 201, type: DmRequestResponse })
  request(@Req() req: CustomerRequest, @Body() input: DmRequestInput) {
    return this.service.request(
      req.customer,
      input.workspaceId,
      input.recipientId,
    );
  }
  @Get('requests')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: DmRequestPageResponse })
  requests(@Req() req: CustomerRequest, @Query() input: ChatPageInput) {
    return this.service.requests(req.customer, input);
  }
  @Get('requests/:requestId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: DmRequestResponse })
  requestGet(
    @Req() req: CustomerRequest,
    @Param('requestId', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.requestGet(req.customer, id);
  }
  @Post('requests/:requestId/accept')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: DmRequestResponse })
  accept(
    @Req() req: CustomerRequest,
    @Param('requestId', new ParseUUIDPipe()) id: string,
    @Body() input: EmptyInput,
  ) {
    void input;
    return this.service.decide(req.customer, id, 'ACCEPTED');
  }
  @Post('requests/:requestId/decline')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: DmRequestResponse })
  decline(
    @Req() req: CustomerRequest,
    @Param('requestId', new ParseUUIDPipe()) id: string,
    @Body() input: EmptyInput,
  ) {
    void input;
    return this.service.decide(req.customer, id, 'DECLINED');
  }
  @Post('requests/:requestId/cancel')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: DmRequestResponse })
  cancel(
    @Req() req: CustomerRequest,
    @Param('requestId', new ParseUUIDPipe()) id: string,
    @Body() input: EmptyInput,
  ) {
    void input;
    return this.service.decide(req.customer, id, 'CANCELLED');
  }
  @Get('conversations')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: DmConversationPageResponse })
  conversations(
    @Req() req: CustomerRequest,
    @Query() input: DmConversationPageInput,
  ) {
    return this.service.conversations(req.customer, input);
  }
  @Get('conversations/:conversationId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: DmConversationResponse })
  get(
    @Req() req: CustomerRequest,
    @Param('conversationId', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.get(req.customer, id);
  }
  @Post('conversations/:conversationId/hide')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: DmConversationResponse })
  hide(
    @Req() req: CustomerRequest,
    @Param('conversationId', new ParseUUIDPipe()) id: string,
    @Body() input: EmptyInput,
  ) {
    void input;
    return this.service.hide(req.customer, id, true);
  }
  @Post('conversations/:conversationId/unhide')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: DmConversationResponse })
  unhide(
    @Req() req: CustomerRequest,
    @Param('conversationId', new ParseUUIDPipe()) id: string,
    @Body() input: EmptyInput,
  ) {
    void input;
    return this.service.hide(req.customer, id, false);
  }
  @Get('conversations/:conversationId/messages')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatPageResponse })
  list(
    @Req() req: CustomerRequest,
    @Param('conversationId', new ParseUUIDPipe()) id: string,
    @Query() input: ChatPageInput,
  ) {
    return this.service.list(req.customer, id, input);
  }
  @Post('conversations/:conversationId/messages')
  @HttpCode(201)
  @ApiResponse({ status: 201, type: ChatMessageResponse })
  send(
    @Req() req: CustomerRequest,
    @Param('conversationId', new ParseUUIDPipe()) id: string,
    @Body() input: ChatSendInput,
  ) {
    return this.service.send(req.customer, id, input);
  }
  @Get('conversations/:conversationId/messages/:messageId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatMessageResponse })
  message(
    @Req() req: CustomerRequest,
    @Param('conversationId', new ParseUUIDPipe()) id: string,
    @Param('messageId', new ParseUUIDPipe()) m: string,
  ) {
    return this.service.message(req.customer, id, m);
  }
  @Patch('conversations/:conversationId/messages/:messageId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatMessageResponse })
  edit(
    @Req() req: CustomerRequest,
    @Param('conversationId', new ParseUUIDPipe()) id: string,
    @Param('messageId', new ParseUUIDPipe()) m: string,
    @Body() input: ChatEditInput,
  ) {
    return this.service.edit(req.customer, id, m, input);
  }
  @Delete('conversations/:conversationId/messages/:messageId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatMessageResponse })
  remove(
    @Req() req: CustomerRequest,
    @Param('conversationId', new ParseUUIDPipe()) id: string,
    @Param('messageId', new ParseUUIDPipe()) m: string,
    @Body() input: ChatVersionInput,
  ) {
    return this.service.remove(req.customer, id, m, input.version);
  }
  @Get('conversations/:conversationId/messages/:messageId/reactions')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: [ChatReactionResponse] })
  reactions(
    @Req() req: CustomerRequest,
    @Param('conversationId', new ParseUUIDPipe()) id: string,
    @Param('messageId', new ParseUUIDPipe()) m: string,
  ) {
    return this.service.reactions(req.customer, id, m);
  }
  @Put('conversations/:conversationId/messages/:messageId/reactions')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: [ChatReactionResponse] })
  react(
    @Req() req: CustomerRequest,
    @Param('conversationId', new ParseUUIDPipe()) id: string,
    @Param('messageId', new ParseUUIDPipe()) m: string,
    @Body() input: ChatReactionInput,
  ) {
    return this.service.reactions(req.customer, id, m, input.emoji);
  }
  @Delete('conversations/:conversationId/messages/:messageId/reactions')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: [ChatReactionResponse] })
  unreact(
    @Req() req: CustomerRequest,
    @Param('conversationId', new ParseUUIDPipe()) id: string,
    @Param('messageId', new ParseUUIDPipe()) m: string,
    @Body() input: ChatReactionInput,
  ) {
    return this.service.reactions(req.customer, id, m, input.emoji, true);
  }
  @Get('conversations/:conversationId/read')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatReadResponse })
  unread(
    @Req() req: CustomerRequest,
    @Param('conversationId', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.read(req.customer, id);
  }
  @Post('conversations/:conversationId/read')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatReadResponse })
  read(
    @Req() req: CustomerRequest,
    @Param('conversationId', new ParseUUIDPipe()) id: string,
    @Body() input: ChatReadInput,
  ) {
    return this.service.read(req.customer, id, input.messageId);
  }
  @Post('conversations/:conversationId/messages/:messageId/reports')
  @HttpCode(201)
  @ApiResponse({ status: 201, type: ChatReportResponse })
  report(
    @Req() req: CustomerRequest,
    @Param('conversationId', new ParseUUIDPipe()) id: string,
    @Param('messageId', new ParseUUIDPipe()) m: string,
    @Body() input: ChatReportInput,
  ) {
    return this.service.report(req.customer, id, m, input.reason);
  }
  @Get('blocks')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: DmBlockPageResponse })
  blocks(@Req() req: CustomerRequest, @Query() input: ChatPageInput) {
    return this.service.blocks(req.customer, input);
  }
  @Post('blocks')
  @HttpCode(204)
  @ApiResponse({ status: 204 })
  block(@Req() req: CustomerRequest, @Body() input: DmBlockInput) {
    return this.service.block(
      req.customer,
      input.userId,
      false,
      input.workspaceId,
    );
  }
  @Delete('blocks/:userId')
  @HttpCode(204)
  @ApiResponse({ status: 204 })
  unblock(
    @Req() req: CustomerRequest,
    @Param('userId', new ParseUUIDPipe()) id: string,
    @Body() input: EmptyInput,
  ) {
    void input;
    return this.service.block(req.customer, id, true);
  }
}
