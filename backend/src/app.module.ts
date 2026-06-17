import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CertificateApplication } from './entities/certificate-application.entity';
import { AuditTrail } from './entities/audit-trail.entity';
import { User } from './entities/user.entity';
import { CertificateService } from './services/certificate.service';
import { CertificateController } from './controllers/certificate.controller';
import { AuthController } from './controllers/auth.controller';
import { join } from 'path';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'better-sqlite3',
      database: join(__dirname, '..', 'data', 'zqzl-certificate.db'),
      entities: [CertificateApplication, AuditTrail, User],
      synchronize: true,
      logging: false,
    }),
    TypeOrmModule.forFeature([CertificateApplication, AuditTrail, User]),
  ],
  controllers: [CertificateController, AuthController],
  providers: [CertificateService],
})
export class AppModule {}
