import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsInt,
  IsDateString,
  IsOptional,
  IsArray,
  ValidateNested,
  IsIn,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

const ALLOWED_FILE_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/jpg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
];

export class AttachmentMetaDto {
  @IsString()
  @IsNotEmpty()
  fileName: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(ALLOWED_FILE_TYPES)
  fileType: string;

  @IsNumber()
  @Min(1)
  @Max(20 * 1024 * 1024)
  fileSize: number;
}

export class CreateLeaseDto {
  @IsString()
  @IsNotEmpty()
  tenantName: string;

  @IsString()
  @IsNotEmpty()
  idCardNo: string;

  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsString()
  @IsNotEmpty()
  roomNo: string;

  @IsString()
  @IsNotEmpty()
  roomType: string;

  @IsNumber()
  @IsNotEmpty()
  monthlyRent: number;

  @IsInt()
  @IsNotEmpty()
  leaseMonths: number;

  @IsDateString()
  @IsNotEmpty()
  startDate: string;

  @IsDateString()
  @IsNotEmpty()
  endDate: string;

  @IsString()
  @IsOptional()
  remark?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttachmentMetaDto)
  @IsOptional()
  attachments?: AttachmentMetaDto[];
}
