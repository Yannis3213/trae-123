import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MakeUpApplication } from '../../database/entities/makeup-application.entity';
import { ExceptionRecord } from '../../database/entities/exception-record.entity';
import { WarningsController } from './warnings.controller';
import { WarningsService } from './warnings.service';

@Module({
  imports: [TypeOrmModule.forFeature([MakeUpApplication, ExceptionRecord])],
  controllers: [WarningsController],
  providers: [WarningsService],
  exports: [WarningsService],
})
export class WarningsModule {}
