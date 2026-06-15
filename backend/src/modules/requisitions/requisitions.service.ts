import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Like, Brackets } from 'typeorm';
import {
  FeedRequisition,
  RequisitionStatus,
  WarningLevel,
  FeedStockIn,
  BatchRequisition,
  ConsumptionCheck,
  ProcessingTrace,
  ExceptionLog,
  ExceptionType,
  UserRole,
} from '../../entities';
import { CreateRequisitionDto } from './dto/create-requisition.dto';
import { UpdateRequisitionDto } from './dto/update-requisition.dto';
import { QueryRequisitionDto } from './dto/query-requisition.dto';
import { StockInDto } from './dto/stock-in.dto';
import { BatchRequisitionDto } from './dto/batch-requisition.dto';
import { ConsumptionCheckDto } from './dto/consumption-check.dto';
import { VerifyDto } from './dto/verify.dto';
import { ArchiveDto } from './dto/archive.dto';
import { BatchOperateDto } from './dto/batch-operate.dto';
import { CurrentUserInfo } from '../../common/decorators/current-user.decorator';

@Injectable()
export class RequisitionsService {
  constructor(
    @InjectRepository(FeedRequisition)
    private requisitionRepository: Repository<FeedRequisition>,
    @InjectRepository(FeedStockIn)
    private stockInRepository: Repository<FeedStockIn>,
    @InjectRepository(BatchRequisition)
    private batchRequisitionRepository: Repository<BatchRequisition>,
    @InjectRepository(ConsumptionCheck)
    private consumptionCheckRepository: Repository<ConsumptionCheck>,
    @InjectRepository(ProcessingTrace)
    private traceRepository: Repository<ProcessingTrace>,
    @InjectRepository(ExceptionLog)
    private exceptionRepository: Repository<ExceptionLog>,
  ) {}

  async findAll(query: QueryRequisitionDto) {
    const { keyword, status, warningLevel, responsiblePerson, pendingArchive, page, pageSize } = query;

    const qb = this.requisitionRepository.createQueryBuilder('requisition');

    if (keyword) {
      qb.andWhere(
        new Brackets((qb) => {
          qb.where('requisition.requisitionNo LIKE :keyword', { keyword: `%${keyword}%` })
            .orWhere('requisition.feedType LIKE :keyword', { keyword: `%${keyword}%` })
            .orWhere('requisition.responsiblePerson LIKE :keyword', { keyword: `%${keyword}%` });
        }),
      );
    }

    if (status && !pendingArchive) {
      if (status === RequisitionStatus.PENDING_VERIFY) {
        qb.andWhere('requisition.status = :status', { status })
          .andWhere('requisition.vetVerified = :vetVerified', { vetVerified: false });
      } else {
        qb.andWhere('requisition.status = :status', { status });
      }
    }

    if (pendingArchive === true) {
      qb.andWhere('requisition.status = :pendingArchiveStatus', {
        pendingArchiveStatus: RequisitionStatus.PENDING_VERIFY,
      }).andWhere('requisition.vetVerified = :vetVerified', { vetVerified: true });
    }

    if (warningLevel) {
      qb.andWhere('requisition.warningLevel = :warningLevel', { warningLevel });
    }

    if (responsiblePerson) {
      qb.andWhere('requisition.responsiblePerson LIKE :responsiblePerson', {
        responsiblePerson: `%${responsiblePerson}%`,
      });
    }

    qb.orderBy('requisition.createdAt', 'DESC');

    const skip = (page - 1) * pageSize;
    qb.skip(skip).take(pageSize);

    const [list, total] = await qb.getManyAndCount();

    const formattedList = list.map((item) => ({
      ...item,
      createdAt: item.createdAt instanceof Date ? item.createdAt.toISOString() : item.createdAt,
      updatedAt: item.updatedAt instanceof Date ? item.updatedAt.toISOString() : item.updatedAt,
      vetVerified: item.vetVerified,
      hasFeedStockIn: item.hasFeedStockIn,
      hasBatchRequisition: item.hasBatchRequisition,
      hasConsumptionCheck: item.hasConsumptionCheck,
    }));

    return {
      list: formattedList,
      total,
      page,
      pageSize,
    };
  }

