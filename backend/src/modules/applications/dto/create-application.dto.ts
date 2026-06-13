import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsBoolean,
  IsInt,
  IsDateString,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ApplicationPriority } from '../../../database/entities/makeup-application.entity';

export class CreateApplicationDto {
  @ApiProperty({ description: '学生姓名' })
  @IsString()
  @IsNotEmpty()
  studentName: string;

  @ApiProperty({ description: '年级' })
  @IsString()
  @IsNotEmpty()
  grade: string;

  @ApiProperty({ description: '课程类型' })
  @IsString()
  @IsNotEmpty()
  courseType: string;

  @ApiProperty({ description: '原上课日期' })
  @IsDateString()
  originalDate: string;

  @ApiProperty({ description: '补课日期' })
  @IsDateString()
  makeUpDate: string;

  @ApiProperty({ description: '开始时间' })
  @IsString()
  @IsNotEmpty()
  startTime: string;

  @ApiProperty({ description: '结束时间' })
  @IsString()
  @IsNotEmpty()
  endTime: string;

  @ApiProperty({ description: '申请原因' })
  @IsString()
  @IsNotEmpty()
  reason: string;

  @ApiProperty({ description: '优先级', enum: ApplicationPriority, required: false })
  @IsOptional()
  @IsEnum(ApplicationPriority)
  priority?: ApplicationPriority;

  @ApiProperty({ description: '截止日期', required: false })
  @IsOptional()
  @IsDateString()
  deadline?: string;

  @ApiProperty({ description: '班主任ID', required: false })
  @IsOptional()
  @IsInt()
  assigneeId?: number;

  @ApiProperty({ description: '教务老师ID', required: false })
  @IsOptional()
  @IsInt()
  creatorId?: number;

  @ApiProperty({ description: '校长ID', required: false })
  @IsOptional()
  @IsInt()
  verifierId?: number;

  @ApiProperty({ description: '是否材料齐全', required: false })
  @IsOptional()
  @IsBoolean()
  materialComplete?: boolean;

  @ApiProperty({ description: '是否需要附件', required: false })
  @IsOptional()
  @IsBoolean()
  attachmentRequired?: boolean;

  @ApiProperty({ description: '是否有附件', required: false })
  @IsOptional()
  @IsBoolean()
  hasAttachment?: boolean;
}
