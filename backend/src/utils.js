import dayjs from 'dayjs';
import { URGENCY } from './constants.js';

export function genId(prefix = '') {
  return prefix + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export function computeUrgency(deadline) {
  const now = dayjs();
  const dl = dayjs(deadline);
  const diffHours = dl.diff(now, 'hour');
  if (diffHours < 0) return URGENCY.OVERDUE;
  if (diffHours <= 24) return URGENCY.APPROACHING;
  return URGENCY.NORMAL;
}

export function getOrderDetail(db, orderId, currentUser) {
  const order = db.prepare('SELECT * FROM followup_orders WHERE id = ?').get(orderId);
  if (!order) return null;

  order.urgency = computeUrgency(order.deadline);
  order.canEdit = false;
  order.canHandle = false;

  if (currentUser) {
    if (order.current_handler === currentUser.id && order.status !== 'completed') {
      order.canHandle = true;
    }
    if ((order.status === 'draft' || order.status === 'pending_correction') && order.current_handler === currentUser.id) {
      order.canEdit = true;
    }
  }

  order.attachments = db.prepare('SELECT * FROM attachments WHERE order_id = ? ORDER BY uploaded_at DESC').all(orderId);
  order.records = db.prepare(`
    SELECT pr.*, u.name as handler_name
    FROM processing_records pr
    LEFT JOIN users u ON pr.handler = u.id
    WHERE pr.order_id = ?
    ORDER BY pr.created_at DESC
  `).all(orderId);
  order.auditNotes = db.prepare(`
    SELECT an.*, u.name as created_by_name
    FROM audit_notes an
    LEFT JOIN users u ON an.created_by = u.id
    WHERE an.order_id = ?
    ORDER BY an.created_at DESC
  `).all(orderId);
  order.exceptions = db.prepare(`
    SELECT er.*, u.name as created_by_name
    FROM exception_reasons er
    LEFT JOIN users u ON er.created_by = u.id
    WHERE er.order_id = ?
    ORDER BY er.created_at DESC
  `).all(orderId);

  const users = db.prepare('SELECT id, name, role FROM users').all();
  const userMap = {};
  for (const u of users) userMap[u.id] = u;
  order.responsible_person_name = userMap[order.responsible_person]?.name || order.responsible_person;
  order.current_handler_name = userMap[order.current_handler]?.name || order.current_handler;

  return order;
}

export function validateHandleRequest(order, user, payload) {
  const errors = [];

  if (order.status === 'completed') {
    errors.push('该跟进单已办结，无法继续处理');
  }

  if (order.current_handler !== user.id) {
    errors.push('当前处理人不是您，无权处理此跟进单');
  }

  if (payload.version !== undefined && payload.version !== order.version) {
    errors.push(`版本冲突：当前版本为 v${order.version}，您提交的版本为 v${payload.version}，请刷新后重试`);
  }

  if (payload.responsible_person !== undefined && !payload.responsible_person.trim()) {
    errors.push('责任人不能为空');
  }

  if (payload.deadline !== undefined && !payload.deadline.trim()) {
    errors.push('截止时间不能为空');
  }

  if (!payload.opinion || !payload.opinion.trim()) {
    errors.push('处理意见不能为空');
  }

  if (!payload.audit_note || !payload.audit_note.trim()) {
    errors.push('审计备注不能为空');
  }

  return errors;
}
