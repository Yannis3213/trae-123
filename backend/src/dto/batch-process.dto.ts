import { IsArray, IsString, IsOptional, IsNotEmpty } from 'class-validator';

export class BatchProcessDto {
  @IsArray()
  @IsNotEmpty()
  leaseIds: string[];

  @IsString()
  @IsNotEmpty()
  targetStatus: string;

  @IsString()
  @IsOptional()
  remark?: string;
}
