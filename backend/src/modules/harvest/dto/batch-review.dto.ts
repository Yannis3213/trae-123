import { IsArray, IsNotEmpty, IsString, IsOptional } from 'class-validator';

export class BatchReviewDto {
  @IsArray()
  @IsNotEmpty()
  recordIds: number[];

  @IsString()
  @IsOptional()
  remark?: string;
}