  async findOne(id: number) {
    const requisition = await this.requisitionRepository.findOne({
      where: { id },
    });

    if (!requisition) {
      throw new NotFoundException('领用单不存在');
    }

    const [stockIn, batchRequisition, consumptionCheck, traces, exceptions] = await Promise.all([
      this.stockInRepository.findOne({ where: { requisitionId: id }, order: { createdAt: 'DESC' } }),
      this.batchRequisitionRepository.findOne({ where: { requisitionId: id }, order: { createdAt: 'DESC' } }),
      this.consumptionCheckRepository.findOne({ where: { requisitionId: id }, order: { createdAt: 'DESC' } }),
      this.traceRepository.find({ where: { requisitionId: id }, order: { createdAt: 'DESC' } }),
      this.exceptionRepository.find({ where: { requisitionId: id }, order: { createdAt: 'DESC' } }),
    ]);

    const feedStockIn = stockIn ? { ...stockIn, hasEvidence: requisition.hasFeedStockIn } : null;
    const batchRequisitionWithEvidence = batchRequisition ? { ...batchRequisition, hasEvidence: requisition.hasBatchRequisition } : null;
    const consumptionCheckWithEvidence = consumptionCheck ? { ...consumptionCheck, hasEvidence: requisition.hasConsumptionCheck } : null;

    const mappedTraces = traces.map((trace) => ({
      ...trace,
      role: trace.operatorRole,
      time: trace.createdAt instanceof Date ? trace.createdAt.toISOString() : trace.createdAt,
    }));

    const mappedExceptions = exceptions.map((exception) => {
      let level: string;
      switch (exception.type) {
        case ExceptionType.EVIDENCE_MISSING:
          level = 'warning';
          break;
        case ExceptionType.VERIFY_ERROR:
        case ExceptionType.PERMISSION_DENIED:
        case ExceptionType.OPERATION_ERROR:
          level = 'error';
          break;
        default:
          level = 'error';
      }
      return {
        ...exception,
        time: exception.createdAt instanceof Date ? exception.createdAt.toISOString() : exception.createdAt,
        level,
      };
    });

    let failureReason = null;
    if (requisition.status === RequisitionStatus.VERIFY_FAILED) {
      const verifyFailTrace = traces.find((t) => t.action === '核验不通过');
      if (verifyFailTrace) {
        failureReason = {
          reason: verifyFailTrace.remark || '核验不通过',
          detail: verifyFailTrace.remark || '核验不通过，请补充证据',
          time: verifyFailTrace.createdAt instanceof Date ? verifyFailTrace.createdAt.toISOString() : verifyFailTrace.createdAt,
          operator: verifyFailTrace.operator,
        };
      } else if (exceptions.length > 0) {
        const verifyException = exceptions.find((e) => e.type === ExceptionType.VERIFY_ERROR);
        if (verifyException) {
          failureReason = {
            reason: verifyException.message || '核验不通过',
            detail: verifyException.detail || '核验不通过，请补充证据',
            time: verifyException.createdAt instanceof Date ? verifyException.createdAt.toISOString() : verifyException.createdAt,
            operator: verifyException.operator,
          };
        }
      }
    }

    const attachments: Array<{ id: string; name: string; url: string; size: number; uploadTime: string }> = [];
    const timestamp = Date.now();

    if (stockIn?.attachmentUrl) {
      attachments.push({
        id: `att-stock-${timestamp}`,
        name: '入库单附件.pdf',
        url: stockIn.attachmentUrl,
        size: 1024 * 1024 + Math.floor(Math.random() * 1024 * 1024),
        uploadTime: stockIn.createdAt instanceof Date ? stockIn.createdAt.toISOString() : new Date().toISOString(),
      });
    }

    if (batchRequisition?.attachmentUrl) {
      attachments.push({
        id: `att-batch-${timestamp}`,
        name: '领用单附件.pdf',
        url: batchRequisition.attachmentUrl,
        size: 1024 * 1024 + Math.floor(Math.random() * 1024 * 1024),
        uploadTime: batchRequisition.createdAt instanceof Date ? batchRequisition.createdAt.toISOString() : new Date().toISOString(),
      });
    }

    if (consumptionCheck?.attachmentUrl) {
      attachments.push({
        id: `att-check-${timestamp}`,
        name: '核对单附件.pdf',
        url: consumptionCheck.attachmentUrl,
        size: 1024 * 1024 + Math.floor(Math.random() * 1024 * 1024),
        uploadTime: consumptionCheck.createdAt instanceof Date ? consumptionCheck.createdAt.toISOString() : new Date().toISOString(),
      });
    }

    return {
      ...requisition,
      createdAt: requisition.createdAt instanceof Date ? requisition.createdAt.toISOString() : requisition.createdAt,
      updatedAt: requisition.updatedAt instanceof Date ? requisition.updatedAt.toISOString() : requisition.updatedAt,
      feedStockIn,
      batchRequisition: batchRequisitionWithEvidence,
      consumptionCheck: consumptionCheckWithEvidence,
      traces: mappedTraces,
      exceptions: mappedExceptions,
      failureReason,
      attachments,
      vetVerified: requisition.vetVerified,
    };
  }

