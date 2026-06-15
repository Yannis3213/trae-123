import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import * as path from 'path';
import { AuthModule } from './auth/auth.module';
import { InvitationModule } from './controllers/invitation.module';
import { User } from './entities/user.entity';
import { MediaInvitation } from './entities/media-invitation.entity';
import { Attachment } from './entities/attachment.entity';
import { ProcessingRecord } from './entities/processing-record.entity';
import { AuditLog } from './entities/audit-log.entity';
import { ExceptionReason } from './entities/exception-reason.entity';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'sqlite',
      database: path.resolve(process.cwd(), 'data', 'media-invitation.db'),
      entities: [
        User,
        MediaInvitation,
        Attachment,
        ProcessingRecord,
        AuditLog,
        ExceptionReason,
      ],
      synchronize: true,
      logging: false,
    }),
    AuthModule,
    InvitationModule,
  ],
})
export class AppModule {}
