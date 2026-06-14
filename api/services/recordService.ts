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

function getRemainingHours(deadlineStr: string): number {
  const deadline = new Date(deadlineStr);
  const now = new Date();
  return (deadline.getTime() - now.getTime()) / (1000 * 60 * 60);
}

function getWarningGroup(remainingHours: number): WarningGroup | null {
  if (remainingHours < 0) return '逾期';
  if (remainingHours <= 48) return '临期';
  return '正常';
}

function enrichRecord(record: any, user: User | null): LossRecord {
  const remaining = getRemainingHours(record.deadline || record.deadlineStr);
  const group = getWarningGroup(remaining);
  const isOverdue = remaining < 0;
  const isMyTask = user
    ? record.current_handler === user.displayName && record.status !== '已归档'
    : false;
  let canAct = false;
  if (user && isMyTask) {
    const transition = findTransition(record.status, 'submit')
      || findTransition(record.status, 'approve')
      || findTransition(record.status, 'reject')
      || findTransition(record.status, 'resubmit')
      || findTransition(record.status, 'archive');
    if (transition && transition.requiredRole === user.role && !isOverdue) {
      canAct = true;
    }
  }
  return {
    ...record,
    isOverdue,
    warningGroup: group,
    isMyTask,
    canAct,
    remainingHours: Math.round(remaining * 10) / 10,
  } as LossRecord;
}

function validateTransition(record: any, action: string, user: User, version: number) {
  if (record.status === '已归档') {
    throw new ApiErrorClass(409, '记录已归档，不可再操作', '状态冲突');
  }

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

  const remaining = getRemainingHours(record.deadline);
  if (remaining < 0) {
    const hoursPast = Math.abs(Math.round(remaining * 10) / 10);
    throw new ApiErrorClass(422, `已超过截止时间${hoursPast}小时，请在详情中申请延期或回到补正动作`, '时限超期');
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
}, user: User): LossRecord[] {
  const raw = recordRepo.findAll(filters);
  return raw.map((r: any) => {
    const normalized = {
      id: r.id,
      record_no: r.recordNo,
      recordNo: r.recordNo,
      product_name: r.productName,
      productName: r.productName,
      product_category: r.productCategory,
      productCategory: r.productCategory,
      loss_quantity: r.lossQuantity,
      lossQuantity: r.lossQuantity,
      loss_amount: r.lossAmount,
      lossAmount: r.lossAmount,
      loss_reason: r.lossReason,
      lossReason: r.lossReason,
      exception_type: r.exceptionType,
      exceptionType: r.exceptionType,
      status: r.status,
      business_module: r.businessModule,
      businessModule: r.businessModule,
      current_handler: r.currentHandler,
      currentHandler: r.currentHandler,
      current_handler_role: r.currentHandlerRole,
      currentHandlerRole: r.currentHandlerRole,
      created_by: r.createdBy,
      createdBy: r.createdBy,
      deadline: r.deadline,
      deadlineStr: r.deadline,
      version: r.version,
      created_at: r.createdAt,
      createdAt: r.createdAt,
      updated_at: r.updatedAt,
      updatedAt: r.updatedAt,
    };
    return enrichRecord(normalized, user);
  });
}