  private async findOneEntity(id: number): Promise<FeedRequisition> {
    const requisition = await this.requisitionRepository.findOne({ where: { id } });
    if (!requisition) {
      throw new NotFoundException('领用单不存在');
    }
    return requisition;
  }

  async create(createDto: CreateRequisitionDto, user: CurrentUserInfo) {
    if (user.role !== UserRole.CARER) {
      const errorMsg = '只有批次管理员才能创建或修改领用单';
      await this.addException(0, ExceptionType.PERMISSION_DENIED, errorMsg, errorMsg, user.name);
      throw new ForbiddenException(errorMsg);
    }

    const existing = await this.requisitionRepository.findOne({
      where: { requisitionNo: createDto.requisitionNo },
    });

    if (existing) {
      throw new BadRequestException('领用单号已存在');
    }

    const requisition = this.requisitionRepository.create({
      ...createDto,
      status: RequisitionStatus.PENDING_VERIFY,
    });

    const saved = await this.requisitionRepository.save(requisition);

    await this.addTrace(saved.id, user, '创建领用单', null, saved.status, '');

    return saved;
  }

  async update(id: number, updateDto: UpdateRequisitionDto, user: CurrentUserInfo) {
    if (user.role !== UserRole.CARER) {
      const errorMsg = '只有批次管理员才能创建或修改领用单';
      await this.addException(id, ExceptionType.PERMISSION_DENIED, errorMsg, errorMsg, user.name);
      throw new ForbiddenException(errorMsg);
    }

    const requisition = await this.findOneEntity(id);

    if (requisition.status === RequisitionStatus.VERIFY_COMPLETED) {
      throw new BadRequestException('已归档的领用单不能修改');
    }

    const oldStatus = requisition.status;
    Object.assign(requisition, updateDto);
    const updated = await this.requisitionRepository.save(requisition);

    await this.addTrace(id, user, '编辑领用单', oldStatus, updated.status, '');

    return updated;
  }

  async getStockIn(id: number) {
    await this.findOneEntity(id);
    return this.stockInRepository.find({
      where: { requisitionId: id },
      order: { createdAt: 'DESC' },
    });
  }

