import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsInt,
  Min,
  MaxLength,
  IsOptional,
  IsArray,
  ArrayUnique,
  ArrayMaxSize,
  IsUUID,
} from 'class-validator';
import {
  ChatPageInput,
  ChatVersionInput,
  ChatReportInput,
} from '../chat/dto.js';
export class CommentCreateInput {
  @ApiProperty({
    maxLength: 16000,
    description: 'Plain text, NFC/CRLF normalized, at most 4000 code points.',
  })
  @IsString()
  @MaxLength(16000)
  body!: string;
  @ApiProperty({ maxLength: 128 })
  @IsString()
  @MaxLength(128)
  clientCommentId!: string;
  @ApiPropertyOptional({
    type: [String],
    maxItems: 1000,
    uniqueItems: true,
    description:
      'READY owned TASK file IDs. Independent configured task-resource count applies, not a five-message rule.',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  attachmentIds?: string[];
}
export class CommentEditInput {
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) version!: number;
  @ApiPropertyOptional({ maxLength: 16000 })
  @IsOptional()
  @IsString()
  @MaxLength(16000)
  body?: string;
  @ApiPropertyOptional({ type: [String], maxItems: 1000, uniqueItems: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  attachmentIds?: string[];
}
export class CommentPageInput extends ChatPageInput {}
export class CommentVersionInput extends ChatVersionInput {}
export class CommentReportInput extends ChatReportInput {
  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  version?: number;
}
export class DiscussionFileResponse {
  @ApiProperty({ format: 'uuid' }) fileId!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty() mimeType!: string;
  @ApiProperty() sizeBytes!: number;
}
export class CommentResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) taskId!: string;
  @ApiProperty({ format: 'uuid' }) authorUserId!: string;
  @ApiProperty() body!: string;
  @ApiProperty({ enum: ['ACTIVE', 'DELETED', 'MODERATED'] }) status!: string;
  @ApiProperty() version!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ format: 'date-time', type: String, nullable: true })
  editedAt!: Date | null;
  @ApiProperty({ type: [DiscussionFileResponse] })
  attachments!: DiscussionFileResponse[];
}
export class CommentPageResponse {
  @ApiProperty({ type: [CommentResponse] }) items!: CommentResponse[];
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) nextCursor!:
    string | null;
}
export class CommentReportResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) commentId!: string;
  @ApiProperty({ format: 'uuid' }) caseId!: string;
  @ApiProperty() status!: string;
}
