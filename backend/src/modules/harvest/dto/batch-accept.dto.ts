import { IsArray, IsNotEmpty } from 'class-validator';

export class BatchAcceptDto {
  @IsArray()
  @IsNotEmpty()
  recordIds: number[];
}
