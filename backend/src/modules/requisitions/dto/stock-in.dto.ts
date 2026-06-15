import { IsString, IsNotEmpty, IsNumber, IsOptional } from 'class-validator';

export class StockInDto {
  @IsString()
  @IsNotEmpty({ message: '入库单号不能为空' })
  stockInNo: string;

  @IsString()
  @IsNotEmpty({ message: '供应商不能为空' })
  supplier: string;

  @IsString()
  @IsNotEmpty({ message: '批次号不能为空' })
  batchNo: string;

  @IsNumber()
  @IsNotEmpty({ message: '数量不能为空' })
  quantity: number;

  @IsString()
  @IsNotEmpty({ message: '单位不能为空' })
  unit: string;

  @IsString()
  @IsNotEmpty({ message: '入库日期不能为空' })
  stockInDate: string;

  @IsString()
  @IsNotEmpty({ message: '操作人不能为空' })
  operator: string;

  @IsString()
  @IsOptional()
  attachmentUrl?: string;
}
