import { Module } from '@nestjs/common';
import { VisitorApplicationController } from './visitor-application.controller';
import { VisitorApplicationService } from './visitor-application.service';

@Module({
  controllers: [VisitorApplicationController],
  providers: [VisitorApplicationService],
})
export class VisitorApplicationModule {}
