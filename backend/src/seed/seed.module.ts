import { Module } from '@nestjs/common';
import { SeedService } from './seed.service';
import { UserModule } from '../user/user.module';
import { RoomModule } from '../room/room.module';
import { ProcessTraceModule } from '../process-trace/process-trace.module';
import { AttachmentModule } from '../attachment/attachment.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LeaseApplication } from '../entities/lease-application.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([LeaseApplication]),
    UserModule,
    RoomModule,
    ProcessTraceModule,
    AttachmentModule,
  ],
  providers: [SeedService],
})
export class SeedModule {}
