import { IsArray, IsString, IsOptional, IsEnum } from 'class-validator';
import { HarvestStatus } from '../../../entities';

export class BatchChangeStatusDto {
  @IsArray()
  recordIds: number[];

  @IsEnum(HarvestStatus)
  targetStatus: HarvestStatus;

  @IsString()
  @IsOptional()
  remark?: string;
}
