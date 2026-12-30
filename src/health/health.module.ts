import { ApiResponse } from '@nestjs/swagger';
import { Controller, Get, Module } from '@nestjs/common';
@Controller()
class HealthController {
  @ApiResponse({
    status: 200,
    description: 'Public liveness; not database readiness',
    schema: {
      type: 'object',
      properties: { status: { type: 'string', enum: ['ok'] } },
      required: ['status'],
      additionalProperties: false,
    },
  })
  @Get(['health', 'api/v1/health'])
  health() {
    return { status: 'ok' };
  }
}
@Module({ controllers: [HealthController] })
export class HealthModule {}
