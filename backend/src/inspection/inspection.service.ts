import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InspectionOrder, InspectionStatus, WarningLevel, SourceModule } from '../entities/inspection-order.entity';
import { User, UserRole, UserTitle } from '../entities/user.entity';
import { ProcessingRecord } from '../entities/processing-record.entity';
import { Attachment } from '../entities/attachment.entity';
import { AuditNote } from '../entities/audit-note.entity';
import { CreateInspectionDto } from './dto/create-inspection.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { UpdateMatchingDto } from './dto/update-matching.dto';
import { CorrectionDto } from './dto/correction.dto';
import { InspectionOrderDetailDto, PermissionsDto, StatusActionDto } from './dto/inspection-order-detail.dto';

@Injectable()
export class InspectionService {
  constructor(
    @InjectRepository(InspectionOrder)
    private readonly inspectionOrderRepository: Repository<InspectionOrder>,
    @InjectRepository(ProcessingRecord)
    private readonly processingRecordRepository: Repository<ProcessingRecord>,
    @InjectRepository(Attachment)
    private readonly attachmentRepository: Repository<Attachment>,
    @InjectRepository(AuditNote)
    private readonly auditNoteRepository: Repository<AuditNote>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async findAll(role: UserRole, userId: string): Promise<InspectionOrder[]> {
    await this.updateWarningLevels();

    const query = this.inspectionOrderRepository
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.createdBy', 'createdBy')
      .leftJoinAndSelect('order.attachments', 'attachments')
      .leftJoinAndSelect('order.processingRecords', 'processingRecords')
      .leftJoinAndSelect('order.auditNotes', 'auditNotes')
      .orderBy('order.createdAt', 'DESC');

    if (role === UserRole.WAREHOUSE_KEEPER) {
      query.andWhere('(order.createdById = :userId AND order.status IN (:...statuses))', {
        userId,
        statuses: [InspectionStatus.PENDING_REVIEW, InspectionStatus.NEEDS_CORRECTION],
      });
    } else if (role === UserRole.TEMPERATURE_SUPERVISOR) {
      query.andWhere('order.status IN (:...statuses)', {
        statuses: [InspectionStatus.PENDING_REVIEW, InspectionStatus.NEEDS_CORRECTION, InspectionStatus.REVIEW_PASSED],
      });
    } else if (role === UserRole.WAREHOUSE_MANAGER) {
      query.andWhere('order.status IN (:...statuses)', {
        statuses: [InspectionStatus.REVIEW_PASSED, InspectionStatus.SYNCED],
      });
    }

    const orders = await query.getMany();
    for (const o of orders) {
      if (o.processingRecords) {
        o.processingRecords.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      }
      if (o.auditNotes) {
        o.auditNotes.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      }
      if (o.attachments) {
        o.attachments.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      }
    }
    return orders;
  }

  async getMyQueue(role: UserRole, userId: string): Promise<{ pending: InspectionOrder[]; inProgress: InspectionOrder[]; done: InspectionOrder[] }> {
    const all = await this.findAll(role, userId);

    if (role === UserRole.WAREHOUSE_KEEPER) {
      return {
        pending: all.filter((o) => o.status === InspectionStatus.NEEDS_CORRECTION),
        inProgress: all.filter((o) => o.status === InspectionStatus.PENDING_REVIEW),
        done: [],
      };
    } else if (role === UserRole.TEMPERATURE_SUPERVISOR) {
      return {
        pending: all.filter((o) => o.status === InspectionStatus.PENDING_REVIEW),
        inProgress: all.filter((o) => o.status === InspectionStatus.NEEDS_CORRECTION),
        done: all.filter((o) => o.status === InspectionStatus.REVIEW_PASSED),
      };
    } else if (role === UserRole.WAREHOUSE_MANAGER) {
      return {
        pending: all.filter((o) => o.status === InspectionStatus.REVIEW_PASSED),
        inProgress: [],
        done: all.filter((o) => o.status === InspectionStatus.SYNCED),
      };
    }
    return { pending: [], inProgress: [], done: [] };
  }

  async findOne(id: string, role: UserRole, userId: string): Promise<InspectionOrderDetailDto> {
    await this.updateWarningLevels();

    const order = await this.inspectionOrderRepository.findOne({
      where: { id },
      relations: ['createdBy', 'attachments', 'processingRecords', 'auditNotes'],
    });

    if (!order) {
      throw new NotFoundException('巡检单不存在');
    }

    this.ensureCanView(order, role, userId);

    if (order.processingRecords) {
      order.processingRecords.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    if (order.auditNotes) {
      order.auditNotes.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    if (order.attachments) {
      order.attachments.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    const permissions = this.buildPermissions(order, role, userId);

    return { order, permissions };
  }

  async create(dto: CreateInspectionDto, user: User): Promise<InspectionOrder> {
    if (user.title !== UserTitle.REGISTRAR) {
      throw new ForbiddenException('只有温控巡检登记员可以发起巡检单');
    }

    const orderNo = this.generateOrderNo(dto.inspectionDate);

    const dueDate = new Date(dto.inspectionDate);
    dueDate.setDate(dueDate.getDate() + 7);

    const order = this.inspectionOrderRepository.create({
      orderNo,
      status: InspectionStatus.PENDING_REVIEW,
      inspectionDate: dto.inspectionDate,
      warehouseName: dto.warehouseName,
      temperatureZone: dto.temperatureZone,
      targetTemperature: dto.targetTemperature,
      actualTemperature: dto.actualTemperature,
      abnormalReason: dto.abnormalReason,
      warningLevel: WarningLevel.NORMAL,
      dueDate,
      responsiblePerson: user.name,
      hasEvidence: (dto.evidenceUrls?.length ?? 0) > 0,
      temperatureInspectionMatched: dto.sourceModule === SourceModule.TEMPERATURE_INSPECTION,
      deviationHandlingMatched: dto.sourceModule === SourceModule.DEVIATION_HANDLING,
      registrationMatched: dto.sourceModule === SourceModule.INSPECTION_REGISTRATION,
      hasStatusConflict: false,
      createdBy: user,
      createdById: user.id,
    });

    order.hasStatusConflict = !(
      order.temperatureInspectionMatched &&
      order.deviationHandlingMatched &&
      order.registrationMatched
    );

    const savedOrder = await this.inspectionOrderRepository.save(order);

    const record = this.processingRecordRepository.create({
      sourceModule: dto.sourceModule,
      fromStatus: InspectionStatus.PENDING_REVIEW,
      toStatus: InspectionStatus.PENDING_REVIEW,
      remark: '温控巡检单登记完成，等待审核',
      abnormalReason: dto.abnormalReason,
      operatorId: user.id,
      operatorName: user.name,
      inspectionOrderId: savedOrder.id,
    });
    await this.processingRecordRepository.save(record);

    if (dto.evidenceUrls && dto.evidenceUrls.length > 0) {
      for (let i = 0; i < dto.evidenceUrls.length; i++) {
        const url = dto.evidenceUrls[i];
        const attachment = this.attachmentRepository.create({
          fileName: `证据_${i + 1}`,
          fileType: this.detectFileType(url),
          fileUrl: url,
          sourceModule: dto.sourceModule,
          uploadedBy: user.name,
          inspectionOrderId: savedOrder.id,
        });
        await this.attachmentRepository.save(attachment);
      }
    }

    const result = await this.findOne(savedOrder.id, user.role, user.id);
    return result.order;
  }

  async updateStatus(id: string, dto: UpdateStatusDto, user: User): Promise<InspectionOrder> {
    const order = await this.inspectionOrderRepository.findOne({ where: { id } });
    if (!order) {
      throw new NotFoundException('巡检单不存在');
    }

    const fromStatus = order.status;

    this.validateStatusTransition(fromStatus, dto.status, user.title);
    this.ensureCanOperateOrder(order, user);

    if (dto.status !== InspectionStatus.NEEDS_CORRECTION && dto.status !== InspectionStatus.PENDING_REVIEW) {
      const canProceed = this.checkThreeWayMatch(order);
      if (!canProceed) {
        throw new BadRequestException('温度巡检、偏差处置、温控巡检单登记三方数据对不上，温控巡检单不能推进，请先处理核对问题');
      }
    }

    if (dto.status === InspectionStatus.REVIEW_PASSED && !order.hasEvidence) {
      throw new BadRequestException('缺少证据材料，审核无法通过，请先补充证据');
    }

    order.status = dto.status;

    if (dto.status === InspectionStatus.NEEDS_CORRECTION && dto.remark) {
      order.correctionNote = dto.remark;
    }

    if (dto.status === InspectionStatus.SYNCED) {
      order.hasEvidence = true;
      order.temperatureInspectionMatched = true;
      order.deviationHandlingMatched = true;
      order.registrationMatched = true;
      order.hasStatusConflict = false;
    }

    await this.inspectionOrderRepository.save(order);

    const record = this.processingRecordRepository.create({
      sourceModule: dto.sourceModule,
      fromStatus,
      toStatus: dto.status,
      remark: dto.remark,
      evidenceUrl: dto.evidenceUrl,
      abnormalReason: dto.abnormalReason,
      operatorId: user.id,
      operatorName: user.name,
      inspectionOrderId: order.id,
    });
    await this.processingRecordRepository.save(record);

    let noteType = 'system';
    if (dto.status === InspectionStatus.REVIEW_PASSED) noteType = 'approval';
    else if (dto.status === InspectionStatus.NEEDS_CORRECTION) noteType = 'correction';
    else if (dto.status === InspectionStatus.SYNCED) noteType = 'sync';

    let noteContent = dto.remark;
    if (!noteContent) {
      if (dto.status === InspectionStatus.REVIEW_PASSED) noteContent = `[${dto.sourceModule}] 温控主管审核通过`;
      else if (dto.status === InspectionStatus.NEEDS_CORRECTION) noteContent = `[${dto.sourceModule}] 退回登记员补正`;
      else if (dto.status === InspectionStatus.SYNCED) noteContent = `[${dto.sourceModule}] 仓储经理复核归档同步完成`;
    }
    const note = this.auditNoteRepository.create({
      content: noteContent,
      operatorId: user.id,
      operatorName: user.name,
      noteType,
      inspectionOrderId: order.id,
    });
    await this.auditNoteRepository.save(note);

    if (dto.evidenceUrl) {
      order.hasEvidence = true;
      const attachment = this.attachmentRepository.create({
        fileName: `状态变更证据_${Date.now()}`,
        fileType: this.detectFileType(dto.evidenceUrl),
        fileUrl: dto.evidenceUrl,
        sourceModule: dto.sourceModule,
        uploadedBy: user.name,
        inspectionOrderId: order.id,
      });
      await this.attachmentRepository.save(attachment);
      await this.inspectionOrderRepository.save(order);
    }

    if (dto.abnormalReason) {
      order.abnormalReason = dto.abnormalReason;
      await this.inspectionOrderRepository.save(order);
    }

    const result = await this.findOne(order.id, user.role, user.id);
    return result.order;
  }

  async updateMatching(id: string, dto: UpdateMatchingDto, user: User): Promise<InspectionOrder> {
    const order = await this.inspectionOrderRepository.findOne({ where: { id } });
    if (!order) {
      throw new NotFoundException('巡检单不存在');
    }

    this.ensureCanEditMatching(order, user.role, user.id, dto.sourceModule);

    switch (dto.sourceModule) {
      case SourceModule.TEMPERATURE_INSPECTION:
        order.temperatureInspectionMatched = dto.matched;
        break;
      case SourceModule.DEVIATION_HANDLING:
        order.deviationHandlingMatched = dto.matched;
        break;
      case SourceModule.INSPECTION_REGISTRATION:
        order.registrationMatched = dto.matched;
        break;
    }

    order.hasStatusConflict = !(
      order.temperatureInspectionMatched &&
      order.deviationHandlingMatched &&
      order.registrationMatched
    );

    if (dto.matched && dto.evidenceUrl) {
      order.hasEvidence = true;
      const attachment = this.attachmentRepository.create({
        fileName: `匹配证据_${Date.now()}`,
        fileType: this.detectFileType(dto.evidenceUrl),
        fileUrl: dto.evidenceUrl,
        sourceModule: dto.sourceModule,
        uploadedBy: user.name,
        inspectionOrderId: order.id,
      });
      await this.attachmentRepository.save(attachment);
    }

    if (dto.abnormalReason) {
      order.abnormalReason = dto.abnormalReason;
    }

    await this.inspectionOrderRepository.save(order);

    const record = this.processingRecordRepository.create({
      sourceModule: dto.sourceModule,
      fromStatus: order.status,
      toStatus: order.status,
      remark: dto.matched ? `${dto.sourceModule}数据匹配成功` : `${dto.sourceModule}数据未匹配`,
      evidenceUrl: dto.evidenceUrl,
      abnormalReason: dto.abnormalReason,
      operatorId: user.id,
      operatorName: user.name,
      inspectionOrderId: order.id,
    });
    await this.processingRecordRepository.save(record);

    const result = await this.findOne(order.id, user.role, user.id);
    return result.order;
  }

  async submitCorrection(id: string, dto: CorrectionDto, user: User): Promise<InspectionOrder> {
    if (user.title !== UserTitle.REGISTRAR) {
      throw new ForbiddenException('只有温控巡检登记员可以提交补正');
    }

    const order = await this.inspectionOrderRepository.findOne({ where: { id } });
    if (!order) {
      throw new NotFoundException('巡检单不存在');
    }

    if (order.createdById !== user.id) {
      throw new ForbiddenException('只能补正自己发起的巡检单');
    }

    if (order.status !== InspectionStatus.NEEDS_CORRECTION) {
      throw new BadRequestException('只有退回补正状态的巡检单可以提交补正');
    }

    order.status = InspectionStatus.PENDING_REVIEW;
    order.correctionNote = dto.correctionNote;
    order.abnormalReason = dto.abnormalReason ?? order.abnormalReason;

    if (dto.evidenceUrls && dto.evidenceUrls.length > 0) {
      order.hasEvidence = true;
      for (let i = 0; i < dto.evidenceUrls.length; i++) {
        const url = dto.evidenceUrls[i];
        const attachment = this.attachmentRepository.create({
          fileName: `补正证据_${i + 1}_${Date.now()}`,
          fileType: this.detectFileType(url),
          fileUrl: url,
          sourceModule: SourceModule.INSPECTION_REGISTRATION,
          uploadedBy: user.name,
          inspectionOrderId: order.id,
        });
        await this.attachmentRepository.save(attachment);
      }
    }

    await this.inspectionOrderRepository.save(order);

    const record = this.processingRecordRepository.create({
      sourceModule: SourceModule.INSPECTION_REGISTRATION,
      fromStatus: InspectionStatus.NEEDS_CORRECTION,
      toStatus: InspectionStatus.PENDING_REVIEW,
      remark: `补正提交：${dto.correctionNote}`,
      abnormalReason: dto.abnormalReason,
      operatorId: user.id,
      operatorName: user.name,
      inspectionOrderId: order.id,
    });
    await this.processingRecordRepository.save(record);

    const result = await this.findOne(order.id, user.role, user.id);
    return result.order;
  }

  checkThreeWayMatch(order: InspectionOrder): boolean {
    return (
      order.temperatureInspectionMatched &&
      order.deviationHandlingMatched &&
      order.registrationMatched
    );
  }

  private validateStatusTransition(from: InspectionStatus, to: InspectionStatus, title: UserTitle): void {
    const transitions: Record<UserTitle, Array<{ from: InspectionStatus; to: InspectionStatus }>> = {
      [UserTitle.REGISTRAR]: [
        { from: InspectionStatus.NEEDS_CORRECTION, to: InspectionStatus.PENDING_REVIEW },
      ],
      [UserTitle.AUDITOR]: [
        { from: InspectionStatus.PENDING_REVIEW, to: InspectionStatus.REVIEW_PASSED },
        { from: InspectionStatus.PENDING_REVIEW, to: InspectionStatus.NEEDS_CORRECTION },
      ],
      [UserTitle.REVIEWER]: [
        { from: InspectionStatus.REVIEW_PASSED, to: InspectionStatus.SYNCED },
      ],
    };

    const allowed = transitions[title] || [];
    const isValid = allowed.some((t) => t.from === from && t.to === to);
    if (!isValid) {
      const roleName = this.getRoleDisplayName(title);
      throw new ForbiddenException(`当前岗位[${roleName}]无权将巡检单从[${from}]变更为[${to}]`);
    }
  }

  private ensureCanView(order: InspectionOrder, role: UserRole, userId: string): void {
    const visibleStatuses = this.getVisibleStatuses(role);
    if (!visibleStatuses.includes(order.status as InspectionStatus)) {
      const roleName = this.getRoleDisplayName(role);
      throw new ForbiddenException(`当前岗位[${roleName}]无权查看状态为[${order.status}]的巡检单`);
    }

    if (role === UserRole.WAREHOUSE_KEEPER && order.createdById !== userId) {
      throw new ForbiddenException('仓管员只能查看自己发起的巡检单');
    }
  }

  private ensureCanOperateOrder(order: InspectionOrder, user: User): void {
    if (user.role === UserRole.WAREHOUSE_KEEPER && order.createdById !== user.id) {
      throw new ForbiddenException('仓管员只能操作自己发起的巡检单');
    }

    const visibleStatuses = this.getVisibleStatuses(user.role);
    if (!visibleStatuses.includes(order.status as InspectionStatus)) {
      const roleName = this.getRoleDisplayName(user.role);
      throw new ForbiddenException(`当前岗位[${roleName}]无权操作状态为[${order.status}]的巡检单`);
    }
  }

  private ensureCanEditMatching(order: InspectionOrder, role: UserRole, userId: string, sourceModule: SourceModule): void {
    this.ensureCanView(order, role, userId);

    const allowedModules = this.getMatchingModulesByRole(role);
    if (!allowedModules.includes(sourceModule)) {
      const roleName = this.getRoleDisplayName(role);
      throw new ForbiddenException(`当前岗位[${roleName}]无权修改[${sourceModule}]模块的核对状态`);
    }

    if (role === UserRole.WAREHOUSE_KEEPER && order.createdById !== userId) {
      throw new ForbiddenException('仓管员只能修改自己发起的巡检单的核对状态');
    }

    if (order.status === InspectionStatus.SYNCED) {
      throw new ForbiddenException('已同步的巡检单不能修改核对状态');
    }
  }

  private getVisibleStatuses(role: UserRole): InspectionStatus[] {
    switch (role) {
      case UserRole.WAREHOUSE_KEEPER:
        return [InspectionStatus.PENDING_REVIEW, InspectionStatus.NEEDS_CORRECTION];
      case UserRole.TEMPERATURE_SUPERVISOR:
        return [InspectionStatus.PENDING_REVIEW, InspectionStatus.NEEDS_CORRECTION, InspectionStatus.REVIEW_PASSED];
      case UserRole.WAREHOUSE_MANAGER:
        return [InspectionStatus.REVIEW_PASSED, InspectionStatus.SYNCED];
      default:
        return [];
    }
  }

  private getMatchingModulesByRole(role: UserRole): SourceModule[] {
    switch (role) {
      case UserRole.WAREHOUSE_KEEPER:
        return [SourceModule.INSPECTION_REGISTRATION];
      case UserRole.TEMPERATURE_SUPERVISOR:
        return [SourceModule.TEMPERATURE_INSPECTION, SourceModule.DEVIATION_HANDLING];
      case UserRole.WAREHOUSE_MANAGER:
        return [];
      default:
        return [];
    }
  }

  private getRoleDisplayName(role: UserRole | UserTitle): string {
    const map: Record<string, string> = {
      [UserRole.WAREHOUSE_KEEPER]: '温控巡检登记员（仓管员）',
      [UserRole.TEMPERATURE_SUPERVISOR]: '温控巡检审核主管（温控主管）',
      [UserRole.WAREHOUSE_MANAGER]: '冷链物流仓复核负责人（仓储经理）',
      [UserTitle.REGISTRAR]: '温控巡检登记员',
      [UserTitle.AUDITOR]: '温控巡检审核主管',
      [UserTitle.REVIEWER]: '冷链物流仓复核负责人',
    };
    return map[role] || role;
  }

  private buildPermissions(order: InspectionOrder, role: UserRole, userId: string): PermissionsDto {
    const editableMatchingModules: string[] = [];
    if (order.status !== InspectionStatus.SYNCED) {
      if (role === UserRole.WAREHOUSE_KEEPER && order.createdById === userId) {
        editableMatchingModules.push(SourceModule.INSPECTION_REGISTRATION);
      }
      if (role === UserRole.TEMPERATURE_SUPERVISOR) {
        editableMatchingModules.push(SourceModule.TEMPERATURE_INSPECTION, SourceModule.DEVIATION_HANDLING);
      }
    }

    const canSubmitCorrection =
      role === UserRole.WAREHOUSE_KEEPER &&
      order.createdById === userId &&
      order.status === InspectionStatus.NEEDS_CORRECTION;

    const availableStatusActions: StatusActionDto[] = [];
    if (role === UserRole.TEMPERATURE_SUPERVISOR && order.status === InspectionStatus.PENDING_REVIEW) {
      availableStatusActions.push(
        { targetStatus: InspectionStatus.REVIEW_PASSED, label: '审核通过' },
        { targetStatus: InspectionStatus.NEEDS_CORRECTION, label: '退回补正' },
      );
    }
    if (role === UserRole.WAREHOUSE_MANAGER && order.status === InspectionStatus.REVIEW_PASSED) {
      availableStatusActions.push({ targetStatus: InspectionStatus.SYNCED, label: '复核归档' });
    }

    return {
      editableMatchingModules,
      canSubmitCorrection,
      availableStatusActions,
      viewOnlyReason: this.getViewOnlyReason(order, role, userId),
    };
  }

  private getViewOnlyReason(order: InspectionOrder, role: UserRole, userId: string): string {
    const reasons: string[] = [];
    if (role === UserRole.WAREHOUSE_KEEPER && order.createdById !== userId) {
      reasons.push('非本人发起');
    }
    if (order.status === InspectionStatus.SYNCED) {
      reasons.push('已同步归档');
    }
    if (role === UserRole.WAREHOUSE_MANAGER) {
      reasons.push('仓储经理仅负责复核归档');
    }
    return reasons.join('；') || '';
  }

  async updateWarningLevels(): Promise<void> {
    const orders = await this.inspectionOrderRepository.find();
    const now = new Date();

    for (const order of orders) {
      if (!order.dueDate) continue;
      if (order.status === InspectionStatus.SYNCED) {
        if (order.warningLevel !== WarningLevel.NORMAL) {
          order.warningLevel = WarningLevel.NORMAL;
          await this.inspectionOrderRepository.save(order);
        }
        continue;
      }

      const due = new Date(order.dueDate);
      const diffDays = Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      let newLevel: WarningLevel;
      if (diffDays > 3) {
        newLevel = WarningLevel.NORMAL;
      } else if (diffDays >= 0 && diffDays <= 3) {
        newLevel = WarningLevel.NEAR_DUE;
      } else {
        newLevel = WarningLevel.OVERDUE;
      }

      if (order.warningLevel !== newLevel) {
        order.warningLevel = newLevel;
        await this.inspectionOrderRepository.save(order);
      }
    }
  }

  private generateOrderNo(inspectionDate: string): string {
    const dateStr = inspectionDate.replace(/-/g, '');
    const random = String(Math.floor(Math.random() * 9000) + 1000);
    return `WK${dateStr}${random}`;
  }

  private detectFileType(url: string): string {
    if (url.endsWith('.jpg') || url.endsWith('.jpeg')) return 'image/jpeg';
    if (url.endsWith('.png')) return 'image/png';
    if (url.endsWith('.pdf')) return 'application/pdf';
    return 'application/octet-stream';
  }
}
