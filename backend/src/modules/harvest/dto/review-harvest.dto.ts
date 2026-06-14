import { IsString, IsOptional, IsInt } from 'class-validator';

export class ReviewHarvestDto {
  @IsString()
  @IsOptional()
  remark?: string;

  @IsInt()
  @IsOptional()
  version?: number;
}
