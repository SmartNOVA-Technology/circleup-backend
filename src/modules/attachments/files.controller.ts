import {
  Controller,
  UseGuards,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Req,
  Res,
  Body,
  ParseUUIDPipe,
  HttpCode,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  ApiResponse,
  ApiConsumes,
  ApiBody,
  ApiProduces,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
  CustomerGuard,
  type CustomerRequest,
} from '../customer-auth/customer.guard.js';
import { ApiErrorResponse } from '../customer-auth/dto.js';
import { FilesService } from './files.service.js';
import {
  FileActionInput,
  FileIntentInput,
  FileBindInput,
  FileResponse,
  FileQuotaResponse,
  TaskFilePageResponse,
} from './dto.js';
@ApiTags('Secure files')
@ApiBearerAuth('customerBearer')
@ApiResponse({ status: 400, type: ApiErrorResponse })
@ApiResponse({ status: 401, type: ApiErrorResponse })
@ApiResponse({ status: 403, type: ApiErrorResponse })
@ApiResponse({ status: 404, type: ApiErrorResponse })
@ApiResponse({ status: 409, type: ApiErrorResponse })
@ApiResponse({ status: 413, type: ApiErrorResponse })
@ApiResponse({ status: 415, type: ApiErrorResponse })
@ApiResponse({ status: 503, type: ApiErrorResponse })
@UseGuards(CustomerGuard)
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}
  @Get('quota')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: FileQuotaResponse })
  quota(@Req() r: CustomerRequest) {
    return this.files.quota(r.customer);
  }
  @Post('upload-intents')
  @HttpCode(201)
  @ApiResponse({ status: 201, type: FileResponse })
  intent(@Req() r: CustomerRequest, @Body() b: FileIntentInput) {
    return this.files.intent(r.customer, b);
  }
  @Get(':fileId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: FileResponse })
  status(
    @Req() r: CustomerRequest,
    @Param('fileId', new ParseUUIDPipe()) id: string,
  ) {
    return this.files.status(r.customer, id);
  }
  @Put(':fileId/content')
  @HttpCode(204)
  @ApiConsumes('application/octet-stream')
  @ApiBody({ schema: { type: 'string', format: 'binary' } })
  @ApiResponse({
    status: 204,
    description: 'Bounded authenticated upload; Content-Length required.',
  })
  upload(
    @Req() r: CustomerRequest,
    @Param('fileId', new ParseUUIDPipe()) id: string,
  ) {
    return this.files.upload(
      r.customer,
      id,
      r,
      r.headers['content-type'],
      r.headers['content-length'],
    );
  }
  @Post(':fileId/complete')
  @HttpCode(202)
  @ApiResponse({ status: 202, type: FileResponse })
  complete(
    @Req() r: CustomerRequest,
    @Param('fileId', new ParseUUIDPipe()) id: string,
    @Body() _input: FileActionInput,
  ) {
    void _input; // The empty DTO rejects client verdicts and object identity fields.
    return this.files.complete(r.customer, id);
  }
  @Post(':fileId/bind')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: FileResponse })
  bind(
    @Req() r: CustomerRequest,
    @Param('fileId', new ParseUUIDPipe()) id: string,
    @Body() b: FileBindInput,
  ) {
    return this.files.bind(r.customer, id, b);
  }
  @Get(':fileId/content')
  @HttpCode(200)
  @ApiProduces('application/octet-stream')
  @ApiResponse({
    status: 200,
    schema: { type: 'string', format: 'binary' },
    description:
      'Authorized stream; no signed URL. Revocation checked before each bounded chunk.',
  })
  download(
    @Req() r: CustomerRequest,
    @Param('fileId', new ParseUUIDPipe()) id: string,
    @Res() res: Response,
  ) {
    return this.files.stream(
      r.customer,
      id,
      res,
      r.headers.authorization!.slice(7),
    );
  }
  @Delete(':fileId') @HttpCode(204) @ApiResponse({ status: 204 }) remove(
    @Req() r: CustomerRequest,
    @Param('fileId', new ParseUUIDPipe()) id: string,
  ) {
    return this.files.changeDeletion(r.customer, id);
  }
  @Post(':fileId/restore') @HttpCode(204) @ApiResponse({ status: 204 }) restore(
    @Req() r: CustomerRequest,
    @Param('fileId', new ParseUUIDPipe()) id: string,
  ) {
    return this.files.changeDeletion(r.customer, id, true);
  }
}
@ApiTags('Secure files')
@ApiBearerAuth('customerBearer')
@ApiResponse({ status: 400, type: ApiErrorResponse })
@ApiResponse({ status: 401, type: ApiErrorResponse })
@ApiResponse({ status: 404, type: ApiErrorResponse })
@ApiResponse({ status: 409, type: ApiErrorResponse })
@ApiResponse({ status: 503, type: ApiErrorResponse })
@UseGuards(CustomerGuard)
@Controller('workspaces/:workspaceId/plans/:planId/tasks/:taskId/resources')
export class TaskFilesController {
  constructor(private readonly files: FilesService) {}
  @Get('')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: TaskFilePageResponse })
  list(
    @Req() r: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
  ) {
    return this.files.taskFiles(r.customer, w, p, t);
  }
  @Post(':fileId')
  @HttpCode(200)
  @ApiResponse({ status: 200, type: FileResponse })
  bind(
    @Req() r: CustomerRequest,
    @Param('workspaceId', new ParseUUIDPipe()) w: string,
    @Param('planId', new ParseUUIDPipe()) p: string,
    @Param('taskId', new ParseUUIDPipe()) t: string,
    @Param('fileId', new ParseUUIDPipe()) id: string,
  ) {
    return this.files.bindTask(r.customer, w, p, t, id);
  }
}
