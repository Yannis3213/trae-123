import { OrderRepository } from '../repositories/order.repository.js';
import { UserRepository } from '../repositories/user.repository.js';
import { AuthService } from './auth.service.js';
import { DishOrder, OrderStatus, Priority, BatchProcessRequest, BatchProcessResult, BatchResultItem, ExceptionType } from '../types/index.js';
import { v4 as uuidv4 } from 'uuid';

export class OrderService {
  private orderRepository = new OrderRepository();
  private userRepository = new UserRepository();
  private authService = new AuthService();

  private generateOrderNo(): string {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    return `DISH-${year}${month}-${random}`;
  }

  getOrders(filters?: {
    status?: OrderStatus;
    priority?: Priority;
    handlerId?: string;
    creatorId?: string;
    deadlineFrom?: string;
    deadlineTo?: string;
    keyword?: string;
  }): DishOrder[] {
    return this.orderRepository.findAll(filters);
  }

  getOrderDetail(id: string): {
    order: DishOrder;
    records: any[];
    attachments: any[];
    exceptions: any[];
    importBatch: any | null;
  } | null {
    const order = this.orderRepository.findById(id);
    if (!order) return null;

    let importBatch = null;
    if (order.import_batch_id) {
      importBatch = this.orderRepository.findBatchById(order.import_batch_id);
    }

    return {
      order,
      records: this.orderRepository.getRecords(id),
      attachments: this.orderRepository.getAttachments(id),
      exceptions: this.orderRepository.getExceptions(id),
      importBatch,
    };
  }

  createOrder(data: Partial<DishOrder>, userId: string, userName: string): DishOrder {
    const orderNo = this.generateOrderNo();
    
    return this.orderRepository.create({
      order_no: orderNo,
      title: data.title || `菜品上新-${orderNo}`,
      status: 'DRAFT' as OrderStatus,
      priority: data.priority || 'MEDIUM' as Priority,
      creator_id: userId,
      creator_name: userName,
      current_handler_id: userId,
      current_handler_name: userName,
      deadline: data.deadline,
      dish_name: data.dish_name,
      dish_category: data.dish_category,
      recipe: data.recipe,
      dish_image: data.dish_image,
      cost_price: data.cost_price,
      sale_price: data.sale_price,
      gross_margin: data.gross_margin,
      promotion_strategy: data.promotion_strategy,
      store_scope: data.store_scope,
      launch_date: data.launch_date,
      sale_period: data.sale_period,
      import_batch_id: data.import_batch_id,
    });
  }

  updateOrder(id: string, data: Partial<DishOrder>, userId: string): DishOrder | null {
    const order = this.orderRepository.findById(id);
    if (!order) return null;

    if (order.status === 'ARCHIVED') {
      this.orderRepository.addException({
        order_id: id,
        type: 'STATUS_CONFLICT',
        message: '已归档单据不允许修改',
        operator_id: userId,
        resolved: false,
      });
      return null;
    }

    return this.orderRepository.update(id, data);
  }

  processAction(
    id: string,
    action: 'SUBMIT' | 'VERIFY' | 'REVIEW' | 'REJECT',
    userId: string,
    userName: string,
    userRole: string,
    remark?: string
  ): { success: boolean; order?: DishOrder; message?: string; errorType?: ExceptionType } {
    const order = this.orderRepository.findById(id);
    if (!order) {
      return { success: false, message: '单据不存在', errorType: 'DATA_CONFLICT' };
    }

    const nextStatus = this.authService.getNextStatus(order.status, action);
    if (!nextStatus) {
      this.orderRepository.addException({
        order_id: id,
        type: 'STATUS_CONFLICT',
        message: `当前状态"${order.status}"不允许执行"${action}"操作`,
        operator_id: userId,
        resolved: false,
      });
      return { success: false, message: `当前状态不允许执行此操作`, errorType: 'STATUS_CONFLICT' };
    }

    const evidenceCheck = this.authService.validateEvidence(id, action, this.orderRepository);
    if (!evidenceCheck.valid) {
      this.orderRepository.addException({
        order_id: id,
        type: 'MISSING_EVIDENCE',
        message: evidenceCheck.message || '缺少必要证据',
        operator_id: userId,
        resolved: false,
      });
      return { success: false, message: evidenceCheck.message, errorType: 'MISSING_EVIDENCE' };
    }

    const nextHandler = this.authService.getNextHandler(order.status, action);
    let newHandlerId = order.current_handler_id;
    let newHandlerName = order.current_handler_name;

    if (nextHandler) {
      const handlers = this.userRepository.findByRole(nextHandler.role);
      if (handlers.length > 0) {
        newHandlerId = handlers[0].id;
        newHandlerName = handlers[0].name;
      }
    }

    if (action === 'SUBMIT' && order.status === 'DRAFT') {
      const qcUsers = this.userRepository.findByRole('QC_SPECIALIST');
      if (qcUsers.length > 0) {
        newHandlerId = qcUsers[0].id;
        newHandlerName = qcUsers[0].name;
      }
    }

    const updatedOrder = this.orderRepository.updateStatus(id, nextStatus as OrderStatus, newHandlerId, newHandlerName);

    this.orderRepository.addRecord({
      order_id: id,
      operator_id: userId,
      operator_name: userName,
      operator_role: userRole as any,
      action: this.authService.getActionLabel(action),
      from_status: order.status,
      to_status: nextStatus as OrderStatus,
      remark,
    });

    return { success: true, order: updatedOrder };
  }

