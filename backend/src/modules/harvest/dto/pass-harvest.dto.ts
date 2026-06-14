import { IsArray, IsString, IsOptional, IsNotEmpty } from 'class-validator';

export class PassHarvestDto {
  @IsArray()
  @IsNotEmpty()
  evidenceIds: number[];

  @IsString()
  @IsOptional()
  remark?: string;
}