  async saveStockIn(id: number, dto: StockInDto, user: CurrentUserInfo) {
    if (user.role !== UserRole.CARER) {
      const errorMsg = '只有批次管理员才能编辑证据信息';
      await this.addException(id, ExceptionType.PERMISSION_DENIED, errorMsg, errorMsg, user.name);
      throw new ForbiddenException(errorMsg);
    }

    const requisition = await this.findOneEntity(id);

    if (requisition.status === RequisitionStatus.VERIFY_COMPLETED) {
      throw new BadRequestException('已归档的领用单不能修改');
    }

    const existing = await this.stockInRepository.findOne({ where: { requisitionId: id } });

    let saved: FeedStockIn;
    if (existing) {
      Object.assign(existing, dto);
      saved = await this.stockInRepository.save(existing);
    } else {
      const stockIn = new FeedStockIn();
      Object.assign(stockIn, dto);
      stockIn.requisitionId = id;
      saved = await this.stockInRepository.save(stockIn);
    }

    const oldStatus = requisition.status;
    let statusChanged = false;

    if (!requisition.hasFeedStockIn) {
      requisition.hasFeedStockIn = true;
      statusChanged = true;
    }

    if (requisition.status === RequisitionStatus.VERIFY_FAILED) {
      requisition.status = RequisitionStatus.PENDING_VERIFY;
      requisition.vetVerified = false;
      statusChanged = true;
    }

    if (statusChanged) {
      await this.requisitionRepository.save(requisition);
    }

    await this.addTrace(id, user, existing ? '更新入库记录' : '提交入库记录', oldStatus, requisition.status, dto.stockInNo);

    return saved;
  }

  async getBatchRequisition(id: number) {
    await this.findOneEntity(id);
    return this.batchRequisitionRepository.find({
      where: { requisitionId: id },
      order: { createdAt: 'DESC' },
    });
  }

  async saveBatchRequisition(id: number, dto: BatchRequisitionDto, user: CurrentUserInfo) {
    if (user.role !== UserRole.CARER) {
      const errorMsg = '只有批次管理员才能编辑证据信息';
      await this.addException(id, ExceptionType.PERMISSION_DENIED, errorMsg, errorMsg, user.name);
      throw new ForbiddenException(errorMsg);
    }

    const requisition = await this.findOneEntity(id);

    if (requisition.status === RequisitionStatus.VERIFY_COMPLETED) {
      throw new BadRequestException('已归档的领用单不能修改');
    }

    const existing = await this.batchRequisitionRepository.findOne({ where: { requisitionId: id } });

    let saved: BatchRequisition;
    if (existing) {
      Object.assign(existing, dto);
      saved = await this.batchRequisitionRepository.save(existing);
    } else {
      const batch = new BatchRequisition();
      Object.assign(batch, dto);
      batch.requisitionId = id;
      saved = await this.batchRequisitionRepository.save(batch);
    }

    const oldStatus = requisition.status;
    let statusChanged = false;

    if (!requisition.hasBatchRequisition) {
      requisition.hasBatchRequisition = true;
      statusChanged = true;
    }

    if (requisition.status === RequisitionStatus.VERIFY_FAILED) {
      requisition.status = RequisitionStatus.PENDING_VERIFY;
      requisition.vetVerified = false;
      statusChanged = true;
    }

    if (statusChanged) {
      await this.requisitionRepository.save(requisition);
    }

    await this.addTrace(id, user, existing ? '更新批次领用记录' : '提交批次领用记录', oldStatus, requisition.status, dto.batchNo);

    return saved;
  }

  async getConsumptionCheck(id: number) {
    await this.findOneEntity(id);
    return this.consumptionCheckRepository.find({
      where: { requisitionId: id },
      order: { createdAt: 'DESC' },
    });
  }

