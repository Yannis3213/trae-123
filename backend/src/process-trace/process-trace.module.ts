import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProcessTraceService } from './process-trace.service';
import { ProcessTraceController } from './process-trace.controller';
import { ProcessTrace } from '../entities/process-trace.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ProcessTrace])],
  controllers: [ProcessTraceController],
  providers: [ProcessTraceService],
  exports: [ProcessTraceService],
})
export class ProcessTraceModule {}
