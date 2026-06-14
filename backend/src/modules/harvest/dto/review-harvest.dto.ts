import { IsString, IsOptional } from 'class-validator';

export class ReviewHarvestDto {
  @IsString()
  @IsOptional()
  remark?: string;
}
