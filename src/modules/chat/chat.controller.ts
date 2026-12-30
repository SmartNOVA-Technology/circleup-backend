import {
  Body,
  Controller,
  Get,
  Post,
  Put,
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
import { ApiErrorResponse } from '../customer-auth/dto.js';
import { ChatService } from './chat.service.js';
import {
  ChatSendInput,
  ChatEditInput,
  ChatPageInput,
  ChatPolicyInput,
  ChatVersionInput,
  ChatReactionInput,
  ChatReadInput,
  ChatReportInput,
  ChatModerateInput,
  ChatMessageResponse,
  ChatPageResponse,
  ChatRoomResponse,
  ChatReadResponse,
  ChatReactionResponse,
  ChatReportResponse,
  ChatEvidenceResponse,
} from './dto.js';
@ApiTags('Workspace chat')
@ApiBearerAuth('customerBearer')
@ApiResponse({ status: 400, type: ApiErrorResponse })
@ApiResponse({ status: 401, type: ApiErrorResponse })
@ApiResponse({ status: 403, type: ApiErrorResponse })
@ApiResponse({ status: 404, type: ApiErrorResponse })
@ApiResponse({ status: 409, type: ApiErrorResponse })
@ApiResponse({ status: 429, type: ApiErrorResponse })
@ApiResponse({ status: 500, type: ApiErrorResponse })
@UseGuards(CustomerGuard)
@Controller('workspaces/:workspaceId/chat')
export class ChatController {
  constructor(private readonly service: ChatService) {}
  @Get('')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatRoomResponse })
  context(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
  ) {
    return this.service.context(req.customer, w);
  }
  @Get('policy')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatRoomResponse })
  policy(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
  ) {
    return this.service.context(req.customer, w);
  }
  @Patch('policy')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatRoomResponse })
  changePolicy(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Body() input: ChatPolicyInput,
  ) {
    return this.service.changePolicy(req.customer, w, input);
  }
  @Get('messages')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatPageResponse })
  list(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Query() input: ChatPageInput,
  ) {
    return this.service.list(req.customer, w, input);
  }
  @Post('messages')
  @HttpCode(201)
  @ApiResponse({ status: 201, type: ChatMessageResponse })
  send(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Body() input: ChatSendInput,
  ) {
    return this.service.send(req.customer, w, input);
  }
  @Get('messages/:messageId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatMessageResponse })
  get(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('messageId', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.get(req.customer, w, id);
  }
  @Patch('messages/:messageId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatMessageResponse })
  edit(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('messageId', new ParseUUIDPipe()) id: string,
    @Body() input: ChatEditInput,
  ) {
    return this.service.edit(req.customer, w, id, input);
  }
  @Delete('messages/:messageId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatMessageResponse })
  remove(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('messageId', new ParseUUIDPipe()) id: string,
    @Body() input: ChatVersionInput,
  ) {
    return this.service.remove(req.customer, w, id, input.version);
  }
  @Get('messages/:messageId/reactions')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: [ChatReactionResponse] })
  reactions(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('messageId', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.reactions(req.customer, w, id);
  }
  @Put('messages/:messageId/reactions')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: [ChatReactionResponse] })
  react(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('messageId', new ParseUUIDPipe()) id: string,
    @Body() input: ChatReactionInput,
  ) {
    return this.service.reactions(req.customer, w, id, input.emoji);
  }
  @Delete('messages/:messageId/reactions')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: [ChatReactionResponse] })
  unreact(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('messageId', new ParseUUIDPipe()) id: string,
    @Body() input: ChatReactionInput,
  ) {
    return this.service.reactions(req.customer, w, id, input.emoji, true);
  }
  @Get('read')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatReadResponse })
  unread(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
  ) {
    return this.service.read(req.customer, w);
  }
  @Post('read')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatReadResponse })
  read(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Body() input: ChatReadInput,
  ) {
    return this.service.read(req.customer, w, input.messageId);
  }
  @Post('messages/:messageId/reports')
  @HttpCode(201)
  @ApiResponse({ status: 201, type: ChatReportResponse })
  report(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('messageId', new ParseUUIDPipe()) id: string,
    @Body() input: ChatReportInput,
  ) {
    return this.service.report(req.customer, w, id, input.reason);
  }
  @Get('reports/:reportId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatEvidenceResponse })
  evidence(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('reportId', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.moderate(req.customer, w, id);
  }
  @Post('reports/:reportId/decisions')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ChatEvidenceResponse })
  decision(
    @Req() req: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('reportId', new ParseUUIDPipe()) id: string,
    @Body() input: ChatModerateInput,
  ) {
    return this.service.moderate(req.customer, w, id, input);
  }
}
