import { IsArray, IsString, IsOptional, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

class ImportItemDto {
  @IsString()
  recordNo?: string;

  @IsString()
  title: string;

  @IsString()
  cropType: string;

  @IsString()
  quantity: string;

  @IsString()
  unit: string;

  @IsString()
  harvestDate: string;

  @IsString()
  fieldLocation: string;

  @IsString()
  @IsOptional()
  remark?: string;
}

export class BatchImportDto {
  @IsString()
  source: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ImportItemDto)
  items: ImportItemDto[];

  @IsString()
  @IsOptional()
  remark?: string;
}
