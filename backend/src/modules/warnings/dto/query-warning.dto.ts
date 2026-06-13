import { IsOptional, IsInt, IsEnum, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { ApplicationPriority } from '../../../database/entities/makeup-application.entity';
import { ExceptionCategory } from '../../../database/entities/exception-record.entity';

export class QueryWarningDto {
  @ApiProperty({ description: '班主任ID', required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  assigneeId?: number;

  @ApiProperty({ description: '创建人ID（教务）', required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  creatorId?: number;

  @ApiProperty({
    description: '优先级',
    required: false,
    enum: ApplicationPriority,
  })
  @IsOptional()
  @IsEnum(ApplicationPriority)
  priority?: ApplicationPriority;

  @ApiProperty({
    description: '异常类别',
    required: false,
    enum: ExceptionCategory,
  })
  @IsOptional()
  @IsEnum(ExceptionCategory)
  category?: ExceptionCategory;

  @ApiProperty({ description: '页码', required: false, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiProperty({ description: '每页数量', required: false, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;
}
