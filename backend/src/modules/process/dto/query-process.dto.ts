import { IsOptional, IsInt, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class QueryProcessDto {
  @ApiProperty({ description: '申请ID', required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  applicationId?: number;

  @ApiProperty({ description: '操作人ID', required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  operatorId?: number;

  @ApiProperty({ description: '操作动作', required: false })
  @IsOptional()
  @IsString()
  action?: string;

  @ApiProperty({ description: '页码', required: false, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiProperty({ description: '每页数量', required: false, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;
}
