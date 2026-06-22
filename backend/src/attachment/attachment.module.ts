import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AttachmentService } from './attachment.service';
import { AttachmentController } from './attachment.controller';
import { Attachment } from '../entities/attachment.entity';
import { LeaseApplication } from '../entities/lease-application.entity';
import { ProcessTraceModule } from '../process-trace/process-trace.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Attachment, LeaseApplication]),
    ProcessTraceModule,
  ],
  controllers: [AttachmentController],
  providers: [AttachmentService],
  exports: [AttachmentService],
})
export class AttachmentModule {}
