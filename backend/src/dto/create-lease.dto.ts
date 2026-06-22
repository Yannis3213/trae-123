import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsInt,
  IsDateString,
  IsOptional,
  IsArray,
} from 'class-validator';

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
  @IsOptional()
  attachmentIds?: string[];
}
