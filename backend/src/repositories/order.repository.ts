import { getDb } from '../db/connection.js';
import { DishOrder, OrderStatus, Priority, ProcessRecord, Attachment, ExceptionReason, ImportBatch } from '../types/index.js';
import { v4 as uuidv4 } from 'uuid';

export class OrderRepository {
  private db = getDb();

  findAll(filters?: {
    status?: OrderStatus;
    priority?: Priority;
    handlerId?: string;
    creatorId?: string;
    deadlineFrom?: string;
    deadlineTo?: string;
    keyword?: string;
  }): DishOrder[] {
    let sql = 'SELECT * FROM DISH_ORDER WHERE 1=1';
    const params: any[] = [];

    if (filters?.status) {
      sql += ' AND status = ?';
      params.push(filters.status);
    }
    if (filters?.priority) {
      sql += ' AND priority = ?';
      params.push(filters.priority);
    }
    if (filters?.handlerId) {
      sql += ' AND current_handler_id = ?';
      params.push(filters.handlerId);
    }
    if (filters?.creatorId) {
      sql += ' AND creator_id = ?';
      params.push(filters.creatorId);
    }
    if (filters?.deadlineFrom) {
      sql += ' AND deadline >= ?';
      params.push(filters.deadlineFrom);
    }
    if (filters?.deadlineTo) {
      sql += ' AND deadline <= ?';
      params.push(filters.deadlineTo);
    }
    if (filters?.keyword) {
      sql += ' AND (title LIKE ? OR dish_name LIKE ? OR order_no LIKE ?)';
      const keyword = `%${filters.keyword}%`;
      params.push(keyword, keyword, keyword);
    }

    sql += ' ORDER BY created_at DESC';
    return this.db.prepare(sql).all(...params) as DishOrder[];
  }

  findById(id: string): DishOrder | undefined {
    return this.db.prepare('SELECT * FROM DISH_ORDER WHERE id = ?').get(id) as DishOrder | undefined;
  }

  findByOrderNo(orderNo: string): DishOrder | undefined {
    return this.db.prepare('SELECT * FROM DISH_ORDER WHERE order_no = ?').get(orderNo) as DishOrder | undefined;
  }

  findByTitle(title: string): DishOrder | undefined {
    return this.db.prepare('SELECT * FROM DISH_ORDER WHERE title = ?').get(title) as DishOrder | undefined;
  }