  batchProcess(
    request: BatchProcessRequest,
    userId: string,
    userName: string,
    userRole: string
  ): BatchProcessResult {
    const success: BatchResultItem[] = [];
    const failed: BatchResultItem[] = [];
    const actionLabel = this.authService.getActionLabel(request.action);

    for (const id of request.ids) {
      const order = this.orderRepository.findById(id);
      if (!order) {
        this.orderRepository.addException({
          order_id: id,
          type: 'DATA_CONFLICT',
          message: `批量${actionLabel}失败: 单据不存在，批量操作: ${actionLabel}`,
          operator_id: userId,
          resolved: false,
        });
        failed.push({
          id,
          orderNo: '未知',
          success: false,
          message: '单据不存在',
        });
        continue;
      }

      const result = this.processAction(id, request.action, userId, userName, userRole, request.remark);
      
      if (result.success && result.order) {
        success.push({
          id,
          orderNo: result.order.order_no,
          success: true,
          message: `${actionLabel}成功`,
        });
      } else {
        this.orderRepository.addException({
          order_id: id,
          type: result.errorType || 'DATA_CONFLICT',
          message: `批量${actionLabel}失败: ${result.message}，操作人: ${userName}`,
          operator_id: userId,
          resolved: false,
        });
        failed.push({
          id,
          orderNo: order.order_no,
          success: false,
          message: result.message || '处理失败',
        });
      }
    }

    return { success, failed };
  }

  getStatistics(): { [key: string]: number } {
    return this.orderRepository.getStatistics();
  }

