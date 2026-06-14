import { IsArray, IsNotEmpty, IsString, IsOptional } from 'class-validator';

export class BatchPassDto {
  @IsArray()
  @IsNotEmpty()
  recordIds: number[];

  @IsString()
  @IsOptional()
  remark?: string;
}
