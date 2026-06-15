import { IsString, IsNumber, IsOptional, IsEnum } from 'class-validator';
import { WarningLevel } from '../../../entities/feed-requisition.entity';

export class UpdateRequisitionDto {
  @IsString()
  @IsOptional()
  feedType?: string;

  @IsNumber()
  @IsOptional()
  quantity?: number;

  @IsString()
  @IsOptional()
  unit?: string;

  @IsString()
  @IsOptional()
  responsiblePerson?: string;

  @IsString()
  @IsOptional()
  deadline?: string;

  @IsEnum(WarningLevel, { message: '预警等级不正确' })
  @IsOptional()
  warningLevel?: WarningLevel;

  @IsString()
  @IsOptional()
  remark?: string;
}
