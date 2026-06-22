import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { Attachment } from '../entities/attachment.entity';

@Injectable()
export class AttachmentService {
  constructor(
    @InjectRepository(Attachment)
    private attachmentRepository: Repository<Attachment>,
  ) {}

  async create(attachmentData: {
    leaseApplicationId: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    uploadedBy: string;
  }): Promise<Attachment> {
    const attachment = this.attachmentRepository.create({
      id: uuidv4(),
      ...attachmentData,
    });
    return this.attachmentRepository.save(attachment);
  }

  async findByLeaseId(leaseId: string): Promise<Attachment[]> {
    return this.attachmentRepository.find({
      where: { leaseApplicationId: leaseId },
      order: { uploadedAt: 'ASC' },
    });
  }

  async findByIds(ids: string[]): Promise<Attachment[]> {
    return this.attachmentRepository.findByIds(ids);
  }
}
