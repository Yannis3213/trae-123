import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  @Get('health')
  health() {
    return {
      status: 'ok',
      service: '产业园物业-月底集中处理访客申请系统',
    };
  }
}
