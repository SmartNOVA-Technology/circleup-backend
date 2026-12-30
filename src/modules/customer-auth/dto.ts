import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsNotIn,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
  IsLocale,
  IsTimeZone,
} from 'class-validator';
import { normalizeEmail } from './crypto.js';
export class EmailInput {
  @ApiProperty({ format: 'email', maxLength: 320 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeEmail(value) : value,
  )
  @IsEmail()
  @MaxLength(320)
  email!: string;
}
export class PasswordInput {
  @ApiProperty({
    minLength: 15,
    maxLength: 128,
    writeOnly: true,
    description:
      '15–128 characters; whitespace-only and listed common passwords rejected.',
  })
  @IsString()
  @MinLength(15)
  @MaxLength(128)
  @Matches(/\S/u)
  @IsNotIn([
    'passwordpassword',
    '123456789012345',
    '1234567890123456',
    'password123456789',
    'qwertyuiopasdfgh',
    'letmeinletmeinletmein',
  ])
  password!: string;
}
export class RegisterInput extends EmailInput {
  @ApiProperty({ minLength: 15, maxLength: 128, writeOnly: true })
  @IsString()
  @MinLength(15)
  @MaxLength(128)
  @Matches(/\S/u)
  @IsNotIn([
    'passwordpassword',
    '123456789012345',
    '1234567890123456',
    'password123456789',
    'qwertyuiopasdfgh',
    'letmeinletmeinletmein',
  ])
  password!: string;
  @ApiProperty({ minLength: 1, maxLength: 120 })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  @Matches(/\S/u)
  displayName!: string;
}
export class LoginInput extends EmailInput {
  @ApiProperty({ maxLength: 128, writeOnly: true })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;
}
export class TokenInput {
  @ApiProperty({
    minLength: 43,
    maxLength: 43,
    pattern: '^[A-Za-z0-9_-]{43}$',
    writeOnly: true,
  })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  token!: string;
}
export class RefreshInput {
  @ApiProperty({
    minLength: 43,
    maxLength: 43,
    pattern: '^[A-Za-z0-9_-]{43}$',
    writeOnly: true,
  })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  refreshToken!: string;
}
export class ResetInput extends PasswordInput {
  @ApiProperty({
    minLength: 43,
    maxLength: 43,
    pattern: '^[A-Za-z0-9_-]{43}$',
    writeOnly: true,
  })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  token!: string;
}
export class UpdateProfileInput {
  @ApiPropertyOptional({ minLength: 1, maxLength: 120 })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  @Matches(/\S/u)
  displayName?: string;
  @ApiPropertyOptional({ type: String, maxLength: 120, nullable: true })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsString()
  @MaxLength(120)
  givenName?: string | null;
  @ApiPropertyOptional({ type: String, maxLength: 120, nullable: true })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsString()
  @MaxLength(120)
  familyName?: string | null;
  @ApiPropertyOptional({ type: String, maxLength: 24, nullable: true })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsLocale()
  @MaxLength(24)
  locale?: string | null;
  @ApiPropertyOptional({ type: String, maxLength: 64, nullable: true })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsTimeZone()
  @MaxLength(64)
  timeZone?: string | null;
}
export class AcceptedResponse {
  @ApiProperty() message!: string;
}
export class TokensResponse {
  @ApiProperty() accessToken!: string;
  @ApiProperty() refreshToken!: string;
  @ApiProperty({ enum: ['Bearer'] }) tokenType!: 'Bearer';
  @ApiProperty({ example: 600 }) expiresIn!: number;
}
export class AccountResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({
    format: 'email',
    description: 'Own account only; never included in Profile responses.',
  })
  email!: string;
  @ApiProperty({ enum: ['ACTIVE'] }) status!: string;
  @ApiProperty({ format: 'date-time' }) emailVerifiedAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  passwordChangedAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  lastLoginAt!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}
export class ProfileResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty({ nullable: true, type: String }) givenName!: string | null;
  @ApiProperty({ nullable: true, type: String }) familyName!: string | null;
  @ApiProperty({ nullable: true, type: String }) locale!: string | null;
  @ApiProperty({ nullable: true, type: String }) timeZone!: string | null;
}
export class ApiErrorResponse {
  @ApiProperty({ pattern: '^HTTP_[1-5][0-9]{2}$' }) code!: string;
  @ApiProperty() message!: string;
  @ApiProperty({ format: 'uuid' }) correlationId!: string;
}

export class EmptyInput {}
