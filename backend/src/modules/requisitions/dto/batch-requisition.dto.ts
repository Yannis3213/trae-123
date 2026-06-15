import { IsString, IsNotEmpty, IsNumber, IsOptional } from 'class-validator';

export class BatchRequisitionDto {
  @IsString()
  @IsNotEmpty({ message: '批次号不能为空' })
  batchNo: string;

  @IsString()
  @IsNotEmpty({ message: '栏舍不能为空' })
  pens: string;

  @IsNumber()
  @IsNotEmpty({ message: '数量不能为空' })
  quantity: number;

  @IsString()
  @IsNotEmpty({ message: '单位不能为空' })
  unit: string;

  @IsString()
  @IsNotEmpty({ message: '操作人不能为空' })
  operator: string;

  @IsString()
  @IsNotEmpty({ message: '领用日期不能为空' })
  requisitionDate: string;

  @IsString()
  @IsOptional()
  attachmentUrl?: string;
}
