import { IsOptional, IsEnum, IsInt, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import {
  ApplicationStatus,
  ApplicationPriority,
} from '../../../database/entities/makeup-application.entity';

export class QueryApplicationsDto {
  @ApiProperty({ description: '状态', enum: ApplicationStatus, required: false })
  @IsOptional()
  @IsEnum(ApplicationStatus)
  status?: ApplicationStatus;

  @ApiProperty({ description: '优先级', enum: ApplicationPriority, required: false })
  @IsOptional()
  @IsEnum(ApplicationPriority)
  priority?: ApplicationPriority;

  @ApiProperty({ description: '年级（模糊查询）', required: false })
  @IsOptional()
  @IsString()
  grade?: string;

  @ApiProperty({ description: '学生姓名（模糊查询）', required: false })
  @IsOptional()
  @IsString()
  studentName?: string;

  @ApiProperty({ description: '课程类型（模糊查询）', required: false })
  @IsOptional()
  @IsString()
  courseType?: string;

  @ApiProperty({ description: '创建人ID', required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  creatorId?: number;

  @ApiProperty({ description: '指派人ID（班主任）', required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  assigneeId?: number;

  @ApiProperty({ description: '审核人ID（校长）', required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  verifierId?: number;

  @ApiProperty({ description: '页码', required: false, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiProperty({ description: '每页数量', required: false, default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;
}
