import { IsString, IsOptional, IsNumber, IsNotEmpty } from 'class-validator';

export class UpdateHarvestDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  cropType?: string;

  @IsNumber()
  @IsOptional()
  quantity?: number;

  @IsString()
  @IsOptional()
  unit?: string;

  @IsString()
  @IsOptional()
  harvestDate?: string;

  @IsString()
  @IsOptional()
  fieldLocation?: string;

  @IsString()
  @IsOptional()
  remark?: string;

  @IsNumber()
  @IsNotEmpty()
  version: number;
}
