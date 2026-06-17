import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsArray,
  IsBoolean,
} from 'class-validator';
import { Priority, CertificateStatus, Role, ProcessingResult } from '../types';

export class CreateCertificateDto {
  @IsString()
  @IsNotEmpty()
  studentName: string;

  @IsString()
  @IsNotEmpty()
  idCardNo: string;

  @IsString()
  @IsNotEmpty()
  certificateType: string;

  @IsString()
  @IsNotEmpty()
  certificateLevel: string;

  @IsString()
  @IsNotEmpty()
  applyDate: string;

  @IsString()
  @IsNotEmpty()
  deadline: string;

  @IsEnum(['高', '中', '低'])
  @IsOptional()
  priority?: Priority;

  @IsString()
  @IsNotEmpty()
  responsiblePerson: string;

  @IsString()
  @IsOptional()
  exceptionTag?: string;

  @IsArray()
  @IsOptional()
  attachments?: { name: string; url: string; uploadedBy: string; uploadedAt: string }[];

  @IsBoolean()
  @IsOptional()
  isMonthEndQueue?: boolean;
}

export class ProcessCertificateDto {
  @IsString()
  @IsNotEmpty()
  operator: string;

  @IsEnum(['招生顾问', '教务主管', '校务负责人'])
  operatorRole: Role;

  @IsEnum(['待签收', '异常回传', '签收完成', '顺利办结', '缺料', '超时', '退回补正', '状态冲突'])
  targetStatus: CertificateStatus;

  @IsEnum(['顺利办结', '缺料', '退回补正', '状态冲突'])
  @IsOptional()
  processingResult?: ProcessingResult;

  @IsString()
  @IsOptional()
  processingNote?: string;

  @IsString()
  @IsOptional()
  returnReason?: string;

  @IsString()
  @IsOptional()
  auditRemark?: string;

  @IsString()
  @IsOptional()
  nextHandler?: string;

  @IsEnum(['招生顾问', '教务主管', '校务负责人'])
  @IsOptional()
  nextHandlerRole?: Role;

  @IsArray()
  @IsOptional()
  newAttachments?: { name: string; url: string; uploadedBy: string; uploadedAt: string }[];
}

export class UpdateWarningDto {
  @IsEnum(['红色预警', '橙色预警', '黄色预警', '无'])
  warningLevel: string;
}
