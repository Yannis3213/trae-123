import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class ResubmitHarvestDto {
  @IsString()
  @IsOptional()
  remark?: string;
}
