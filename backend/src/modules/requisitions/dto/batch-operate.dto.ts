import { IsArray, IsNotEmpty, IsString, IsOptional } from 'class-validator';

export class BatchOperateDto {
  @IsArray()
  @IsNotEmpty({ message: '领用单ID列表不能为空' })
  ids: number[];

  @IsString()
  @IsOptional()
  remark?: string;
}
