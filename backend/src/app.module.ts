import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import configuration from './config/configuration';
import { CourseOrderModule } from './modules/course-order/course-order.module';
import { User } from './entities/user.entity';
import { CourseOrder } from './entities/course-order.entity';
import { CourseBooking } from './entities/course-booking.entity';
import { CourseVerification } from './entities/course-verification.entity';
import { TrainingFeedback } from './entities/training-feedback.entity';
import { AuditLog } from './entities/audit-log.entity';
import { SeedService } from './seed/seed.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    TypeOrmModule.forRootAsync({
      useFactory: (configService: ConfigService) => ({
        ...configService.get('database'),
        entities: [
          User,
          CourseOrder,
          CourseBooking,
          CourseVerification,
          TrainingFeedback,
          AuditLog,
        ],
        autoLoadEntities: false,
      }),
      inject: [ConfigService],
    }),
    TypeOrmModule.forFeature([
      User,
      CourseOrder,
      CourseBooking,
      CourseVerification,
      TrainingFeedback,
      AuditLog,
    ]),
    CourseOrderModule,
  ],
  providers: [SeedService],
})
export class AppModule {}
