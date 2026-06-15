import { IsString, IsOptional } from 'class-validator';

export class ArchiveDto {
  @IsString()
  @IsOptional()
  remark?: string;
}
