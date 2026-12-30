import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsUUID, ValidateIf, Min, Max } from 'class-validator';
import { REVIEW_KINDS, REVIEW_NOTICE } from './policy.js';
export class CreatePrivacyReviewInput {
  @ApiProperty({ enum: REVIEW_KINDS })
  @IsIn(REVIEW_KINDS)
  kind!: (typeof REVIEW_KINDS)[number];
  @ApiProperty({
    format: 'uuid',
    pattern:
      '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89aAbB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$',
  })
  @IsUUID('4')
  clientRequestId!: string;
  @ApiProperty({ type: 'integer', enum: [0] })
  @IsInt()
  @IsIn([0])
  expectedVersion!: number;
}
export class PrivacyReviewPageInput {
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 100,
    default: 20,
  })
  @Transform(({ value }) =>
    typeof value === 'string' && /^[0-9]+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_, v) => v !== undefined)
  @IsUUID()
  cursor?: string;
}
export class NoPrivacyQuery {}
export class PrivacyReviewResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: REVIEW_KINDS }) kind!: string;
  @ApiProperty({ enum: ['RECEIVED'] }) status!: string;
  @ApiProperty({ type: 'integer', enum: [1] }) version!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ enum: [true] }) accountUnchanged!: boolean;
  @ApiProperty({ enum: [false] }) executionEnabled!: boolean;
  @ApiProperty({ enum: ['REVIEW_INTAKE_ONLY'] }) noticeCode!: string;
  @ApiProperty({ enum: [REVIEW_NOTICE] }) notice!: string;
}
export class PrivacyReviewPage {
  @ApiProperty({ type: [PrivacyReviewResponse] })
  items!: PrivacyReviewResponse[];
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) nextCursor!:
    string | null;
}
export class PrivacyDependencySummary {
  @ApiProperty({ format: 'date-time' }) asOf!: string;
  @ApiProperty({ enum: ['ACTIVE'] }) accountStatus!: string;
  @ApiProperty({ enum: [true] }) accountUnchanged!: boolean;
  @ApiProperty({ enum: [false] }) executionEnabled!: boolean;
  @ApiProperty({ enum: ['INFORMATION_ONLY'] }) assessment!: string;
  @ApiProperty({ enum: ['SELF_RELATIONSHIPS_ONLY'] }) coverage!: string;
  @ApiProperty({ enum: [true] }) reviewRequired!: boolean;
  @ApiProperty() personalWorkspacePresent!: boolean;
  @ApiProperty() sharedWorkspaceOwner!: boolean;
  @ApiProperty() activeWorkspaceMembership!: boolean;
  @ApiProperty() pendingOwnershipAction!: boolean;
  @ApiProperty() pendingAssistanceParticipation!: boolean;
}
