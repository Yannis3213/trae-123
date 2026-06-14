import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsInt,
  IsString,
  IsBoolean,
  IsNumber,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ApplicationStatus } from '../../../database/entities/makeup-application.entity';

export class ChangeStatusDto {
  @ApiProperty({ description: '目标状态', enum: ApplicationStatus })
  @IsEnum(ApplicationStatus)
  @IsNotEmpty()
  status: ApplicationStatus;

  @ApiProperty({ description: '操作人ID' })
  @IsInt()
  @IsNotEmpty()
  operatorId: number;

  @ApiProperty({ description: '提交时的当前版本号，用于乐观锁冲突检测' })
  @IsNumber()
  @IsNotEmpty()
  version: number;

  @ApiProperty({ description: '操作动作描述', required: false })
  @IsOptional()
  @IsString()
  action?: string;

  @ApiProperty({ description: '备注', required: false })
  @IsOptional()
  @IsString()
  remark?: string;

  @ApiProperty({ description: '证据材料', required: false })
  @IsOptional()
  @IsString()
  evidence?: string;

  @ApiProperty({ description: '班主任ID', required: false })
  @IsOptional()
  @IsInt()
  assigneeId?: number;

  @ApiProperty({ description: '校长ID', required: false })
  @IsOptional()
  @IsInt()
  verifierId?: number;

  @ApiProperty({ description: '是否材料齐全', required: false })
  @IsOptional()
  @IsBoolean()
  materialComplete?: boolean;

  @ApiProperty({ description: '是否有附件', required: false })
  @IsOptional()
  @IsBoolean()
  hasAttachment?: boolean;

  @ApiProperty({ description: '家长是否确认，用于状态流转时校验', required: false })
  @IsOptional()
  @IsBoolean()
  parentConfirm?: boolean;

  @ApiProperty({ description: '课时核销数量', required: false })
  @IsOptional()
  @IsNumber()
  hoursUsed?: number;

  @ApiProperty({ description: '请假证明材料描述，用于必填证据校验', required: false })
  @IsOptional()
  @IsString()
  leaveProof?: string;

  @ApiProperty({ description: '补课完成凭证', required: false })
  @IsOptional()
  @IsString()
  makeUpProof?: string;

  @ApiProperty({ description: '异常类别（material/permission/time/status）', required: false })
  @IsOptional()
  @IsString()
  exceptionType?: string;
}