  async saveConsumptionCheck(id: number, dto: ConsumptionCheckDto, user: CurrentUserInfo) {
    if (user.role !== UserRole.CARER) {
      const errorMsg = '只有批次管理员才能编辑证据信息';
      await this.addException(id, ExceptionType.PERMISSION_DENIED, errorMsg, errorMsg, user.name);
      throw new ForbiddenException(errorMsg);
    }

    const requisition = await this.findOneEntity(id);

    if (requisition.status === RequisitionStatus.VERIFY_COMPLETED) {
      throw new BadRequestException('已归档的领用单不能修改');
    }

    const existing = await this.consumptionCheckRepository.findOne({ where: { requisitionId: id } });

    let saved: ConsumptionCheck;
    if (existing) {
      Object.assign(existing, dto);
      saved = await this.consumptionCheckRepository.save(existing);
    } else {
      const check = new ConsumptionCheck();
      Object.assign(check, dto);
      check.requisitionId = id;
      saved = await this.consumptionCheckRepository.save(check);
    }

    const oldStatus = requisition.status;
    let statusChanged = false;

    if (!requisition.hasConsumptionCheck) {
      requisition.hasConsumptionCheck = true;
      statusChanged = true;
    }

    if (requisition.status === RequisitionStatus.VERIFY_FAILED) {
      requisition.status = RequisitionStatus.PENDING_VERIFY;
      requisition.vetVerified = false;
      statusChanged = true;
    }

    if (statusChanged) {
      await this.requisitionRepository.save(requisition);
    }

    await this.addTrace(id, user, existing ? '更新消耗核对记录' : '提交消耗核对记录', oldStatus, requisition.status, `核对结果: ${dto.checkResult}`);

    return saved;
  }

  async verify(id: number, dto: VerifyDto, user: CurrentUserInfo) {
    if (user.role !== UserRole.VET_MANAGER) {
      const errorMsg = '只有兽医主管才能执行核验操作';
      await this.addException(id, ExceptionType.PERMISSION_DENIED, errorMsg, errorMsg, user.name);
      throw new ForbiddenException(errorMsg);
    }

    const requisition = await this.findOneEntity(id);

    if (requisition.vetVerified === true) {
      const errorMsg = '该单据已完成核验，不能重复执行';
      await this.addException(id, ExceptionType.OPERATION_ERROR, errorMsg, errorMsg, user.name);
      throw new BadRequestException(errorMsg);
    }

    if (
      requisition.status !== RequisitionStatus.PENDING_VERIFY &&
      requisition.status !== RequisitionStatus.VERIFY_FAILED
    ) {
      throw new BadRequestException('当前状态不支持核验操作');
    }

    const missingEvidence: string[] = [];
    if (!requisition.hasFeedStockIn) {
      missingEvidence.push('饲料入库证据');
    }
    if (!requisition.hasBatchRequisition) {
      missingEvidence.push('批次领用证据');
    }
    if (!requisition.hasConsumptionCheck) {
      missingEvidence.push('消耗核对证据');
    }

    if (missingEvidence.length > 0) {
      const errorMsg = `核验失败，缺少以下证据：${missingEvidence.join('、')}`;
      await this.addException(
        id,
        ExceptionType.EVIDENCE_MISSING,
        errorMsg,
        `缺少证据: ${missingEvidence.join(', ')}`,
        user.name,
      );
      throw new BadRequestException(errorMsg);
    }

    const oldStatus = requisition.status;
    let newStatus: RequisitionStatus;

    if (dto.passed) {
      newStatus = RequisitionStatus.PENDING_VERIFY;
      requisition.vetVerified = true;
      requisition.status = newStatus;
      await this.requisitionRepository.save(requisition);
      await this.addTrace(id, user, '核验通过', oldStatus, newStatus, dto.remark || '核验通过，待场长归档');
    } else {
      newStatus = RequisitionStatus.VERIFY_FAILED;
      requisition.vetVerified = false;
      requisition.status = newStatus;
      await this.requisitionRepository.save(requisition);
      const failReason = dto.remark || '核验不通过，请补充证据';
      await this.addTrace(id, user, '核验不通过', oldStatus, newStatus, failReason);
      await this.addException(
        id,
        ExceptionType.VERIFY_ERROR,
        failReason,
        dto.remark || '核验不通过',
        user.name,
      );
    }

    return {
      id,
      requisitionNo: requisition.requisitionNo,
      oldStatus,
      newStatus,
      vetVerified: requisition.vetVerified,
    };
  }

