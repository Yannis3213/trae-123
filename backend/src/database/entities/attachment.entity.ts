import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { MakeUpApplication } from './makeup-application.entity';

@Entity('attachments')
export class Attachment {
  @ApiProperty({ description: '附件ID' })
  @PrimaryGeneratedColumn()
  id: number;

  @ApiProperty({ description: '申请ID' })
  @Column()
  applicationId: number;

  @ManyToOne(
    () => MakeUpApplication,
    (app) => app.attachments,
    { onDelete: 'CASCADE' },
  )
  @JoinColumn({ name: 'applicationId' })
  application: MakeUpApplication;

  @ApiProperty({ description: '文件名' })
  @Column()
  fileName: string;

  @ApiProperty({ description: '文件类型' })
  @Column()
  fileType: string;

  @ApiProperty({ description: '文件大小（字节）' })
  @Column()
  fileSize: number;

  @ApiProperty({ description: '上传人' })
  @Column()
  uploadedBy: string;

  @ApiProperty({ description: '上传时间' })
  @Column({ type: 'datetime' })
  uploadedAt: Date;

  @ApiProperty({ description: '备注' })
  @Column({ type: 'text', nullable: true })
  remark: string;
}