export function getRecordDetail(id: string, user: User): LossRecordDetail {
  const detail = recordRepo.findById(id);
  if (!detail) {
    throw new ApiErrorClass(404, '记录不存在', '状态冲突');
  }
  const rawForEnrich: any = {
    ...detail,
    record_no: detail.recordNo,
    product_name: detail.productName,
    product_category: detail.productCategory,
    loss_quantity: detail.lossQuantity,
    loss_amount: detail.lossAmount,
    loss_reason: detail.lossReason,
    exception_type: detail.exceptionType,
    business_module: detail.businessModule,
    current_handler: detail.currentHandler,
    current_handler_role: detail.currentHandlerRole,
    created_by: detail.createdBy,
    deadline: detail.deadline,
    deadlineStr: detail.deadline,
    created_at: detail.createdAt,
    updated_at: detail.updatedAt,
  };
  const enriched = enrichRecord(rawForEnrich, user) as any;

  let lastOpinion = '';
  let lastAuditNote = '';
  let lastHandlerName = '';
  let lastHandlerRole = '';
  if (detail.processingRecords && detail.processingRecords.length > 0) {
    const last = detail.processingRecords[detail.processingRecords.length - 1];
    lastOpinion = last.opinion || '';
    lastAuditNote = last.auditNote || '';
    lastHandlerName = last.handlerName;
    lastHandlerRole = last.handlerRole;
  }

  return {
    ...detail,
    isOverdue: enriched.isOverdue,
    warningGroup: enriched.warningGroup,
    isMyTask: enriched.isMyTask,
    canAct: enriched.canAct,
    remainingHours: enriched.remainingHours,
    lastOpinion,
    lastAuditNote,
    lastHandlerName,
    lastHandlerRole,
  };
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

  const created = recordRepo.create({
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

  const normalized: any = {
    ...created,
    record_no: created.recordNo,
    product_name: created.productName,
    product_category: created.productCategory,
    loss_quantity: created.lossQuantity,
    loss_amount: created.lossAmount,
    loss_reason: created.lossReason,
    exception_type: created.exceptionType,
    business_module: created.businessModule,
    current_handler: created.currentHandler,
    current_handler_role: created.currentHandlerRole,
    created_by: created.createdBy,
    deadline: created.deadline,
    deadlineStr: created.deadline,
    created_at: created.createdAt,
    updated_at: created.updatedAt,
  };
  return enrichRecord(normalized, user);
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

  const updated = recordRepo.findAll({}).find(r => r.id === id)!;
  const normalized: any = {
    ...updated,
    record_no: updated.recordNo,
    product_name: updated.productName,
    product_category: updated.productCategory,
    loss_quantity: updated.lossQuantity,
    loss_amount: updated.lossAmount,
    loss_reason: updated.lossReason,
    exception_type: updated.exceptionType,
    business_module: updated.businessModule,
    current_handler: updated.currentHandler,
    current_handler_role: updated.currentHandlerRole,
    created_by: updated.createdBy,
    deadline: updated.deadline,
    deadlineStr: updated.deadline,
    created_at: updated.createdAt,
    updated_at: updated.updatedAt,
  };
  return enrichRecord(normalized, user);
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

  const updated = recordRepo.findAll({}).find(r => r.id === id)!;
  const normalized: any = {
    ...updated,
    record_no: updated.recordNo,
    product_name: updated.productName,
    product_category: updated.productCategory,
    loss_quantity: updated.lossQuantity,
    loss_amount: updated.lossAmount,
    loss_reason: updated.lossReason,
    exception_type: updated.exceptionType,
    business_module: updated.businessModule,
    current_handler: updated.currentHandler,
    current_handler_role: updated.currentHandlerRole,
    created_by: updated.createdBy,
    deadline: updated.deadline,
    deadlineStr: updated.deadline,
    created_at: updated.createdAt,
    updated_at: updated.updatedAt,
  };
  return enrichRecord(normalized, user);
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

  const updated = recordRepo.findAll({}).find(r => r.id === id)!;
  const normalized: any = {
    ...updated,
    record_no: updated.recordNo,
    product_name: updated.productName,
    product_category: updated.productCategory,
    loss_quantity: updated.lossQuantity,
    loss_amount: updated.lossAmount,
    loss_reason: updated.lossReason,
    exception_type: updated.exceptionType,
    business_module: updated.businessModule,
    current_handler: updated.currentHandler,
    current_handler_role: updated.currentHandlerRole,
    created_by: updated.createdBy,
    deadline: updated.deadline,
    deadlineStr: updated.deadline,
    created_at: updated.createdAt,
    updated_at: updated.updatedAt,
  };
  return enrichRecord(normalized, user);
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

  const updated = recordRepo.findAll({}).find(r => r.id === id)!;
  const normalized: any = {
    ...updated,
    record_no: updated.recordNo,
    product_name: updated.productName,
    product_category: updated.productCategory,
    loss_quantity: updated.lossQuantity,
    loss_amount: updated.lossAmount,
    loss_reason: updated.lossReason,
    exception_type: updated.exceptionType,
    business_module: updated.businessModule,
    current_handler: updated.currentHandler,
    current_handler_role: updated.currentHandlerRole,
    created_by: updated.createdBy,
    deadline: updated.deadline,
    deadlineStr: updated.deadline,
    created_at: updated.createdAt,
    updated_at: updated.updatedAt,
  };
  return enrichRecord(normalized, user);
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

  const updated = recordRepo.findAll({}).find(r => r.id === id)!;
  const normalized: any = {
    ...updated,
    record_no: updated.recordNo,
    product_name: updated.productName,
    product_category: updated.productCategory,
    loss_quantity: updated.lossQuantity,
    loss_amount: updated.lossAmount,
    loss_reason: updated.lossReason,
    exception_type: updated.exceptionType,
    business_module: updated.businessModule,
    current_handler: updated.currentHandler,
    current_handler_role: updated.currentHandlerRole,
    created_by: updated.createdBy,
    deadline: updated.deadline,
    deadlineStr: updated.deadline,
    created_at: updated.createdAt,
    updated_at: updated.updatedAt,
  };
  return enrichRecord(normalized, user);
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

  const found = recordRepo.findAll({}).find(r => r.id === id)!;
  const normalized: any = {
    ...found,
    record_no: found.recordNo,
    product_name: found.productName,
    product_category: found.productCategory,
    loss_quantity: found.lossQuantity,
    loss_amount: found.lossAmount,
    loss_reason: found.lossReason,
    exception_type: found.exceptionType,
    business_module: found.businessModule,
    current_handler: found.currentHandler,
    current_handler_role: found.currentHandlerRole,
    created_by: found.createdBy,
    deadline: found.deadline,
    deadlineStr: found.deadline,
    created_at: found.createdAt,
    updated_at: found.updatedAt,
  };
  return enrichRecord(normalized, user);
}

export function batchProcess(ids: string[], action: string, user: User): BatchResult[] {
  const results: BatchResult[] = [];

  for (const id of ids) {
    const raw = recordRepo.getRawById(id);
    if (!raw) {
      results.push({ recordId: id, recordNo: '未知', success: false, reason: '记录不存在' });
      continue;
    }

    if (raw.status === '已归档') {
      results.push({ recordId: id, recordNo: raw.record_no, success: false, reason: '记录已归档' });
      continue;
    }

    const transition = findTransition(raw.status, action);
    if (!transition) {
      results.push({ recordId: id, recordNo: raw.record_no, success: false, reason: `状态"${raw.status}"不支持该操作` });
      continue;
    }

    if (user.role !== transition.requiredRole) {
      results.push({ recordId: id, recordNo: raw.record_no, success: false, reason: '权限不足：角色不匹配' });
      continue;
    }

    if (raw.current_handler !== user.displayName) {
      results.push({ recordId: id, recordNo: raw.record_no, success: false, reason: `当前处理人为"${raw.current_handler}"，非您的待办` });
      continue;
    }

    const remaining = getRemainingHours(raw.deadline);
    if (remaining < 0) {
      recordRepo.update(id, { exceptionType: '时限超期' });
      const hoursPast = Math.abs(Math.round(remaining * 10) / 10);
      results.push({
        recordId: id,
        recordNo: raw.record_no,
        success: false,
        reason: `时限超期：已超过截止时间${hoursPast}小时，请进入详情补正动作并申请延期`,
      });
      continue;
    }

    try {
      switch (action) {
        case 'submit':
          submitRecord(id, user, raw.version);
          break;
        case 'approve':
          approveRecord(id, user, raw.version, '批量审核通过', '批量办理');
          break;
        case 'reject':
          rejectRecord(id, user, raw.version, '批量退回', '批量办理');
          break;
        case 'resubmit':
          resubmitRecord(id, user, raw.version);
          break;
        case 'archive':
          archiveRecord(id, user, raw.version, '批量归档', '批量办理');
          break;
        default:
          results.push({ recordId: id, recordNo: raw.record_no, success: false, reason: '不支持的操作' });
          continue;
      }
      results.push({ recordId: id, recordNo: raw.record_no, success: true, reason: null });
    } catch (e: any) {
      const msg = e.message || '未知错误';
      if (msg.includes('附件')) {
        recordRepo.update(id, { exceptionType: '材料缺失' });
      } else if (msg.includes('版本') || msg.includes('归档') || msg.includes('状态')) {
        recordRepo.update(id, { exceptionType: '状态冲突' });
      }
      results.push({ recordId: id, recordNo: raw.record_no, success: false, reason: msg });
    }
  }

  return results;
}

export function getAuditTrail(recordId: string): ProcessingRecord[] {
  return processingRepo.findByRecordId(recordId);
}

export function getWarnings(user: User, scope: 'all' | 'mine' = 'all'): { normal: WarningItem[]; nearExpiry: WarningItem[]; overdue: WarningItem[] } {
  const all = recordRepo.findAll({});
  const now = new Date();

  const normal: WarningItem[] = [];
  const nearExpiry: WarningItem[] = [];
  const overdue: WarningItem[] = [];

  for (const record of all) {
    if (record.status === '已归档') continue;
    if (scope === 'mine' && record.currentHandler !== user.displayName) continue;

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

  const sortFn = (a: WarningItem, b: WarningItem) => a.remainingHours - b.remainingHours;
  normal.sort(sortFn);
  nearExpiry.sort(sortFn);
  overdue.sort(sortFn);

  return { normal, nearExpiry, overdue };
}

export function getStats(user: User, scope: 'all' | 'mine' = 'all'): {
  total: number;
  byStatus: Record<string, number>;
  byModule: Record<string, number>;
  myPending: number;
  overdueCount: number;
  myByStatus?: Record<string, number>;
  myOverdue?: number;
} {
  const allRecords = recordRepo.findAll({});
  const targetRecords = scope === 'mine'
    ? allRecords.filter(r => r.currentHandler === user.displayName && r.status !== '已归档')
    : allRecords;

  const byStatus: Record<string, number> = {};
  for (const record of allRecords) {
    byStatus[record.status] = (byStatus[record.status] || 0) + 1;
  }

  const byModule: Record<string, number> = {};
  for (const record of targetRecords) {
    byModule[record.businessModule] = (byModule[record.businessModule] || 0) + 1;
  }

  let myPending = 0;
  let overdueCount = 0;
  let myByStatus: Record<string, number> = {};
  let myOverdue = 0;

  for (const record of allRecords) {
    if (record.currentHandler === user.displayName && record.status !== '已归档') {
      myPending++;
      myByStatus[record.status] = (myByStatus[record.status] || 0) + 1;
    }
    const remaining = getRemainingHours(record.deadline);
    if (remaining < 0 && record.status !== '已归档') {
      overdueCount++;
      if (record.currentHandler === user.displayName) {
        myOverdue++;
      }
    }
  }

  return {
    total: targetRecords.length,
    byStatus,
    byModule,
    myPending,
    overdueCount,
    myByStatus,
    myOverdue,
  };
}

export { ApiErrorClass };
