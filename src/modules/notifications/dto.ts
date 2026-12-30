import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
  Matches,
} from 'class-validator';
export class ReadStateInput {
  @ApiProperty() @IsBoolean() read!: boolean;
}
export class PreferencesInput {
  @ApiPropertyOptional()
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  inAppActivity?: boolean;
  @ApiPropertyOptional()
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  emailActivity?: boolean;
  @ApiPropertyOptional()
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  emailReminders?: boolean;
}
export class PreferencesResponse {
  @ApiProperty({ default: true }) inAppActivity!: boolean;
  @ApiProperty({ default: false }) emailActivity!: boolean;
  @ApiProperty({ default: true }) emailReminders!: boolean;
  @ApiProperty({ enum: [true] }) securityRequired!: boolean;
  @ApiProperty({ enum: [true] }) authorizationRequired!: boolean;
}
export class NotificationResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() kind!: string;
  @ApiProperty({ enum: ['SECURITY', 'AUTHORIZATION', 'ACTIVITY'] })
  category!: string;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) workspaceId!:
    string | null;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) resourceId!:
    string | null;
  @ApiProperty() message!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' }) readAt!:
    string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  deliveredAt!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}
export class NotificationPageResponse {
  @ApiProperty({ type: [NotificationResponse] }) items!: NotificationResponse[];
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) nextCursor!:
    string | null;
}
export class CountResponse {
  @ApiProperty({ type: 'integer', minimum: 0 }) count!: number;
}
export class OperationInput {
  @ApiProperty({
    minLength: 1,
    maxLength: 80,
    description: 'Approved operational purpose code; never private text',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  @Matches(/^[A-Z][A-Z0-9_]{0,79}$/u)
  purposeCode!: string;
}
export class JobResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ type: 'integer' }) attempts!: number;
  @ApiProperty({ type: String, nullable: true }) lastErrorCode!: string | null;
  @ApiProperty({ format: 'date-time' }) availableAt!: string;
}
export class HealthResponse {
  @ApiProperty({ type: 'integer' }) pending!: number;
  @ApiProperty({ type: 'integer' }) retry!: number;
  @ApiProperty({ type: 'integer' }) processing!: number;
  @ApiProperty({ type: 'integer' }) dead!: number;
  @ApiProperty({ type: 'integer' }) overdue!: number;
}