  importBatch(
    batchNo: string,
    source: string,
    ordersData: Partial<DishOrder>[],
    userId: string,
    userName: string
  ): {
    batchId: string;
    batchNo: string;
    totalCount: number;
    successCount: number;
    failCount: number;
    results: (BatchResultItem & { failReason?: string; originalIndex?: number })[];
    conflictDetails?: string;
    existingBatch?: any;
  } {
    const existingBatch = this.orderRepository.findBatchByNo(batchNo);
    const conflicts: string[] = [];
    const success: (BatchResultItem & { failReason?: string; originalIndex?: number })[] = [];
    const failed: (BatchResultItem & { failReason?: string; originalIndex?: number })[] = [];
    const conflictDetailsArr: any[] = [];

    if (existingBatch) {
      conflicts.push(`批次号"${batchNo}"已存在（来源: ${existingBatch.source}），整批拒绝`);

      this.orderRepository.addException({
        order_id: 'BATCH',
        type: 'DUPLICATE_SUBMIT',
        message: `重复批次号"${batchNo}"，来源: ${existingBatch.source}，操作人: ${userName}`,
        operator_id: userId,
        resolved: false,
      });

      for (let i = 0; i < ordersData.length; i++) {
        const orderData = ordersData[i];
        failed.push({
          id: uuidv4(),
          orderNo: orderData.order_no || orderData.title || '未知',
          success: false,
          message: `批次号"${batchNo}"已存在（来源: ${existingBatch.source}），整批拒绝写入`,
          failReason: 'DUPLICATE_BATCH',
          originalIndex: i,
        });
      }

      return {
        batchId: existingBatch.id,
        batchNo: existingBatch.batch_no,
        totalCount: ordersData.length,
        successCount: 0,
        failCount: ordersData.length,
        results: failed,
        conflictDetails: conflicts.join('；'),
        existingBatch: {
          id: existingBatch.id,
          batchNo: existingBatch.batch_no,
          source: existingBatch.source,
          total_count: existingBatch.total_count,
          success_count: existingBatch.success_count,
          fail_count: existingBatch.fail_count,
          imported_by: existingBatch.imported_by,
          created_at: existingBatch.created_at,
          conflict_details: existingBatch.conflict_details
            ? (() => {
                try { return JSON.parse(existingBatch.conflict_details); } catch { return [existingBatch.conflict_details]; }
              })()
            : undefined,
        },
      };
    }

    const batch = this.orderRepository.createBatch({
      batch_no: batchNo,
      source,
      total_count: ordersData.length,
      success_count: 0,
      fail_count: 0,
      imported_by: userId,
      conflict_details: null,
    });

    for (let i = 0; i < ordersData.length; i++) {
      const orderData = ordersData[i];
      const originalIndex = i;

      try {
        let existingOrder: DishOrder | undefined;
        let dupField: string | undefined;

        if (orderData.order_no) {
          existingOrder = this.orderRepository.findByOrderNo(orderData.order_no);
          dupField = 'order_no';
        }
        if (!existingOrder && orderData.title) {
          existingOrder = this.orderRepository.findByTitle(orderData.title);
          if (existingOrder) dupField = 'title';
        }

        if (existingOrder) {
          const conflictInfo = {
            originalIndex,
            orderNo: orderData.order_no || '',
            title: orderData.title || '',
            existingOrderId: existingOrder.id,
            existingOrderNo: existingOrder.order_no,
            dupField: dupField || 'title',
            diffFields: Object.keys(orderData).filter(k => {
              const v1 = (orderData as any)[k];
              const v2 = (existingOrder as any)[k];
              return v1 !== undefined && v1 !== null && v1 !== '' && String(v1) !== String(v2);
            }),
          };
          conflictDetailsArr.push(conflictInfo);

          const msg = `单据"${orderData.title || orderData.order_no}"与现有${existingOrder.order_no}冲突（字段: ${dupField},差异${conflictInfo.diffFields.slice(0,3).join('/') || '无明显差异'}`;
          conflicts.push(msg);

          this.orderRepository.addException({
            order_id: existingOrder.id,
            type: 'DATA_CONFLICT',
            message: `导入冲突: ${msg}`,
            operator_id: userId,
            resolved: false,
          });

          failed.push({
            id: uuidv4(),
            orderNo: orderData.order_no || orderData.title || '未知',
            success: false,
            message: `数据冲突：${msg}`,
            failReason: 'DUPLICATE_ORDER',
            originalIndex,
          });
          continue;
        }

        const orderDataWithBatch = { ...orderData, import_batch_id: batch.id };
        const order = this.createOrder(orderDataWithBatch, userId, userName);

        this.orderRepository.addException({
          order_id: order.id,
          type: 'DATA_CONFLICT',
          message: `批量导入创建成功，批次号: ${batchNo}，来源: ${source}`,
          operator_id: userId,
          resolved: true,
        });

        this.orderRepository.addRecord({
          order_id: order.id,
          operator_id: userId,
          operator_name: userName,
          operator_role: 'IMPORT' as any,
          action: '批量导入',
          from_status: '' as any,
          to_status: 'DRAFT' as any,
          remark: `通过批次${batchNo}导入创建，来源: ${source}`,
        });

        success.push({
          id: order.id,
          orderNo: order.order_no,
          success: true,
          message: '导入成功',
          originalIndex,
        });
      } catch (error: any) {
        const msg = error.message || '未知错误';
        conflictDetailsArr.push({
          originalIndex,
          orderNo: orderData.order_no || '',
          title: orderData.title || '',
          error: msg,
        });
        conflicts.push(`第${i + 1}行: ${orderData.title || orderData.order_no || '未知'} - ${msg}`);

        this.orderRepository.addException({
          order_id: 'IMPORT',
          type: 'DATA_CONFLICT',
          message: `导入行失败: ${orderData.title || '未知'} - ${msg}`,
          operator_id: userId,
          resolved: false,
        });

        failed.push({
          id: uuidv4(),
          orderNo: orderData.order_no || orderData.title || '未知',
          success: false,
          message: msg,
          failReason: 'CREATE_ERROR',
          originalIndex,
        });
      }
    }

    const finalConflictDetails = JSON.stringify({
      summary: conflicts,
      details: conflictDetailsArr,
    });

    this.orderRepository.updateBatch(batch.id, {
      success_count: success.length,
      fail_count: failed.length,
      conflict_details: finalConflictDetails,
    });

    return {
      batchId: batch.id,
      batchNo: batch.batch_no,
      totalCount: ordersData.length,
      successCount: success.length,
      failCount: failed.length,
      results: [...success, ...failed],
      conflictDetails: conflicts.join('；'),
    };
  }

  getBatch(batchId: string): any {
    return this.orderRepository.findBatchById(batchId);
  }
}
