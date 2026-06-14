import { IsEnum, IsString, IsNotEmpty, IsOptional, IsInt } from 'class-validator';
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

  @IsInt()
  @IsOptional()
  version?: number;
}
