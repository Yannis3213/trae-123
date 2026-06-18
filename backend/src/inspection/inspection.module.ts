import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../entities/user.entity';
import { InspectionOrder } from '../entities/inspection-order.entity';
import { ProcessingRecord } from '../entities/processing-record.entity';
import { Attachment } from '../entities/attachment.entity';
import { AuditNote } from '../entities/audit-note.entity';
import { InspectionService } from './inspection.service';
import { InspectionController } from './inspection.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      InspectionOrder,
      ProcessingRecord,
      Attachment,
      AuditNote,
    ]),
  ],
  controllers: [InspectionController],
  providers: [InspectionService],
  exports: [InspectionService],
})
export class InspectionModule {}
