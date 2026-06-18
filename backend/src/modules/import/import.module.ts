import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ImportService } from './import.service';
import { ImportController } from './import.controller';
import { ImportBatch, ImportRecord, AuditLog } from './import.entity';
import { ApplicationModule } from '../application/application.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([ImportBatch, ImportRecord, AuditLog]),
    forwardRef(() => ApplicationModule),
  ],
  controllers: [ImportController],
  providers: [ImportService],
  exports: [ImportService, TypeOrmModule],
})
export class ImportModule {}
