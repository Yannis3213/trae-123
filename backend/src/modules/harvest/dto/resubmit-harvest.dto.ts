import { IsString, IsOptional, IsInt } from 'class-validator';

export class ResubmitHarvestDto {
  @IsString()
  @IsOptional()
  remark?: string;

  @IsInt()
  @IsOptional()
  version?: number;
}
