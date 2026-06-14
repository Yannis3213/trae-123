import { v4 as uuidv4 } from 'uuid';
import * as recordRepo from '../repositories/recordRepository.js';
import * as processingRepo from '../repositories/processingRepository.js';
import * as auditRepo from '../repositories/auditRepository.js';
import type {
  LossRecord,
  LossRecordDetail,
  RecordStatus,
  User,
  BatchResult,
  WarningItem,
  WarningGroup,
  ProcessingRecord,
  ApiError,
} from '../../shared/types.js';
import { STATUS_FLOW } from '../../shared/types.js';

class ApiErrorClass extends Error {
  code: number;
  type: string;
  constructor(code: number, message: string, type: string) {
    super(message);
    this.code = code;
    this.type = type;
  }
  toApiError(): ApiError {
    return { code: this.code, message: this.message, type: this.type as any };
  }
}

const HANDLER_TRANSITIONS: Record<string, { handlerName: string; handlerRole: string }> = {
  '待提交→审核中': { handlerName: '门店主管李四', handlerRole: '损耗审核主管' },
  '审核中→复核中': { handlerName: '区域督导王五', handlerRole: '生鲜超市复核负责人' },
  '审核中→已退回': { handlerName: '采购员张三', handlerRole: '损耗登记员' },
  '已退回→重新提交': { handlerName: '采购员张三', handlerRole: '损耗登记员' },
  '重新提交→审核中': { handlerName: '门店主管李四', handlerRole: '损耗审核主管' },
  '复核中→已归档': { handlerName: '区域督导王五', handlerRole: '生鲜超市复核负责人' },
  '复核中→已退回': { handlerName: '采购员张三', handlerRole: '损耗登记员' },
};

function findTransition(currentStatus: string, action: string) {
  const flows = STATUS_FLOW[currentStatus];
  if (!flows) return null;
  return flows.find(f => f.action === action) || null;
}

function validateTransition(record: any, action: string, user: User, version: number) {
  const transition = findTransition(record.status, action);
  if (!transition) {
    throw new ApiErrorClass(409, `当前状态"${record.status}"不支持操作"${action}"`, '状态冲突');
  }

  if (user.role !== transition.requiredRole) {
    throw new ApiErrorClass(403, `需要角色"${transition.requiredRole}"，当前角色为"${user.role}"`, '权限不足');
  }

  if (record.current_handler !== user.displayName) {
    throw new ApiErrorClass(403, `当前处理人不是您，当前处理人为"${record.current_handler}"`, '权限不足');
  }

  if (record.version !== version) {
    throw new ApiErrorClass(409, `版本冲突，当前版本为${record.version}，提交版本为${version}`, '状态冲突');
  }
}

function checkAttachments(recordId: string) {
  const attachments = processingRepo.findAttachmentsByRecordId(recordId);
  const directAttachments = recordRepo.findById(recordId)?.attachments || [];
  if (directAttachments.length === 0 && attachments.length === 0) {
    throw new ApiErrorClass(422, '提交时必须至少上传一个附件', '材料缺失');
  }
}

export function getRecords(filters: {
  status?: string;
  module?: string;
  group?: string;
  keyword?: string;
  handlerRole?: string;
  handlerName?: string;
}): LossRecord[] {
  return recordRepo.findAll(filters);
}

export function getRecordDetail(id: string): LossRecordDetail {
  const detail = recordRepo.findById(id);
  if (!detail) {
    throw new ApiErrorClass(404, '记录不存在', '状态冲突');
  }
  return detail;
}

export function createRecord(data: {
  productName: string;
  productCategory: string;
  lossQuantity: number;
  lossAmount: number;
  lossReason: string;
  businessModule: string;
  deadline: string;
}, user: User): LossRecord {
  const count = recordRepo.findAll({}).length;
  const recordNo = `SH-2026-${String(count + 1).padStart(4, '0')}`;

  return recordRepo.create({
    id: uuidv4(),
    recordNo,
    productName: data.productName,
    productCategory: data.productCategory,
    lossQuantity: data.lossQuantity,
    lossAmount: data.lossAmount,
    lossReason: data.lossReason,
    exceptionType: null,
    status: '待提交',
    businessModule: data.businessModule,
    currentHandler: user.displayName,
    currentHandlerRole: user.role,
    createdBy: user.id,
    deadline: data.deadline,
  });
}

