import { IsString, IsOptional, IsBoolean, IsNotEmpty } from 'class-validator';

export class VerifyDto {
  @IsBoolean()
  @IsNotEmpty({ message: '核验结果不能为空' })
  passed: boolean;

  @IsString()
  @IsOptional()
  remark?: string;
}
