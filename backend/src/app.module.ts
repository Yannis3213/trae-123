import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { config } from 'dotenv';
import * as path from 'path';
import {
  User,
  HarvestRecord,
  Attachment,
  ProcessingLog,
  AuditNote,
  ExceptionReason,
  ImportBatch,
  ImportRecord,
} from './entities';
import { AuthModule } from './modules/auth/auth.module';
import { UserModule } from './modules/user/user.module';
import { HarvestModule } from './modules/harvest/harvest.module';
import { BatchModule } from './modules/batch/batch.module';

config();

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'better-sqlite3',
      database: path.resolve(process.cwd(), process.env.DB_PATH || 'data/harvest.db'),
      entities: [
        User,
        HarvestRecord,
        Attachment,
        ProcessingLog,
        AuditNote,
        ExceptionReason,
        ImportBatch,
        ImportRecord,
      ],
      synchronize: true,
    }),
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET || 'harvest-secret-key-2024',
      signOptions: { expiresIn: '24h' },
    }),
    AuthModule,
    UserModule,
    HarvestModule,
    BatchModule,
  ],
})
export class AppModule {}
