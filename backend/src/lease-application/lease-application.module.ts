import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LeaseApplicationService } from './lease-application.service';
import { LeaseApplicationController } from './lease-application.controller';
import { LeaseApplication } from '../entities/lease-application.entity';
import { ProcessTraceModule } from '../process-trace/process-trace.module';
import { AttachmentModule } from '../attachment/attachment.module';
import { RoomModule } from '../room/room.module';
import { UserModule } from '../user/user.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([LeaseApplication]),
    ProcessTraceModule,
    AttachmentModule,
    RoomModule,
    UserModule,
  ],
  controllers: [LeaseApplicationController],
  providers: [LeaseApplicationService],
  exports: [LeaseApplicationService],
})
export class LeaseApplicationModule {}
