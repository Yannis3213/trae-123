import {
  IsString,
  IsNotEmpty,
  IsUUID,
  IsObject,
  IsOptional,
  IsEnum,
  IsNumber,
} from 'class-validator';
import { ProcessStage } from '../constants/enums';

export class ProcessStageDto {
  @IsUUID()
  @IsNotEmpty()
  leaseId: string;

  @IsEnum(ProcessStage)
  @IsNotEmpty()
  stage: ProcessStage;

  @IsObject()
  @IsNotEmpty()
  data: Record<string, any>;

  @IsString()
  @IsOptional()
  remark?: string;

  @IsNumber()
  @IsOptional()
  version?: number;
}
