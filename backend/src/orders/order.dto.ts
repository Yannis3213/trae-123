import { IsString, IsNotEmpty, IsOptional, IsUUID, IsEnum, IsArray, IsNumber, ValidateNested, IsObject, IsBoolean } from 'class-validator';
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { OrderStatus, WarningLevel, OrderStage } from './order.entity';
import { EvidenceType } from './evidence.entity';

export class CreateOrderDto {
  @ApiProperty({ example: '2026-K-1001' })
  @IsString()
  @IsNotEmpty()
  orderNo: string;

  @ApiProperty({ example: '关于理赔流程第3条条款解释修正' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({ example: '客户来电投诉理赔流程与知识库描述不符，需修正第3条款...' })
  @IsString()
  @IsNotEmpty()
  content: string;

  @ApiProperty({ example: '理赔管理', required: false })
  @IsOptional()
  @IsString()
  knowledgeCategory?: string;

  @ApiProperty({ example: 'WARNING', required: false, enum: ['NORMAL', 'WARNING', 'DANGER'] })
  @IsOptional()
  @IsEnum(['NORMAL', 'WARNING', 'DANGER'])
  warningLevel?: WarningLevel;

  @ApiProperty({ example: '2026-06-30', required: false })
  @IsOptional()
  @IsString()
  deadline?: string;

  @ApiProperty({ example: '用户 UUID - 下一处理人（质检主管）', required: false })
  @IsOptional()
  @IsUUID()
  nextHandlerId?: string;

  @ApiProperty({ example: '用户 UUID - 责任人', required: false })
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  anomalyNote?: string;

  @ApiProperty({ type: () => [CreateEvidenceDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateEvidenceDto)
  evidences?: CreateEvidenceDto[];
}

export class CreateEvidenceDto {
  @ApiProperty({ example: 'call_1001截图.png' })
  @IsString()
  @IsNotEmpty()
  fileName: string;

  @ApiProperty({ example: 'screenshot-xxxx.png' })
  @IsString()
  @IsNotEmpty()
  storedName: string;

  @ApiProperty({ example: 'SCREENSHOT', enum: ['SCREENSHOT', 'LOG', 'AUDIO', 'DOCUMENT', 'OTHER'] })
  @IsEnum(['SCREENSHOT', 'LOG', 'AUDIO', 'DOCUMENT', 'OTHER'])
  evidenceType: EvidenceType;

  @ApiProperty({ example: '通话录音对应截图', required: false })
  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateOrderDto extends PartialType(CreateOrderDto) {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  version?: number;
}

export class AdvanceOrderDto {
  @ApiProperty({ example: '审核备注：内容核实无误', required: false })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiProperty({ example: '下一处理人ID（复核归档时传客服经理）', required: false })
  @IsOptional()
  @IsUUID()
  nextHandlerId?: string;

  @ApiProperty({ example: 1, description: '乐观锁版本号，用于防止旧版本提交' })
  @IsNumber()
  version: number;

  @ApiProperty({ type: () => [CreateEvidenceDto], required: false, description: '补齐的证据' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateEvidenceDto)
  evidences?: CreateEvidenceDto[];

  @ApiProperty({ example: '异常说明：客户资料缺失一页，已补充', required: false })
  @IsOptional()
  @IsString()
  anomalyNote?: string;
}

export class BatchAdvanceDto {
  @ApiProperty({ type: () => [BatchAdvanceItem] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BatchAdvanceItem)
  items: BatchAdvanceItem[];

  @ApiProperty({ example: '统一备注：6月批次核查', required: false })
  @IsOptional()
  @IsString()
  unifiedNote?: string;
}

export class BatchAdvanceItem {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty({ description: '每条的乐观锁版本' })
  @IsNumber()
  version: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  nextHandlerId?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateEvidenceDto)
  evidences?: CreateEvidenceDto[];
}

export class QueryOrderDto {
  @IsOptional()
  @IsString()
  keyword?: string;

  @IsOptional()
  @IsEnum(['PENDING_AUDIT', 'AUDIT_PASSED', 'SYNCED', 'ALL'])
  status?: OrderStatus | 'ALL';

  @IsOptional()
  @IsEnum(['REGISTER', 'VERIFY', 'ARCHIVE', 'ALL'])
  stage?: OrderStage | 'ALL';

  @IsOptional()
  @IsEnum(['NORMAL', 'WARNING', 'DANGER', 'ALL'])
  warningLevel?: WarningLevel | 'ALL';

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @IsUUID()
  nextHandlerId?: string;

  @IsOptional()
  @IsBoolean()
  mine?: boolean;

  @IsOptional()
  @IsNumber()
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  pageSize?: number = 20;
}
