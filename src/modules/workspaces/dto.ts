import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsString,
  MinLength,
  MaxLength,
  Matches,
  ValidateIf,
  IsInt,
  Min,
  Max,
  IsUUID,
  IsOptional,
  IsDateString,
} from 'class-validator';
import { EmailInput, TokenInput } from '../customer-auth/dto.js';
export class PageInput {
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 100,
    default: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Last returned id; keyset order is ascending UUID',
  })
  @IsOptional()
  @IsUUID()
  cursor?: string;
}
export class CreateWorkspaceInput {
  @ApiProperty({ enum: ['GROUP', 'BUSINESS'] })
  @IsIn(['GROUP', 'BUSINESS'])
  kind!: 'GROUP' | 'BUSINESS';
  @ApiProperty({ minLength: 1, maxLength: 160 })
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  @Matches(/\S/u)
  name!: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsString()
  description?: string | null;
}
export class UpdateWorkspaceInput {
  @ApiPropertyOptional({ minLength: 1, maxLength: 160 })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  @Matches(/\S/u)
  name?: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsString()
  description?: string | null;
}
export class RoleInput {
  @ApiProperty({
    enum: ['ADMIN', 'MEMBER'],
    description:
      'Only OWNER may change non-owner roles; use accepted ownership transfer for OWNER',
  })
  @IsIn(['ADMIN', 'MEMBER'])
  role!: 'ADMIN' | 'MEMBER';
}
export class WorkspaceInvitationInput extends EmailInput {
  @ApiProperty({
    format: 'date-time',
    description: 'Explicit future expiry; no unapproved duration default',
  })
  @IsDateString({ strict: true })
  expiresAt!: string;
}
export class InvitationTokenInput extends TokenInput {}
export class InvitationAcceptInput extends InvitationTokenInput {
  @ApiPropertyOptional({
    minimum: 1,
    description:
      'Acknowledged preview version. Required after any history-policy change; unchanged initial-policy legacy clients still need a recorded preview.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  historyPolicyVersion?: number;
}
export class TransferInput {
  @ApiProperty({
    format: 'uuid',
    description: 'Eligible current member, never a frontend role claim',
  })
  @IsUUID()
  toUserId!: string;
  @ApiProperty({ format: 'date-time', description: 'Explicit future expiry' })
  @IsDateString({ strict: true })
  expiresAt!: string;
}
export class WorkspaceResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['PERSONAL', 'GROUP', 'BUSINESS'] }) kind!: string;
  @ApiProperty({ enum: ['ACTIVE', 'ARCHIVED', 'DELETED'] }) status!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ format: 'uuid' }) ownerUserId!: string;
  @ApiProperty({ enum: ['OWNER', 'ADMIN', 'MEMBER'] }) myRole!: string;
  @ApiProperty() version!: number;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  archivedAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  deletedAt!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}
export class WorkspacePageResponse {
  @ApiProperty({ type: [WorkspaceResponse] }) items!: WorkspaceResponse[];
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) nextCursor!:
    string | null;
}
export class MemberResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty({ enum: ['OWNER', 'ADMIN', 'MEMBER'] }) role!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Display identity only; no email, legal name or raw avatar storage key',
  })
  displayName!: string | null;
  @ApiProperty({ format: 'date-time' }) joinedAt!: string;
}
export class MemberPageResponse {
  @ApiProperty({ type: [MemberResponse] }) items!: MemberResponse[];
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) nextCursor!:
    string | null;
}
export class InvitationResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) workspaceId!: string;
  @ApiProperty({
    format: 'email',
    description: 'Visible only to inviting workspace OWNER/ADMIN',
  })
  email!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  consumedAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  revokedAt!: string | null;
}
export class InvitationPageResponse {
  @ApiProperty({ type: [InvitationResponse] }) items!: InvitationResponse[];
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) nextCursor!:
    string | null;
}
export class InvitationPreviewResponse {
  @ApiProperty({ enum: ['FULL_AVAILABLE', 'FROM_JOIN', 'RECENT_30_DAYS'] })
  historyPolicy!: string;
  @ApiProperty() historyPolicyVersion!: number;
  @ApiProperty() historyScope!: string;
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) workspaceId!: string;
  @ApiProperty() workspaceName!: string;
  @ApiProperty({ enum: ['GROUP', 'BUSINESS'] }) kind!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
}
export class TransferResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) workspaceId!: string;
  @ApiProperty({ format: 'uuid' }) fromUserId!: string;
  @ApiProperty({ format: 'uuid' }) toUserId!: string;
  @ApiProperty({
    enum: ['PENDING', 'ACCEPTED', 'CANCELLED', 'EXPIRED', 'DECLINED'],
  })
  status!: string;
  @ApiProperty({ format: 'date-time' }) initiatedAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  acceptedAt!: string | null;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
}
