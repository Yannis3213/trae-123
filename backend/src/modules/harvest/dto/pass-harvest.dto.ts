import { IsArray, IsString, IsOptional, IsNotEmpty, IsInt } from 'class-validator';

export class PassHarvestDto {
  @IsArray()
  @IsNotEmpty()
  evidenceIds: number[];

  @IsString()
  @IsOptional()
  remark?: string;

  @IsInt()
  @IsOptional()
  version?: number;
}