export function submitRecord(id: string, user: User, version: number): LossRecord {
  const raw = recordRepo.getRawById(id);
  if (!raw) throw new ApiErrorClass(404, '记录不存在', '状态冲突');

  validateTransition(raw, 'submit', user, version);
  checkAttachments(id);

  const transition = findTransition(raw.status, 'submit')!;
  const handlerKey = `${raw.status}→${transition.nextStatus}`;
  const handler = HANDLER_TRANSITIONS[handlerKey]!;

  recordRepo.update(id, {
    status: transition.nextStatus,
    currentHandler: handler.handlerName,
    currentHandlerRole: handler.handlerRole,
    exceptionType: null,
  });

  recordRepo.incrementVersion(id);

  processingRepo.createProcessingRecord({
    id: uuidv4(),
    recordId: id,
    handlerName: user.displayName,
    handlerRole: user.role,
    action: '提交',
    opinion: '',
    auditNote: '',
  });

  return recordRepo.findAll({}).find(r => r.id === id)!;
}

export function approveRecord(id: string, user: User, version: number, opinion: string, auditNote: string): LossRecord {
  const raw = recordRepo.getRawById(id);
  if (!raw) throw new ApiErrorClass(404, '记录不存在', '状态冲突');

  validateTransition(raw, 'approve', user, version);

  const transition = findTransition(raw.status, 'approve')!;
  const handlerKey = `${raw.status}→${transition.nextStatus}`;
  const handler = HANDLER_TRANSITIONS[handlerKey]!;

  recordRepo.update(id, {
    status: transition.nextStatus,
    currentHandler: handler.handlerName,
    currentHandlerRole: handler.handlerRole,
    exceptionType: null,
  });

  recordRepo.incrementVersion(id);

  processingRepo.createProcessingRecord({
    id: uuidv4(),
    recordId: id,
    handlerName: user.displayName,
    handlerRole: user.role,
    action: '审核通过',
    opinion: opinion || '',
    auditNote: auditNote || '',
  });

  if (auditNote) {
    auditRepo.create({
      id: uuidv4(),
      recordId: id,
      content: auditNote,
      createdBy: user.id,
    });
  }

  return recordRepo.findAll({}).find(r => r.id === id)!;
}

export function rejectRecord(id: string, user: User, version: number, opinion: string, auditNote: string): LossRecord {
  const raw = recordRepo.getRawById(id);
  if (!raw) throw new ApiErrorClass(404, '记录不存在', '状态冲突');

  validateTransition(raw, 'reject', user, version);

  const transition = findTransition(raw.status, 'reject')!;
  const handlerKey = `${raw.status}→${transition.nextStatus}`;
  const handler = HANDLER_TRANSITIONS[handlerKey]!;

  recordRepo.update(id, {
    status: transition.nextStatus,
    currentHandler: handler.handlerName,
    currentHandlerRole: handler.handlerRole,
    exceptionType: '状态冲突',
  });

  recordRepo.incrementVersion(id);

  processingRepo.createProcessingRecord({
    id: uuidv4(),
    recordId: id,
    handlerName: user.displayName,
    handlerRole: user.role,
    action: '退回',
    opinion: opinion || '',
    auditNote: auditNote || '',
  });

  if (auditNote) {
    auditRepo.create({
      id: uuidv4(),
      recordId: id,
      content: auditNote,
      createdBy: user.id,
    });
  }

  return recordRepo.findAll({}).find(r => r.id === id)!;
}

export function resubmitRecord(id: string, user: User, version: number): LossRecord {
  const raw = recordRepo.getRawById(id);
  if (!raw) throw new ApiErrorClass(404, '记录不存在', '状态冲突');

  validateTransition(raw, 'resubmit', user, version);
  checkAttachments(id);

  const transition = findTransition(raw.status, 'resubmit')!;
  const handlerKey = `${raw.status}→${transition.nextStatus}`;
  const handler = HANDLER_TRANSITIONS[handlerKey]!;

  recordRepo.update(id, {
    status: transition.nextStatus,
    currentHandler: handler.handlerName,
    currentHandlerRole: handler.handlerRole,
    exceptionType: null,
  });

  recordRepo.incrementVersion(id);

  processingRepo.createProcessingRecord({
    id: uuidv4(),
    recordId: id,
    handlerName: user.displayName,
    handlerRole: user.role,
    action: '重新提交',
    opinion: '',
    auditNote: '',
  });

  return recordRepo.findAll({}).find(r => r.id === id)!;
}

