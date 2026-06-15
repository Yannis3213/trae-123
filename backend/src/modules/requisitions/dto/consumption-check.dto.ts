import { IsString, IsNotEmpty, IsNumber, IsOptional, IsEnum } from 'class-validator';
import { CheckResult } from '../../../entities/consumption-check.entity';

export class ConsumptionCheckDto {
  @IsString()
  @IsNotEmpty({ message: '核对日期不能为空' })
  checkDate: string;

  @IsNumber()
  @IsNotEmpty({ message: '实际消耗不能为空' })
  actualConsumption: number;

  @IsNumber()
  @IsNotEmpty({ message: '理论消耗不能为空' })
  theoreticalConsumption: number;

  @IsNumber()
  @IsNotEmpty({ message: '差异不能为空' })
  difference: number;

  @IsString()
  @IsNotEmpty({ message: '核对人不能为空' })
  checkOperator: string;

  @IsEnum(CheckResult, { message: '核对结果不正确' })
  @IsNotEmpty({ message: '核对结果不能为空' })
  checkResult: CheckResult;

  @IsString()
  @IsOptional()
  remark?: string;

  @IsString()
  @IsOptional()
  attachmentUrl?: string;
}
