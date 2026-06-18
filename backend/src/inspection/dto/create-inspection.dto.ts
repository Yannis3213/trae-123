import { IsDateString, IsNotEmpty, IsOptional, IsString, IsArray, IsNumber, IsEnum } from 'class-validator';
import { SourceModule } from '../../entities/inspection-order.entity';

export class CreateInspectionDto {
  @IsDateString()
  @IsNotEmpty()
  inspectionDate: string;

  @IsString()
  @IsNotEmpty()
  warehouseName: string;

  @IsString()
  @IsNotEmpty()
  temperatureZone: string;

  @IsNumber()
  @IsNotEmpty()
  targetTemperature: number;

  @IsNumber()
  @IsOptional()
  actualTemperature?: number;

  @IsString()
  @IsOptional()
  abnormalReason?: string;

  @IsArray()
  @IsOptional()
  evidenceUrls?: string[];

  @IsEnum(SourceModule)
  @IsNotEmpty()
  sourceModule: SourceModule;
}
