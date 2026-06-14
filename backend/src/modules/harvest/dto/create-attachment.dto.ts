import { IsString, IsNotEmpty, IsOptional, IsEnum, IsInt } from 'class-validator';
import { AttachmentCategory } from '../../../entities';

export class CreateAttachmentDto {
  @IsString()
  @IsNotEmpty()
  fileName: string;

  @IsString()
  @IsNotEmpty()
  fileType: string;

  @IsInt()
  @IsNotEmpty()
  fileSize: number;

  @IsString()
  @IsNotEmpty()
  fileUrl: string;

  @IsEnum(AttachmentCategory)
  @IsOptional()
  category?: AttachmentCategory;
}
