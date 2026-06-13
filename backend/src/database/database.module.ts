import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { join } from 'path';
import { User } from './entities/user.entity';
import { MakeUpApplication } from './entities/makeup-application.entity';
import { Attachment } from './entities/attachment.entity';
import { ProcessRecord } from './entities/process-record.entity';
import { AuditLog } from './entities/audit-log.entity';
import { ExceptionRecord } from './entities/exception-record.entity';
import { Statistic } from './entities/statistic.entity';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'better-sqlite3',
      database: join(process.cwd(), 'data', 'k12.db'),
      entities: [
        User,
        MakeUpApplication,
        Attachment,
        ProcessRecord,
        AuditLog,
        ExceptionRecord,
        Statistic,
      ],
      synchronize: true,
      autoLoadEntities: true,
      logging: false,
    }),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
