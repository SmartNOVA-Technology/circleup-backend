import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsUUID, IsOptional, IsIn } from 'class-validator';
import { ChatPageInput } from '../chat/dto.js';
export class DmRequestInput {
  @ApiProperty({ format: 'uuid' }) @IsUUID() workspaceId!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() recipientId!: string;
}
export class DmBlockInput {
  @ApiProperty({ format: 'uuid' }) @IsUUID() userId!: string;
  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Required when no known request/conversation establishes the relationship.',
  })
  @IsOptional()
  @IsUUID()
  workspaceId?: string;
}
export class DmConversationPageInput extends ChatPageInput {
  @ApiPropertyOptional({ enum: ['visible', 'hidden'], default: 'visible' })
  @IsOptional()
  @IsIn(['visible', 'hidden'])
  view: 'visible' | 'hidden' = 'visible';
}
export class DmRequestResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) senderId!: string;
  @ApiProperty({ format: 'uuid' }) recipientId!: string;
  @ApiProperty({ enum: ['PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED'] })
  status!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  resolvedAt!: Date | null;
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  conversationId!: string | null;
}
export class DmRequestPageResponse {
  @ApiProperty({ type: [DmRequestResponse] }) items!: DmRequestResponse[];
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) nextCursor!:
    string | null;
}
export class DmConversationResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) peerId!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  hiddenAt!: Date | null;
}
export class DmConversationPageResponse {
  @ApiProperty({ type: [DmConversationResponse] })
  items!: DmConversationResponse[];
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) nextCursor!:
    string | null;
}
export class DmBlockResponse {
  @ApiProperty({ format: 'uuid' }) userId!: string;
}
export class DmBlockPageResponse {
  @ApiProperty({ type: [DmBlockResponse] }) items!: DmBlockResponse[];
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) nextCursor!:
    string | null;
}
