import { IsNotEmpty, IsOptional, IsString, IsEnum } from 'class-validator';
import { InspectionStatus, SourceModule } from '../../entities/inspection-order.entity';

export class UpdateStatusDto {
  @IsEnum(InspectionStatus)
  @IsNotEmpty()
  status: InspectionStatus;

  @IsString()
  @IsOptional()
  remark?: string;

  @IsString()
  @IsOptional()
  evidenceUrl?: string;

  @IsString()
  @IsOptional()
  abnormalReason?: string;

  @IsEnum(SourceModule)
  @IsNotEmpty()
  sourceModule: SourceModule;
}
