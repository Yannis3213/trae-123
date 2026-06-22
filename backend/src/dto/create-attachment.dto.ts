import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsUUID,
  IsOptional,
  IsIn,
  Min,
  Max,
} from 'class-validator';

const ALLOWED_FILE_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/jpg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
];

export class CreateAttachmentDto {
  @IsUUID()
  @IsNotEmpty()
  leaseApplicationId: string;

  @IsString()
  @IsNotEmpty()
  fileName: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(ALLOWED_FILE_TYPES, {
    message: `不支持的文件类型，允许: ${ALLOWED_FILE_TYPES.join(', ')}`,
  })
  fileType: string;

  @IsNumber()
  @Min(1)
  @Max(20 * 1024 * 1024, { message: '文件大小不能超过20MB' })
  fileSize: number;

  @IsString()
  @IsOptional()
  remark?: string;
}
