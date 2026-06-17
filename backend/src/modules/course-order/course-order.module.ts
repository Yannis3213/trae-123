import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CourseOrder } from '../../entities/course-order.entity';
import { CourseBooking } from '../../entities/course-booking.entity';
import { CourseVerification } from '../../entities/course-verification.entity';
import { TrainingFeedback } from '../../entities/training-feedback.entity';
import { AuditLog } from '../../entities/audit-log.entity';
import { User } from '../../entities/user.entity';
import { CourseOrderService } from './course-order.service';
import { CourseOrderController } from './course-order.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CourseOrder,
      CourseBooking,
      CourseVerification,
      TrainingFeedback,
      AuditLog,
      User,
    ]),
  ],
  providers: [CourseOrderService],
  controllers: [CourseOrderController],
  exports: [CourseOrderService],
})
export class CourseOrderModule {}
