import { Controller, Get, Module } from '@nestjs/common';
@Controller()
class HealthController {
  @Get(['health', 'api/v1/health'])
  health() {
    return { status: 'ok' };
  }
}
@Module({ controllers: [HealthController] })
export class HealthModule {}
