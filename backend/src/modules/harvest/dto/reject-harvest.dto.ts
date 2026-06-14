import { IsEnum, IsString, IsNotEmpty, IsOptional } from 'class-validator';
import { ExceptionType } from '../../../entities';

export class RejectHarvestDto {
  @IsEnum(ExceptionType)
  @IsNotEmpty()
  exceptionType: ExceptionType;

  @IsString()
  @IsNotEmpty()
  reason: string;

  @IsString()
  @IsOptional()
  remark?: string;
}
