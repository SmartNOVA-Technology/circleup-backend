import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsUUID, IsString, MaxLength, ValidateIf } from 'class-validator';
import { VersionInput } from '../plans/dto.js';
export class RequestHelpInput extends VersionInput {
  @ApiProperty({ format: 'uuid' }) @IsUUID() helperUserId!: string;
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsString()
  @MaxLength(500)
  requestMessage?: string | null;
}
export class ReviewInput extends VersionInput {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsString()
  @MaxLength(500)
  reason?: string | null;
}
export class AssistanceResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) workspaceId!: string;
  @ApiProperty({ format: 'uuid' }) taskId!: string;
  @ApiProperty({ format: 'uuid' }) requestedByUserId!: string;
  @ApiProperty({ format: 'uuid' }) helperUserId!: string;
  @ApiProperty({
    enum: [
      'PENDING_HELPER',
      'PENDING_APPROVAL',
      'APPROVED',
      'AUTO_APPROVED',
      'REJECTED',
      'DECLINED',
      'CANCELLED',
    ],
  })
  status!: string;
  @ApiProperty({ type: 'integer' }) version!: number;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  helperRespondedAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  reviewStartsAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  autoApproveAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  remindedAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  reviewedAt!: string | null;
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  reviewedByUserId!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  resolvedAt!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}
export class AssistancePageResponse {
  @ApiProperty({ type: [AssistanceResponse] }) items!: AssistanceResponse[];
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) nextCursor!:
    string | null;
}
