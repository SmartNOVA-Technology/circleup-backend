import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  ArrayMaxSize,
  ArrayUnique,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { policies } from './policy.js';
import type { ChatHistoryPolicy } from '../../generated/prisma/client.js';
export class ChatVersionInput {
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) version!: number;
}
export class MessageFileResponse {
  @ApiProperty({ format: 'uuid' }) fileId!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty() mimeType!: string;
  @ApiProperty() sizeBytes!: number;
}
export class MessageFilesInput {
  @ApiPropertyOptional({
    type: [String],
    maxItems: 5,
    uniqueItems: true,
    description:
      'Distinct READY file IDs owned by this sender in the exact context. Binding is atomic.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  attachmentIds?: string[];
}
export class ChatSendInput extends MessageFilesInput {
  @ApiPropertyOptional({
    description:
      'Plain text; NFC, CRLF→LF; maximum 4000 Unicode code points. No whitespace-only or malformed Unicode/control characters. Render as text, never HTML.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(16000)
  text?: string;
  @ApiProperty({ maxLength: 128 })
  @IsString()
  @MaxLength(128)
  clientMessageId!: string;
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  replyToMessageId?: string;
}
export class ChatEditInput extends MessageFilesInput {
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) version!: number;
  @ApiPropertyOptional({
    description:
      'Same normalization and 4000-code-point validation as sending.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(16000)
  text?: string;
}
export class ChatPageInput {
  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Visible message ID; ascending (createdAt,id) pagination, exclusive.',
  })
  @IsOptional()
  @IsUUID()
  cursor?: string;
  @ApiPropertyOptional({ default: 30, minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 30;
}
export class ChatPolicyInput extends ChatVersionInput {
  @ApiProperty({ enum: policies }) @IsIn(policies) policy!: ChatHistoryPolicy;
}
export class ChatReactionInput {
  @ApiProperty({
    description:
      'One Unicode pictographic emoji sequence, flag, or keycap; maximum 32 code points.',
  })
  @IsString()
  @MaxLength(64)
  emoji!: string;
}
export class ChatReadInput {
  @ApiProperty({ format: 'uuid' }) @IsUUID() messageId!: string;
}
export class ChatReportInput {
  @ApiProperty({ maxLength: 500 }) @IsString() @MaxLength(500) reason!: string;
}
export class ChatModerateInput extends ChatVersionInput {
  @ApiProperty({ enum: ['HIDE', 'UNHIDE', 'CLOSE'] })
  @IsIn(['HIDE', 'UNHIDE', 'CLOSE'])
  action!: 'HIDE' | 'UNHIDE' | 'CLOSE';
  @ApiProperty({ maxLength: 500 }) @IsString() @MaxLength(500) reason!: string;
}
export class ChatMessageResponse {
  @ApiProperty({ type: [MessageFileResponse] })
  attachments!: MessageFileResponse[];
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) senderId!: string;
  @ApiProperty() text!: string;
  @ApiProperty({ enum: ['ACTIVE', 'DELETED', 'MODERATED'] }) status!: string;
  @ApiProperty() version!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ nullable: true, format: 'date-time', type: String })
  editedAt!: Date | null;
  @ApiProperty({ nullable: true, format: 'uuid', type: String })
  replyToMessageId!: string | null;
}
export class ChatPageResponse {
  @ApiProperty({ type: [ChatMessageResponse] }) items!: ChatMessageResponse[];
  @ApiProperty({ nullable: true, type: String, format: 'uuid' }) nextCursor!:
    string | null;
}
export class ChatRoomResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: policies }) policy!: string;
  @ApiProperty() version!: number;
  @ApiProperty() disclosure!: string;
}
export class ChatReadResponse {
  @ApiProperty() unread!: number;
  @ApiProperty({ nullable: true, type: String, format: 'uuid' }) messageId!:
    string | null;
}
export class ChatReactionResponse {
  @ApiProperty() emoji!: string;
  @ApiProperty() count!: number;
}
export class ChatReportResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) messageId!: string;
  @ApiProperty({ enum: ['OPEN', 'CLOSED'] }) status!: string;
}
export class ChatEvidenceResponse extends ChatReportResponse {
  @ApiProperty() reason!: string;
  @ApiProperty({ type: ChatMessageResponse }) message!: ChatMessageResponse;
}
