import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { FileContext } from '../../generated/prisma/client.js';
export class FileIntentInput {
  @ApiProperty({ enum: ['WORKSPACE_CHAT', 'DIRECT_MESSAGE', 'TASK'] })
  @IsIn(['WORKSPACE_CHAT', 'DIRECT_MESSAGE', 'TASK'])
  context!: FileContext;
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  workspaceId?: string;
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  conversationId?: string;
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  planId?: string;
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  taskId?: string;
  @ApiProperty({ maxLength: 128 })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,128}$/)
  clientUploadId!: string;
  @ApiProperty({ maxLength: 255 })
  @IsString()
  @MaxLength(255)
  filename!: string;
  @ApiProperty({ maxLength: 120 })
  @IsString()
  @MaxLength(120)
  mimeType!: string;
  @ApiProperty({ minimum: 1, maximum: 25000000 })
  @IsInt()
  @Min(1)
  @Max(25000000)
  sizeBytes!: number;
  @ApiProperty({ pattern: '^[0-9a-f]{64}$' })
  @Matches(/^[0-9a-f]{64}$/)
  sha256!: string;
}
export class FileBindInput {
  @ApiProperty({ format: 'uuid' }) @IsUUID() messageId!: string;
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) version!: number;
}
export class FileResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({
    enum: [
      'PENDING_UPLOAD',
      'SCANNING',
      'READY',
      'REJECTED',
      'DELETED',
      'EXPIRED',
    ],
  })
  state!: string;
  @ApiProperty({
    description: 'Generic download name; original names remain private.',
  })
  displayName!: string;
  @ApiProperty() reservedBytes!: number;
  @ApiProperty({ type: Number, nullable: true }) sizeBytes!: number | null;
  @ApiProperty({ type: String, nullable: true }) mimeType!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  expiresAt!: Date | null;
}
export class FileQuotaResponse {
  @ApiProperty() usedBytes!: number;
  @ApiProperty() limitBytes!: number;
}
export class TaskFilePageResponse {
  @ApiProperty({ type: [FileResponse] }) items!: FileResponse[];
}

export class FileActionInput {}
