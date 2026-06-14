import { IsArray, IsString, IsOptional } from 'class-validator';

export class BatchAuditDto {
  @IsArray()
  recordIds: number[];

  @IsString()
  @IsOptional()
  note?: string;
}
