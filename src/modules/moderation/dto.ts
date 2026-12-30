import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsIn,
  IsInt,
  IsUUID,
  IsOptional,
  Min,
  Max,
  MaxLength,
  IsBoolean,
  Equals,
} from 'class-validator';
import { Type } from 'class-transformer';
export class MetadataQuery {
  @ApiProperty({ enum: ['CASE_METADATA'] })
  @IsIn(['CASE_METADATA'])
  purposeCode!: 'CASE_METADATA';
  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 30 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 30;
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  cursor?: string;
  @ApiPropertyOptional({ enum: ['OPEN', 'ESCALATED', 'RESOLVED', 'APPEALED'] })
  @IsOptional()
  @IsIn(['OPEN', 'ESCALATED', 'RESOLVED', 'APPEALED'])
  status?: 'OPEN' | 'ESCALATED' | 'RESOLVED' | 'APPEALED';
}
export class MetadataPurposeInput {
  @ApiProperty({ enum: ['CASE_METADATA'] })
  @IsIn(['CASE_METADATA'])
  purposeCode!: 'CASE_METADATA';
}
export class MetricsPurposeInput {
  @ApiProperty({ enum: ['CASE_METRICS'] })
  @IsIn(['CASE_METRICS'])
  purposeCode!: 'CASE_METRICS';
}
export class EvidenceInput {
  @ApiProperty({ enum: ['REPORT_REVIEW'] })
  @IsIn(['REPORT_REVIEW'])
  purposeCode!: 'REPORT_REVIEW';
}
export class AppealEvidenceInput {
  @ApiProperty({ enum: ['APPEAL_REVIEW'] })
  @IsIn(['APPEAL_REVIEW'])
  purposeCode!: 'APPEAL_REVIEW';
}
export class CaseIntakeInput {
  @ApiProperty({ enum: ['SUPPORT_INTAKE'] })
  @IsIn(['SUPPORT_INTAKE'])
  purposeCode!: 'SUPPORT_INTAKE';
  @ApiProperty({ enum: ['MESSAGE', 'TASK_COMMENT'] })
  @IsIn(['MESSAGE', 'TASK_COMMENT'])
  source!: 'MESSAGE' | 'TASK_COMMENT';
  @ApiProperty({ format: 'uuid' }) @IsUUID() reportId!: string;
}
export class EscalateInput {
  @ApiProperty({ enum: ['SUPPORT_ESCALATION'] })
  @IsIn(['SUPPORT_ESCALATION'])
  purposeCode!: 'SUPPORT_ESCALATION';
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) version!: number;
  @ApiProperty({ maxLength: 4000 })
  @IsString()
  @MaxLength(4000)
  rationale!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() clientDecisionId!: string;
}
export class DecisionInput {
  @ApiProperty({ enum: ['MODERATION_DECISION'] })
  @IsIn(['MODERATION_DECISION'])
  purposeCode!: 'MODERATION_DECISION';
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) version!: number;
  @ApiProperty({ enum: ['HIDE', 'UNHIDE', 'DISMISS', 'RESOLVE'] })
  @IsIn(['HIDE', 'UNHIDE', 'DISMISS', 'RESOLVE'])
  action!: 'HIDE' | 'UNHIDE' | 'DISMISS' | 'RESOLVE';
  @ApiPropertyOptional({
    minimum: 1,
    description:
      'Required for content changes; current target optimistic version.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  targetVersion?: number;
  @ApiProperty({ maxLength: 4000 })
  @IsString()
  @MaxLength(4000)
  rationale!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() clientDecisionId!: string;
}
export class AppealCreateInput {
  @ApiProperty({ format: 'uuid' }) @IsUUID() decisionId!: string;
  @ApiProperty({ enum: ['AUTHOR', 'REPORTER'] })
  @IsIn(['AUTHOR', 'REPORTER'])
  party!: 'AUTHOR' | 'REPORTER';
  @ApiProperty({ maxLength: 4000 })
  @IsString()
  @MaxLength(4000)
  reason!: string;
}
export class AppealAssignmentInput {
  @ApiProperty({ enum: ['APPEAL_REVIEW'] })
  @IsIn(['APPEAL_REVIEW'])
  purposeCode!: 'APPEAL_REVIEW';
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) version!: number;
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  reviewerStaffId?: string;
}
export class AppealDecisionInput {
  @ApiProperty({ enum: ['APPEAL_REVIEW'] })
  @IsIn(['APPEAL_REVIEW'])
  purposeCode!: 'APPEAL_REVIEW';
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) version!: number;
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) caseVersion!: number;
  @ApiProperty({ enum: ['UPHOLD', 'REVERSE'] })
  @IsIn(['UPHOLD', 'REVERSE'])
  outcome!: 'UPHOLD' | 'REVERSE';
  @ApiProperty({ maxLength: 4000 })
  @IsString()
  @MaxLength(4000)
  rationale!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() clientDecisionId!: string;
  @ApiProperty({
    enum: [true],
    description:
      'Attest no undisclosed human conflict across separate identity realms.',
  })
  @IsBoolean()
  @Equals(true)
  conflictFree!: true;
}
export class OwnCasePageInput {
  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 30 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 30;
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  cursor?: string;
}
export class CaseMetadataResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['WORKSPACE_CHAT', 'DIRECT_MESSAGE', 'TASK_COMMENT'] })
  kind!: string;
  @ApiProperty({ enum: ['OPEN', 'ESCALATED', 'RESOLVED', 'APPEALED'] })
  status!: string;
  @ApiProperty() version!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ format: 'date-time' }) updatedAt!: Date;
}
export class CasePageResponse {
  @ApiProperty({ type: [CaseMetadataResponse] }) items!: CaseMetadataResponse[];
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) nextCursor!:
    string | null;
}
export class DecisionResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() action!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' })
  originalDecisionId!: string | null;
}
export class OwnDecisionResponse extends DecisionResponse {
  @ApiProperty({ type: [String], enum: ['AUTHOR', 'REPORTER'] })
  appealableAs!: string[];
}
export class AppealResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) decisionId!: string;
  @ApiProperty({ enum: ['AUTHOR', 'REPORTER'] }) party!: string;
  @ApiProperty({ enum: ['PENDING', 'UPHELD', 'REVERSED'] }) status!: string;
  @ApiProperty() version!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ format: 'date-time', type: String, nullable: true })
  resolvedAt!: Date | null;
}
export class OwnCaseResponse extends CaseMetadataResponse {
  @ApiProperty({ type: [OwnDecisionResponse] })
  decisions!: OwnDecisionResponse[];
  @ApiProperty({ type: [AppealResponse] }) appeals!: AppealResponse[];
}
export class OwnCasePageResponse {
  @ApiProperty({ type: [OwnCaseResponse] }) items!: OwnCaseResponse[];
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) nextCursor!:
    string | null;
}
export class PrivateDecisionResponse extends DecisionResponse {
  @ApiProperty() rationale!: string;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) actorStaffId!:
    string | null;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) actorUserId!:
    string | null;
}
export class PrivateAppealResponse extends AppealResponse {
  @ApiProperty() reason!: string;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' })
  assignedReviewerStaffId!: string | null;
}
export class EvidenceResponse {
  @ApiProperty({ format: 'uuid' }) caseId!: string;
  @ApiProperty() kind!: string;
  @ApiProperty({ format: 'uuid' }) sourceId!: string;
  @ApiProperty({ type: Number, nullable: true }) reportedVersion!:
    number | null;
  @ApiProperty() currentVersion!: number;
  @ApiProperty({ enum: ['ACTIVE', 'MODERATED', 'DELETED'] })
  currentStatus!: string;
  @ApiProperty({ type: String, nullable: true }) reportedText!: string | null;
  @ApiProperty() reportReason!: string;
  @ApiProperty({ type: [PrivateDecisionResponse] })
  decisions!: PrivateDecisionResponse[];
  @ApiProperty({ type: PrivateAppealResponse, nullable: true })
  appeal!: PrivateAppealResponse | null;
}
export class AppealAssignmentResponse {
  @ApiProperty({ format: 'uuid' }) appealId!: string;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' })
  assignedReviewerStaffId!: string | null;
  @ApiProperty() version!: number;
  @ApiProperty({ enum: ['PENDING'] }) status!: 'PENDING';
}
export class AppealResolutionResponse {
  @ApiProperty({ type: AppealResponse }) appeal!: AppealResponse;
  @ApiProperty({ type: DecisionResponse }) decision!: DecisionResponse;
}
export class CaseMetricResponse {
  @ApiProperty() kind!: string;
  @ApiProperty() status!: string;
  @ApiProperty() count!: number;
}
export class CaseMetricsResponse {
  @ApiProperty({ type: [CaseMetricResponse] }) items!: CaseMetricResponse[];
}
