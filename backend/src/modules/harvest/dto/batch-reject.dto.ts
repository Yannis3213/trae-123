import { IsArray, IsNotEmpty, IsEnum, IsString, IsOptional } from 'class-validator';
import { ExceptionType } from '../../../entities';

export class BatchRejectDto {
  @IsArray()
  @IsNotEmpty()
  recordIds: number[];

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
