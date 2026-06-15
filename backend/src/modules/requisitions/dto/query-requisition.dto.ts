import { IsOptional, IsString, IsNumber, IsEnum, IsInt, Min, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { RequisitionStatus, WarningLevel } from '../../../entities/feed-requisition.entity';

export class QueryRequisitionDto {
  @IsOptional()
  @IsString()
  keyword?: string;

  @IsOptional()
  @IsEnum(RequisitionStatus, { message: '状态不正确' })
  status?: RequisitionStatus;

  @IsOptional()
  @IsEnum(WarningLevel, { message: '预警等级不正确' })
  warningLevel?: WarningLevel;

  @IsOptional()
  @IsString()
  responsiblePerson?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  pendingArchive?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number = 10;
}
