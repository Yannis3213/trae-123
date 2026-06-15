import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsInt,
  IsArray,
  IsBoolean,
  ValidateNested,
  IsObject,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ImportBatchSource } from '../../common/enums/import-batch-source.enum';
import { Priority } from '../../common/enums/priority.enum';

export class ImportDataItemDto {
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
  @IsString()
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
}

export class CreateImportBatchDto {
  @IsString()
  @IsNotEmpty()
  batchNo: string;

  @IsOptional()
  @IsEnum(ImportBatchSource)
  source?: ImportBatchSource;

  @IsOptional()
  @IsString()
  fileName?: string;

  @IsOptional()
  @IsString()
  remark?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ImportDataItemDto)
  items: ImportDataItemDto[];

  @IsOptional()
  @IsBoolean()
  confirmOverride?: boolean;
}

export class ConfirmImportDto {
  @IsBoolean()
  @IsNotEmpty()
  confirmOverride: boolean;

  @IsOptional()
  @IsArray()
  overrideIds?: number[];

  @IsOptional()
  @IsArray()
  skipIds?: number[];
}

export class RetryBatchDto {
  @IsOptional()
  @IsArray()
  itemIds?: number[];
}