  async archive(id: number, dto: ArchiveDto, user: CurrentUserInfo) {
    if (user.role !== UserRole.FARM_MANAGER) {
      const errorMsg = '只有场长才能执行归档操作';
      await this.addException(id, ExceptionType.PERMISSION_DENIED, errorMsg, errorMsg, user.name);
      throw new ForbiddenException(errorMsg);
    }

    const requisition = await this.findOneEntity(id);

    if (requisition.status !== RequisitionStatus.PENDING_VERIFY) {
      throw new BadRequestException('当前状态不支持归档操作');
    }

    if (!requisition.vetVerified) {
      throw new BadRequestException('请先由兽医主管核验通过');
    }

    const missingEvidence: string[] = [];
    if (!requisition.hasFeedStockIn) {
      missingEvidence.push('饲料入库证据');
    }
    if (!requisition.hasBatchRequisition) {
      missingEvidence.push('批次领用证据');
    }
    if (!requisition.hasConsumptionCheck) {
      missingEvidence.push('消耗核对证据');
    }

    if (missingEvidence.length > 0) {
      const errorMsg = `归档失败，缺少以下证据：${missingEvidence.join('、')}`;
      await this.addException(
        id,
        ExceptionType.EVIDENCE_MISSING,
        errorMsg,
        `缺少证据: ${missingEvidence.join(', ')}`,
        user.name,
      );
      throw new BadRequestException(errorMsg);
    }

    const oldStatus = requisition.status;
    requisition.status = RequisitionStatus.VERIFY_COMPLETED;
    await this.requisitionRepository.save(requisition);

    await this.addTrace(id, user, '归档完成', oldStatus, RequisitionStatus.VERIFY_COMPLETED, dto.remark || '');

    return {
      id,
      requisitionNo: requisition.requisitionNo,
      oldStatus,
      newStatus: RequisitionStatus.VERIFY_COMPLETED,
    };
  }

  async batchVerify(dto: BatchOperateDto, user: CurrentUserInfo) {
    if (user.role !== UserRole.VET_MANAGER) {
      const errorMsg = '只有兽医主管才能执行核验操作';
      await this.addException(0, ExceptionType.PERMISSION_DENIED, errorMsg, errorMsg, user.name);
      throw new ForbiddenException(errorMsg);
    }

    const results = [];
    const errors = [];

    for (const id of dto.ids) {
      const requisition = await this.requisitionRepository.findOne({ where: { id } });

      if (!requisition) {
        errors.push({
          id,
          requisitionNo: '',
          message: '单据不存在',
        });
        continue;
      }

      if (requisition.status !== RequisitionStatus.PENDING_VERIFY) {
        errors.push({
          id,
          requisitionNo: requisition.requisitionNo,
          message: '单据状态不是待核验，无法执行核验',
        });
        continue;
      }

      if (requisition.vetVerified === true) {
        errors.push({
          id,
          requisitionNo: requisition.requisitionNo,
          message: '单据已通过核验，无需重复核验',
        });
        continue;
      }

      try {
        const result = await this.verify(id, { passed: true, remark: dto.remark }, user);
        results.push(result);
      } catch (e) {
        errors.push({
          id,
          requisitionNo: requisition.requisitionNo,
          message: e.message,
        });
      }
    }

    return {
      successCount: results.length,
      failCount: errors.length,
      results,
      errors,
    };
  }

