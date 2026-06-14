import { Request, Response } from 'express';
import { OrderService } from '../services/order.service.js';
import { OrderStatus, Priority } from '../types/index.js';

export class OrderController {
  private orderService = new OrderService();

  getOrders = (req: Request, res: Response) => {
    const {
      status,
      priority,
      handlerId,
      creatorId,
      deadlineFrom,
      deadlineTo,
      keyword,
    } = req.query;

    const filters = {
      status: status as OrderStatus | undefined,
      priority: priority as Priority | undefined,
      handlerId: handlerId as string | undefined,
      creatorId: creatorId as string | undefined,
      deadlineFrom: deadlineFrom as string | undefined,
      deadlineTo: deadlineTo as string | undefined,
      keyword: keyword as string | undefined,
    };

    const orders = this.orderService.getOrders(filters);

    res.json({
      success: true,
      data: orders,
    });
  };

  getOrderDetail = (req: Request, res: Response) => {
    const { id } = req.params;
    const detail = this.orderService.getOrderDetail(id);

    if (!detail) {
      return res.status(404).json({
        success: false,
        error: {
          type: 'DATA_CONFLICT',
          message: '单据不存在',
        },
      });
    }

    res.json({
      success: true,
      data: detail,
    });
  };

  createOrder = (req: Request, res: Response) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          type: 'PERMISSION_DENIED',
          message: '未登录',
        },
      });
    }

    const order = this.orderService.createOrder(
      req.body,
      req.user.userId,
      req.user.name
    );

    res.status(201).json({
      success: true,
      data: order,
      message: '创建成功',
    });
  };

  updateOrder = (req: Request, res: Response) => {
    const { id } = req.params;

    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          type: 'PERMISSION_DENIED',
          message: '未登录',
        },
      });
    }

    const updated = this.orderService.updateOrder(id, req.body, req.user.userId);

    if (!updated) {
      return res.status(400).json({
        success: false,
        error: {
          type: 'STATUS_CONFLICT',
          message: '更新失败，单据可能已归档或不存在',
        },
      });
    }

    res.json({
      success: true,
      data: updated,
      message: '更新成功',
    });
  };

  submitOrder = (req: Request, res: Response) => {
    if (!req.user) return;

    const { id } = req.params;
    const { remark } = req.body;

    const result = this.orderService.processAction(
      id,
      'SUBMIT',
      req.user.userId,
      req.user.name,
      req.user.role,
      remark
    );

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: {
          type: result.errorType,
          message: result.message,
        },
      });
    }

    res.json({
      success: true,
      data: result.order,
      message: '提交成功',
    });
  };

  verifyOrder = (req: Request, res: Response) => {
    if (!req.user) return;

    const { id } = req.params;
    const { remark } = req.body;

    const result = this.orderService.processAction(
      id,
      'VERIFY',
      req.user.userId,
      req.user.name,
      req.user.role,
      remark
    );

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: {
          type: result.errorType,
          message: result.message,
        },
      });
    }

    res.json({
      success: true,
      data: result.order,
      message: '核验通过',
    });
  };

  reviewOrder = (req: Request, res: Response) => {
    if (!req.user) return;

    const { id } = req.params;
    const { remark } = req.body;

    const result = this.orderService.processAction(
      id,
      'REVIEW',
      req.user.userId,
      req.user.name,
      req.user.role,
      remark
    );

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: {
          type: result.errorType,
          message: result.message,
        },
      });
    }

    res.json({
      success: true,
      data: result.order,
      message: '复核通过，已归档',
    });
  };

  rejectOrder = (req: Request, res: Response) => {
    if (!req.user) return;

    const { id } = req.params;
    const { remark } = req.body;

    if (!remark) {
      return res.status(400).json({
        success: false,
        error: {
          type: 'MISSING_EVIDENCE',
          message: '退回操作必须填写原因',
        },
      });
    }

    const result = this.orderService.processAction(
      id,
      'REJECT',
      req.user.userId,
      req.user.name,
      req.user.role,
      remark
    );

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: {
          type: result.errorType,
          message: result.message,
        },
      });
    }

    res.json({
      success: true,
      data: result.order,
      message: '已退回补正',
    });
  };

  batchProcess = (req: Request, res: Response) => {
    if (!req.user) return;

    const result = this.orderService.batchProcess(
      req.body,
      req.user.userId,
      req.user.name,
      req.user.role
    );

    res.json({
      success: true,
      data: result,
      message: `批量处理完成：成功${result.success.length}条，失败${result.failed.length}条`,
    });
  };

  getStatistics = (req: Request, res: Response) => {
    const stats = this.orderService.getStatistics();

    res.json({
      success: true,
      data: stats,
    });
  };

  importBatch = (req: Request, res: Response) => {
    if (!req.user) return;

    const { batchNo, source, orders } = req.body;

    if (!batchNo || !source || !orders || !Array.isArray(orders)) {
      return res.status(400).json({
        success: false,
        error: {
          type: 'DATA_CONFLICT',
          message: '缺少必要参数：batchNo, source, orders',
        },
      });
    }

    const result = this.orderService.importBatch(
      batchNo,
      source,
      orders,
      req.user.userId,
      req.user.name
    );

    res.json({
      success: true,
      data: result,
      message: `导入完成：成功${result.results.success.length}条，失败${result.results.failed.length}条`,
    });
  };

  getBatch = (req: Request, res: Response) => {
    const { batchId } = req.params;
    const batch = this.orderService.getBatch(batchId);

    if (!batch) {
      return res.status(404).json({
        success: false,
        error: {
          type: 'DATA_CONFLICT',
          message: '批次不存在',
        },
      });
    }

    res.json({
      success: true,
      data: batch,
    });
  };
}