export function archiveRecord(id: string, user: User, version: number, opinion: string, auditNote: string): LossRecord {
  const raw = recordRepo.getRawById(id);
  if (!raw) throw new ApiErrorClass(404, '记录不存在', '状态冲突');

  validateTransition(raw, 'archive', user, version);

  const transition = findTransition(raw.status, 'archive')!;
  const handlerKey = `${raw.status}→${transition.nextStatus}`;
  const handler = HANDLER_TRANSITIONS[handlerKey]!;

  recordRepo.update(id, {
    status: transition.nextStatus,
    currentHandler: handler.handlerName,
    currentHandlerRole: handler.handlerRole,
    exceptionType: null,
  });

  recordRepo.incrementVersion(id);

  processingRepo.createProcessingRecord({
    id: uuidv4(),
    recordId: id,
    handlerName: user.displayName,
    handlerRole: user.role,
    action: '归档',
    opinion: opinion || '',
    auditNote: auditNote || '',
  });

  if (auditNote) {
    auditRepo.create({
      id: uuidv4(),
      recordId: id,
      content: auditNote,
      createdBy: user.id,
    });
  }

  return recordRepo.findAll({}).find(r => r.id === id)!;
}

export function supplementRecord(id: string, user: User, data: { fileName: string; fileUrl: string }): LossRecord {
  const raw = recordRepo.getRawById(id);
  if (!raw) throw new ApiErrorClass(404, '记录不存在', '状态冲突');

  if (raw.current_handler !== user.displayName) {
    throw new ApiErrorClass(403, '当前处理人不是您', '权限不足');
  }

  processingRepo.createAttachment({
    id: uuidv4(),
    recordId: id,
    fileName: data.fileName,
    fileUrl: data.fileUrl,
    uploadedBy: user.id,
  });

  return recordRepo.findAll({}).find(r => r.id === id)!;
}

export function batchProcess(ids: string[], action: string, user: User): BatchResult[] {
  const results: BatchResult[] = [];

  for (const id of ids) {
    const raw = recordRepo.getRawById(id);
    if (!raw) {
      results.push({ recordId: id, recordNo: '未知', success: false, reason: '记录不存在' });
      continue;
    }

    const transition = findTransition(raw.status, action);
    if (!transition) {
      results.push({ recordId: id, recordNo: raw.record_no, success: false, reason: `状态"${raw.status}"不支持该操作` });
      continue;
    }

    if (user.role !== transition.requiredRole) {
      results.push({ recordId: id, recordNo: raw.record_no, success: false, reason: '权限不足' });
      continue;
    }

    if (raw.current_handler !== user.displayName) {
      results.push({ recordId: id, recordNo: raw.record_no, success: false, reason: '当前处理人不是您' });
      continue;
    }

    try {
      switch (action) {
        case 'submit':
          submitRecord(id, user, raw.version);
          break;
        case 'approve':
          approveRecord(id, user, raw.version, '', '');
          break;
        case 'reject':
          rejectRecord(id, user, raw.version, '', '');
          break;
        case 'resubmit':
          resubmitRecord(id, user, raw.version);
          break;
        case 'archive':
          archiveRecord(id, user, raw.version, '', '');
          break;
        default:
          results.push({ recordId: id, recordNo: raw.record_no, success: false, reason: '不支持的操作' });
          continue;
      }
      results.push({ recordId: id, recordNo: raw.record_no, success: true, reason: null });
    } catch (e: any) {
      results.push({ recordId: id, recordNo: raw.record_no, success: false, reason: e.message });
    }
  }

  return results;
}

export function getAuditTrail(recordId: string): ProcessingRecord[] {
  return processingRepo.findByRecordId(recordId);
}

export function getWarnings(): { normal: WarningItem[]; nearExpiry: WarningItem[]; overdue: WarningItem[] } {
  const records = recordRepo.findAll({});
  const now = new Date();

  const normal: WarningItem[] = [];
  const nearExpiry: WarningItem[] = [];
  const overdue: WarningItem[] = [];

  for (const record of records) {
    if (record.status === '已归档') continue;

    const deadline = new Date(record.deadline);
    const diffMs = deadline.getTime() - now.getTime();
    const remainingHours = diffMs / (1000 * 60 * 60);

    const item: WarningItem = {
      recordId: record.id,
      recordNo: record.recordNo,
      productName: record.productName,
      currentHandler: record.currentHandler,
      deadline: record.deadline,
      remainingHours: Math.round(remainingHours * 10) / 10,
      group: '正常',
    };

    if (remainingHours < 0) {
      item.group = '逾期';
      overdue.push(item);
    } else if (remainingHours <= 48) {
      item.group = '临期';
      nearExpiry.push(item);
    } else {
      item.group = '正常';
      normal.push(item);
    }
  }

  return { normal, nearExpiry, overdue };
}

export function getStats(): { total: number; byStatus: Record<string, number>; byModule: Record<string, number> } {
  const records = recordRepo.findAll({});
  const byStatus = recordRepo.countByStatus();

  const byModule: Record<string, number> = {};
  for (const record of records) {
    byModule[record.businessModule] = (byModule[record.businessModule] || 0) + 1;
  }

  return {
    total: records.length,
    byStatus,
    byModule,
  };
}

export { ApiErrorClass };
