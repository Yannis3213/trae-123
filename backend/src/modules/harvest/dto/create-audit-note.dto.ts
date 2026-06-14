import { IsString, IsNotEmpty } from 'class-validator';

export class CreateAuditNoteDto {
  @IsString()
  @IsNotEmpty()
  note: string;
}
