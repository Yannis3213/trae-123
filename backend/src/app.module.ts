import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { UserModule } from './user/user.module';
import { LeaseApplicationModule } from './lease-application/lease-application.module';
import { ProcessTraceModule } from './process-trace/process-trace.module';
import { AttachmentModule } from './attachment/attachment.module';
import { RoomModule } from './room/room.module';
import { SeedModule } from './seed/seed.module';
import { User } from './entities/user.entity';
import { LeaseApplication } from './entities/lease-application.entity';
import { ProcessTrace } from './entities/process-trace.entity';
import { Attachment } from './entities/attachment.entity';
import { Room } from './entities/room.entity';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    TypeOrmModule.forRoot({
      type: 'sqljs',
      location: 'lease-app.db',
      autoSave: true,
      entities: [User, LeaseApplication, ProcessTrace, Attachment, Room],
      synchronize: true,
    }),
    AuthModule,
    UserModule,
    LeaseApplicationModule,
    ProcessTraceModule,
    AttachmentModule,
    RoomModule,
    SeedModule,
  ],
})
export class AppModule {}
