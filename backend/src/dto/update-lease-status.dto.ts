import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsArray,
  IsUUID,
  IsIn,
} from 'class-validator';

export class UpdateLeaseStatusDto {
  @IsUUID()
  @IsNotEmpty()
  leaseId: string;

  @IsString()
  @IsIn(['approve', 'reject', 'advance', 'sync'])
  @IsNotEmpty()
  action: string;

  @IsString()
  @IsOptional()
  remark?: string;

  @IsString()
  @IsOptional()
  rejectionReason?: string;

  @IsArray()
  @IsOptional()
  missingDocList?: string[];
}
