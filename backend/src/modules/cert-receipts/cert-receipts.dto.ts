import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsInt,
  IsArray,
  Min,
  Max,
  IsDateString,
  IsBoolean,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CertStatus } from '../../common/enums/cert-status.enum';
import { Priority } from '../../common/enums/priority.enum';
import { Source } from '../../common/enums/source.enum';

export class QueryCertReceiptsDto {
  @IsOptional()
  @IsEnum(CertStatus)
  status?: CertStatus;

  @IsOptional()
  @IsEnum(Priority)
  priority?: Priority;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  responsiblePersonId?: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  currentHandlerId?: number;

  @IsOptional()
  @IsString()
  exceptionTags?: string;

  @IsOptional()
  @IsDateString()
  deadlineStart?: string;

  @IsOptional()
  @IsDateString()
  deadlineEnd?: string;

  @IsOptional()
  @IsString()
  keyword?: string;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  importBatchId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  pageSize?: number = 10;
}

export class CreateCertReceiptDto {
  @IsString()
  @IsNotEmpty()
  receiptNo: string;

  @IsString()
  @IsNotEmpty()
  certType: string;

  @IsString()
  @IsNotEmpty()
  certName: string;

  @IsString()
  @IsNotEmpty()
  certNo: string;

  @IsString()
  @IsNotEmpty()
  recipientName: string;

  @IsString()
  @IsNotEmpty()
  recipientIdCard: string;

  @IsOptional()
  @IsString()
  recipientPhone?: string;

  @IsOptional()
  @IsString()
  receiveAddress?: string;

  @IsOptional()
  @IsEnum(Priority)
  priority?: Priority;

  @IsOptional()
  @IsDateString()
  deadline?: string;

  @IsOptional()
  @IsInt()
  responsiblePersonId?: number;

  @IsOptional()
  @IsInt()
  currentHandlerId?: number;

  @IsOptional()
  @IsArray()
  exceptionTags?: string[];

  @IsOptional()
  @IsEnum(Source)
  source?: Source;

  @IsOptional()
  @IsInt()
  importBatchId?: number;
}

export class UpdateStatusDto {
  @IsEnum(CertStatus)
  @IsNotEmpty()
  targetStatus: CertStatus;

  @IsInt()
  @IsNotEmpty()
  version: number;

  @IsOptional()
  @IsString()
  rejectReason?: string;

  @IsOptional()
  @IsArray()
  evidenceFiles?: string[];

  @IsOptional()
  @IsString()
  remark?: string;

  @IsOptional()
  @IsInt()
  currentHandlerId?: number;
}

export class BatchStatusItemDto {
  @IsInt()
  @IsNotEmpty()
  id: number;

  @IsEnum(CertStatus)
  @IsNotEmpty()
  targetStatus: CertStatus;

  @IsInt()
  @IsNotEmpty()
  version: number;

  @IsOptional()
  @IsString()
  rejectReason?: string;

  @IsOptional()
  @IsArray()
  evidenceFiles?: string[];

  @IsOptional()
  @IsString()
  remark?: string;

  @IsOptional()
  @IsInt()
  currentHandlerId?: number;
}

export class BatchStatusDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BatchStatusItemDto)
  items: BatchStatusItemDto[];

  @IsOptional()
  @IsBoolean()
  continueOnError?: boolean;
}

export class CreateAuditNoteDto {
  @IsString()
  @IsNotEmpty()
  action: string;

  @IsString()
  @IsNotEmpty()
  content: string;
}
