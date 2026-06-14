import { IsString, IsNotEmpty, IsNumber, IsOptional, IsEnum } from 'class-validator';
import { HarvestStatus } from '../../../entities';

export class CreateHarvestDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsNotEmpty()
  cropType: string;

  @IsNumber()
  @IsNotEmpty()
  quantity: number;

  @IsString()
  @IsNotEmpty()
  unit: string;

  @IsString()
  @IsNotEmpty()
  harvestDate: string;

  @IsString()
  @IsNotEmpty()
  fieldLocation: string;

  @IsString()
  @IsOptional()
  remark?: string;
}
