import { IsOptional, IsInt } from 'class-validator';

export class AcceptHarvestDto {
  @IsInt()
  @IsOptional()
  version?: number;
}
