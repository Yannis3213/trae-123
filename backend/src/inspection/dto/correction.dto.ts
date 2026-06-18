import { IsNotEmpty, IsOptional, IsString, IsArray } from 'class-validator';

export class CorrectionDto {
  @IsString()
  @IsNotEmpty()
  correctionNote: string;

  @IsArray()
  @IsOptional()
  evidenceUrls?: string[];

  @IsString()
  @IsOptional()
  abnormalReason?: string;
}