  async batchArchive(dto: BatchOperateDto, user: CurrentUserInfo) {
    if (user.role !== UserRole.FARM_MANAGER) {
      const errorMsg = '只有场长才能执行归档操作';
      await this.addException(0, ExceptionType.PERMISSION_DENIED, errorMsg, errorMsg, user.name);
      throw new ForbiddenException(errorMsg);
    }

    const results = [];
    const errors = [];

    for (const id of dto.ids) {
      const requisition = await this.requisitionRepository.findOne({ where: { id } });

      if (!requisition) {
        errors.push({
          id,
          requisitionNo: '',
          message: '单据不存在',
        });
        continue;
      }

      if (requisition.status !== RequisitionStatus.PENDING_VERIFY) {
        errors.push({
          id,
          requisitionNo: requisition.requisitionNo,
          message: '单据不是待归档状态，无法执行归档',
        });
        continue;
      }

      if (!requisition.vetVerified) {
        errors.push({
          id,
          requisitionNo: requisition.requisitionNo,
          message: '单据尚未经兽医主管核验，无法归档（不能跳过核验环节）',
        });
        continue;
      }

      try {
        const result = await this.archive(id, { remark: dto.remark }, user);
        results.push(result);
      } catch (e) {
        errors.push({
          id,
          requisitionNo: requisition.requisitionNo,
          message: e.message,
        });
      }
    }

    return {
      successCount: results.length,
      failCount: errors.length,
      results,
      errors,
    };
  }

  async getTraces(id: number) {
    await this.findOneEntity(id);
    const traces = await this.traceRepository.find({
      where: { requisitionId: id },
      order: { createdAt: 'DESC' },
    });
    return traces.map((trace) => ({
      ...trace,
      role: trace.operatorRole,
      time: trace.createdAt instanceof Date ? trace.createdAt.toISOString() : trace.createdAt,
    }));
  }

  async getExceptions(id: number) {
    await this.findOneEntity(id);
    const exceptions = await this.exceptionRepository.find({
      where: { requisitionId: id },
      order: { createdAt: 'DESC' },
    });
    return exceptions.map((exception) => {
      let level: string;
      switch (exception.type) {
        case ExceptionType.EVIDENCE_MISSING:
          level = 'warning';
          break;
        case ExceptionType.VERIFY_ERROR:
        case ExceptionType.PERMISSION_DENIED:
        case ExceptionType.OPERATION_ERROR:
          level = 'error';
          break;
        default:
          level = 'error';
      }
      return {
        ...exception,
        time: exception.createdAt instanceof Date ? exception.createdAt.toISOString() : exception.createdAt,
        level,
      };
    });
  }

  async getStatsSummary() {
    const pendingArchive = await this.requisitionRepository.count({
      where: {
        status: RequisitionStatus.PENDING_VERIFY,
        vetVerified: true,
      },
    });
    const pendingVerify = await this.requisitionRepository.count({
      where: {
        status: RequisitionStatus.PENDING_VERIFY,
        vetVerified: false,
      },
    });
    const verifyFailed = await this.requisitionRepository.count({
      where: { status: RequisitionStatus.VERIFY_FAILED },
    });
    const verifyCompleted = await this.requisitionRepository.count({
      where: { status: RequisitionStatus.VERIFY_COMPLETED },
    });
    const total = await this.requisitionRepository.count();

    return {
      total,
      pendingVerify,
      pendingArchive,
      verifyFailed,
      verifyCompleted,
    };
  }

  private async addTrace(
    requisitionId: number,
    user: CurrentUserInfo,
    action: string,
    oldStatus: string | null,
    newStatus: string,
    remark: string,
  ) {
    const trace = this.traceRepository.create({
      requisitionId,
      operator: user.name,
      operatorRole: user.role as any,
      action,
      oldStatus,
      newStatus,
      remark,
    });
    return this.traceRepository.save(trace);
  }

  private async addException(
    requisitionId: number,
    type: ExceptionType,
    message: string,
    detail: string,
    operator: string,
  ) {
    const exception = this.exceptionRepository.create({
      requisitionId,
      type,
      message,
      detail,
      operator,
    });
    return this.exceptionRepository.save(exception);
  }
}
