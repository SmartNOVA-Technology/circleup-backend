import { ApiProperty, IntersectionType } from '@nestjs/swagger';
import {
  IsString,
  Matches,
  MaxLength,
  IsNotEmpty,
  IsIn,
  IsDateString,
} from 'class-validator';
import { EmailInput, PasswordInput } from '../customer-auth/dto.js';
export class ManagementLoginInput extends EmailInput {
  @ApiProperty({ writeOnly: true, maxLength: 128 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;
}
export class ManagementChallengeInput {
  @ApiProperty({ writeOnly: true, pattern: '^[A-Za-z0-9_-]{43}$' })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  challengeToken!: string;
}
export class ManagementCodeInput extends ManagementChallengeInput {
  @ApiProperty({ writeOnly: true, pattern: '^[0-9]{6}$' })
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}
export class ManagementRotateInput extends IntersectionType(
  ManagementChallengeInput,
  PasswordInput,
) {}
export class ManagementRecoveryInput extends ManagementChallengeInput {
  @ApiProperty({ writeOnly: true, pattern: '^[A-Za-z0-9_-]{43}$' })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  recoveryCode!: string;
}
export class ManagementTokenInput {
  @ApiProperty({ writeOnly: true, pattern: '^[A-Za-z0-9_-]{43}$' })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  token!: string;
}
export class ManagementRefreshInput {
  @ApiProperty({ writeOnly: true, pattern: '^[A-Za-z0-9_-]{43}$' })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  refreshToken!: string;
}
export class StaffInvitationInput extends EmailInput {
  @ApiProperty({ enum: ['SUPER_ADMIN', 'ADMIN', 'OPS', 'CUSTOMER_SERVICE'] })
  @IsIn(['SUPER_ADMIN', 'ADMIN', 'OPS', 'CUSTOMER_SERVICE'])
  role!: 'SUPER_ADMIN' | 'ADMIN' | 'OPS' | 'CUSTOMER_SERVICE';
  @ApiProperty({
    format: 'date-time',
    description:
      'Explicit future expiry; no unapproved invitation duration default',
  })
  @IsDateString()
  expiresAt!: string;
}
export class StaffAcceptInput extends IntersectionType(
  ManagementTokenInput,
  PasswordInput,
  EmailInput,
) {}
export class ManagementChallengeResponse {
  @ApiProperty({
    description: 'Restricted opaque proof; not a dashboard/access credential',
  })
  challengeToken!: string;
  @ApiProperty() expiresIn!: number;
  @ApiProperty({ enum: ['SETUP', 'LOGIN'] }) stage!: string;
}
export class ManagementTokensResponse {
  @ApiProperty() accessToken!: string;
  @ApiProperty() refreshToken!: string;
  @ApiProperty({ enum: ['Bearer'] }) tokenType!: string;
  @ApiProperty({ example: 300 }) expiresIn!: number;
}
export class ManagementEnrollmentResponse {
  @ApiProperty({ format: 'uuid' }) factorId!: string;
  @ApiProperty({
    description:
      'One-time enrollment disclosure only; never included in identity responses',
  })
  secret!: string;
  @ApiProperty({
    description: 'One-time authenticator provisioning URI; handle as a secret',
  })
  otpauthUri!: string;
}
export class ManagementConfirmationResponse {
  @ApiProperty({ enum: ['ACTIVE'] }) status!: string;
  @ApiProperty({
    type: [String],
    description:
      'Ten single-use recovery codes, disclosed once; store securely offline',
  })
  recoveryCodes!: string[];
}
export class ManagementIdentityResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({
    format: 'email',
    description:
      'Own authenticated staff identity only; compatibility field name retained. Never a customer/member projection.',
  })
  emailNormalized!: string;
  @ApiProperty({ enum: ['SUPER_ADMIN', 'ADMIN', 'OPS', 'CUSTOMER_SERVICE'] })
  role!: string;
  @ApiProperty({ enum: ['ACTIVE'] }) status!: string;
  @ApiProperty({ type: String, format: 'date-time' }) emailVerifiedAt!: string;
  @ApiProperty({ type: String, format: 'date-time' }) mfaEnrolledAt!: string;
  @ApiProperty() mustChangePassword!: boolean;
}
export class StaffInvitationResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'email' }) email!: string;
  @ApiProperty({ enum: ['SUPER_ADMIN', 'ADMIN', 'OPS', 'CUSTOMER_SERVICE'] })
  role!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
}
export class StaffInvitationListItem {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'email' }) invitedEmail!: string;
  @ApiProperty({ enum: ['SUPER_ADMIN', 'ADMIN', 'OPS', 'CUSTOMER_SERVICE'] })
  assignedRole!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  acceptedAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  revokedAt!: string | null;
}

export class ManagementCurrentCodeInput {
  @ApiProperty({ writeOnly: true, pattern: '^[0-9]{6}$' })
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}
export class ManagementRecoveryCodesResponse {
  @ApiProperty({
    type: [String],
    description:
      'Replacement single-use recovery codes, disclosed once; all older unused codes revoked',
  })
  recoveryCodes!: string[];
}
