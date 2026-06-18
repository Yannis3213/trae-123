import { IsNotEmpty, IsOptional, IsString, IsBoolean, IsEnum } from 'class-validator';
import { SourceModule } from '../../entities/inspection-order.entity';

export class UpdateMatchingDto {
  @IsBoolean()
  @IsNotEmpty()
  matched: boolean;

  @IsEnum(SourceModule)
  @IsNotEmpty()
  sourceModule: SourceModule;

  @IsString()
  @IsOptional()
  evidenceUrl?: string;

  @IsString()
  @IsOptional()
  abnormalReason?: string;
}