  create(order: Omit<DishOrder, 'id' | 'created_at' | 'updated_at' | 'version'>): DishOrder {
    const id = uuidv4();
    const now = new Date().toISOString();
    const version = 1;

    this.db.prepare(`
      INSERT INTO DISH_ORDER (
        id, order_no, title, status, priority, creator_id, creator_name,
        current_handler_id, current_handler_name, deadline, version,
        dish_name, dish_category, recipe, dish_image, cost_price, sale_price,
        gross_margin, promotion_strategy, store_scope, launch_date, sale_period,
        import_batch_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, order.order_no, order.title, order.status, order.priority,
      order.creator_id, order.creator_name, order.current_handler_id,
      order.current_handler_name, order.deadline, version,
      order.dish_name, order.dish_category, order.recipe, order.dish_image,
      order.cost_price, order.sale_price, order.gross_margin,
      order.promotion_strategy, order.store_scope, order.launch_date,
      order.sale_period, order.import_batch_id, now, now
    );

    return this.findById(id)!;
  }

  update(id: string, updates: Partial<DishOrder>): DishOrder {
    const now = new Date().toISOString();
    const currentOrder = this.findById(id)!;
    const newVersion = currentOrder.version + 1;

    const fields: string[] = [];
    const params: any[] = [];

    Object.entries(updates).forEach(([key, value]) => {
      if (key !== 'id' && key !== 'version' && key !== 'created_at') {
        fields.push(`${key} = ?`);
        params.push(value);
      }
    });

    fields.push('version = ?');
    params.push(newVersion);
    fields.push('updated_at = ?');
    params.push(now);
    params.push(id);

    this.db.prepare(`UPDATE DISH_ORDER SET ${fields.join(', ')} WHERE id = ?`).run(...params);

    return this.findById(id)!;
  }

  updateStatus(id: string, newStatus: OrderStatus, newHandlerId: string, newHandlerName: string): DishOrder {
    return this.update(id, {
      status: newStatus,
      current_handler_id: newHandlerId,
      current_handler_name: newHandlerName,
    });
  }

  getStatistics(): { [key: string]: number } {
    const result = this.db.prepare(`
      SELECT status, COUNT(*) as count FROM DISH_ORDER GROUP BY status
    `).all() as { status: string; count: number }[];

    const stats: { [key: string]: number } = {
      DRAFT: 0, PENDING_SUBMIT: 0, PENDING_VERIFY: 0, VERIFIED: 0,
      PENDING_REVIEW: 0, ARCHIVED: 0, REJECTED: 0, EXCEPTION: 0,
    };

    result.forEach(row => {
      stats[row.status] = row.count;
    });

    return stats;
  }

  addRecord(record: Omit<ProcessRecord, 'id' | 'created_at'>): ProcessRecord {
    const id = uuidv4();
    const now = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO PROCESS_RECORD (
        id, order_id, operator_id, operator_name, operator_role, action,
        from_status, to_status, remark, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, record.order_id, record.operator_id, record.operator_name,
      record.operator_role, record.action, record.from_status,
      record.to_status, record.remark, now
    );

    return this.db.prepare('SELECT * FROM PROCESS_RECORD WHERE id = ?').get(id) as ProcessRecord;
  }

  getRecords(orderId: string): ProcessRecord[] {
    return this.db.prepare(`
      SELECT * FROM PROCESS_RECORD WHERE order_id = ? ORDER BY created_at DESC
    `).all(orderId) as ProcessRecord[];
  }

  addAttachment(attachment: Omit<Attachment, 'id' | 'uploaded_at'>): Attachment {
    const id = uuidv4();
    const now = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO ATTACHMENT (
        id, order_id, file_name, file_type, file_size, file_path,
        evidence_type, uploaded_by, uploaded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, attachment.order_id, attachment.file_name, attachment.file_type,
      attachment.file_size, attachment.file_path, attachment.evidence_type,
      attachment.uploaded_by, now
    );

    return this.db.prepare('SELECT * FROM ATTACHMENT WHERE id = ?').get(id) as Attachment;
  }

  getAttachments(orderId: string): Attachment[] {
    return this.db.prepare(`
      SELECT * FROM ATTACHMENT WHERE order_id = ? ORDER BY uploaded_at DESC
    `).all(orderId) as Attachment[];
  }

  addException(exception: Omit<ExceptionReason, 'id' | 'created_at'>): ExceptionReason {
    const id = uuidv4();
    const now = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO EXCEPTION_REASON (
        id, order_id, type, message, operator_id, resolved, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, exception.order_id, exception.type, exception.message,
      exception.operator_id, exception.resolved ? 1 : 0, now
    );

    return this.db.prepare('SELECT * FROM EXCEPTION_REASON WHERE id = ?').get(id) as ExceptionReason;
  }

  getExceptions(orderId: string): ExceptionReason[] {
    return this.db.prepare(`
      SELECT * FROM EXCEPTION_REASON WHERE order_id = ? ORDER BY created_at DESC
    `).all(orderId) as ExceptionReason[];
  }

  createBatch(batch: Omit<ImportBatch, 'id' | 'created_at'>): ImportBatch {
    const id = uuidv4();
    const now = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO IMPORT_BATCH (
        id, batch_no, source, total_count, success_count, fail_count,
        imported_by, conflict_details, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, batch.batch_no, batch.source, batch.total_count,
      batch.success_count, batch.fail_count, batch.imported_by,
      batch.conflict_details, now
    );

    return this.db.prepare('SELECT * FROM IMPORT_BATCH WHERE id = ?').get(id) as ImportBatch;
  }

  findBatchById(id: string): ImportBatch | undefined {
    return this.db.prepare('SELECT * FROM IMPORT_BATCH WHERE id = ?').get(id) as ImportBatch | undefined;
  }

  findBatchByNo(batchNo: string): ImportBatch | undefined {
    return this.db.prepare('SELECT * FROM IMPORT_BATCH WHERE batch_no = ?').get(batchNo) as ImportBatch | undefined;
  }

  updateBatch(id: string, updates: Partial<ImportBatch>): ImportBatch | undefined {
    const fields: string[] = [];
    const params: any[] = [];

    Object.entries(updates).forEach(([key, value]) => {
      if (key !== 'id' && key !== 'created_at') {
        fields.push(`${key} = ?`);
        params.push(value);
      }
    });

    if (fields.length === 0) return this.findBatchById(id);

    params.push(id);
    this.db.prepare(`UPDATE IMPORT_BATCH SET ${fields.join(', ')} WHERE id = ?`).run(...params);

    return this.findBatchById(id);
  }

  hasAttachmentOfType(orderId: string, evidenceType: string): boolean {
    const result = this.db.prepare(`
      SELECT COUNT(*) as count FROM ATTACHMENT WHERE order_id = ? AND evidence_type = ?
    `).get(orderId, evidenceType) as { count: number };
    return result.count > 0;
  }
}
