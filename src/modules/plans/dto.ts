import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  MinLength,
  MaxLength,
  Matches,
  ValidateIf,
  IsDateString,
  IsInt,
  Min,
  IsUUID,
  IsIn,
  IsArray,
  ArrayUnique,
} from 'class-validator';
export class VersionInput {
  @ApiProperty({
    type: 'integer',
    minimum: 1,
    description: 'Required current resource version; stale writes return 409',
  })
  @IsInt()
  @Min(1)
  version!: number;
}
export class CreatePlanInput {
  @ApiProperty({ minLength: 1, maxLength: 240 })
  @IsString()
  @MinLength(1)
  @MaxLength(240)
  @Matches(/\S/u)
  title!: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsString()
  description?: string | null;
  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsDateString({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/u)
  dueAt?: string | null;
}
export class UpdatePlanInput extends VersionInput {
  @ApiPropertyOptional({ minLength: 1, maxLength: 240 })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(240)
  @Matches(/\S/u)
  title?: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsString()
  description?: string | null;
  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsDateString({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/u)
  dueAt?: string | null;
}
export class CreateTaskInput extends CreatePlanInput {
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsUUID()
  assigneeUserId?: string | null;
  @ApiPropertyOptional({
    type: [String],
    description:
      'Direct creator/admin-managed collaborators; no request/volunteering workflow',
    items: { type: 'string', format: 'uuid' },
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  collaboratorUserIds?: string[];
}
export class AssignmentInput extends VersionInput {
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  assigneeUserId!: string | null;
}
export class StatusInput extends VersionInput {
  @ApiProperty({ enum: ['TODO', 'IN_PROGRESS', 'COMPLETED'] })
  @IsIn(['TODO', 'IN_PROGRESS', 'COMPLETED'])
  status!: 'TODO' | 'IN_PROGRESS' | 'COMPLETED';
}
export class CollaboratorsInput extends VersionInput {
  @ApiProperty({ type: [String], items: { type: 'string', format: 'uuid' } })
  @IsArray()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  userIds!: string[];
}
export class ProgressResponse {
  @ApiProperty({ type: 'integer', minimum: 0 }) total!: number;
  @ApiProperty({ type: 'integer', minimum: 0 }) completed!: number;
  @ApiProperty({
    minimum: 0,
    maximum: 100,
    description: 'completed / total × 100; zero for empty plan',
  })
  percent!: number;
}
export class PlanResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) workspaceId!: string;
  @ApiProperty({ format: 'uuid' }) createdById!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) dueAt!:
    string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  archivedAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  deletedAt!: string | null;
  @ApiProperty() version!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
  @ApiProperty({ type: ProgressResponse }) progress!: ProgressResponse;
}
export class TaskResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) workspaceId!: string;
  @ApiProperty({ format: 'uuid' }) planId!: string;
  @ApiProperty({ format: 'uuid' }) createdById!: string;
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  assigneeUserId!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    enum: ['DIRECT', 'SELF_ASSIGNED', 'VOLUNTEERED'],
  })
  assignmentSource!: string | null;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) dueAt!:
    string | null;
  @ApiProperty({ enum: ['TODO', 'IN_PROGRESS', 'COMPLETED'] }) status!: string;
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description:
      'NULL for legacy completed rows with unknown actual completion time',
  })
  completedAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  deletedAt!: string | null;
  @ApiProperty() version!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
  @ApiProperty({ type: [String], items: { type: 'string', format: 'uuid' } })
  collaboratorUserIds!: string[];
}
export class PlanPageResponse {
  @ApiProperty({ type: [PlanResponse] }) items!: PlanResponse[];
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) nextCursor!:
    string | null;
}
export class TaskPageResponse {
  @ApiProperty({ type: [TaskResponse] }) items!: TaskResponse[];
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) nextCursor!:
    string | null;
}
