import { IsString, IsNotEmpty, IsNumber, IsOptional, IsEnum } from 'class-validator';
import { WarningLevel } from '../../../entities/feed-requisition.entity';

export class CreateRequisitionDto {
  @IsString()
  @IsNotEmpty({ message: '领用单号不能为空' })
  requisitionNo: string;

  @IsString()
  @IsNotEmpty({ message: '饲料类型不能为空' })
  feedType: string;

  @IsNumber()
  @IsNotEmpty({ message: '数量不能为空' })
  quantity: number;

  @IsString()
  @IsNotEmpty({ message: '单位不能为空' })
  unit: string;

  @IsString()
  @IsNotEmpty({ message: '责任人不能为空' })
  responsiblePerson: string;

  @IsString()
  @IsNotEmpty({ message: '截止日期不能为空' })
  deadline: string;

  @IsEnum(WarningLevel, { message: '预警等级不正确' })
  @IsOptional()
  warningLevel?: WarningLevel;

  @IsString()
  @IsOptional()
  remark?: string;
}
