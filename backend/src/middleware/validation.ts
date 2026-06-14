import { Request, Response, NextFunction } from 'express';
import { getDb } from '../db/connection.js';
import { DishOrder, ExceptionType } from '../types/index.js';
import { v4 as uuidv4 } from 'uuid';

export const validateOrderVersion = (req: Request, res: Response, next: NextFunction) => {
  const { id } = req.params;
  const { version } = req.body;

  if (!id) return next();

  const db = getDb();
  const order = db.prepare('SELECT * FROM DISH_ORDER WHERE id = ?').get(id) as DishOrder | undefined;

  if (!order) {
    return res.status(404).json({
      success: false,
      error: {
        type: 'DATA_CONFLICT',
        message: '单据不存在',
      },
    });
  }

  if (version !== undefined && order.version > version) {
    const exceptionId = uuidv4();
    db.prepare(`
      INSERT INTO EXCEPTION_REASON (id, order_id, type, message, operator_id, resolved)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      exceptionId,
      id,
      'VERSION_EXPIRED' as ExceptionType,
      `版本冲突：页面版本${version}，后端版本${order.version}，请刷新页面`,
      req.user?.userId || 'system',
      0
    );

    return res.status(409).json({
      success: false,
      error: {
        type: 'VERSION_EXPIRED',
        message: `页面数据已过期，当前版本为 v${order.version}，请刷新页面后重试`,
      },
      data: {
        currentVersion: order.version,
        pageVersion: version,
      },
    });
  }

  if (req.method === 'PUT' || req.method === 'POST') {
    if (req.body.status && req.body.status !== order.status) {
      const exceptionId = uuidv4();
      db.prepare(`
        INSERT INTO EXCEPTION_REASON (id, order_id, type, message, operator_id, resolved)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        exceptionId,
        id,
        'STATUS_CONFLICT' as ExceptionType,
        `状态冲突：页面状态${req.body.status}，后端状态${order.status}`,
        req.user?.userId || 'system',
        0
      );

      return res.status(409).json({
        success: false,
        error: {
          type: 'STATUS_CONFLICT',
          message: `状态冲突：页面状态为"${req.body.status}"，后端当前状态为"${order.status}"，请刷新页面`,
        },
        data: {
          currentStatus: order.status,
          pageStatus: req.body.status,
        },
      });
    }
  }

  next();
};

export const validateOrderStatus = (allowedActions: Record<string, string[]>) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const { id } = req.params;
    const action = req.path.split('/').pop()?.toUpperCase() || '';

    if (!id || !action) return next();

    const db = getDb();
    const order = db.prepare('SELECT * FROM DISH_ORDER WHERE id = ?').get(id) as DishOrder | undefined;

    if (!order) return next();

    const allowedStatuses = allowedActions[action] || [];

    if (allowedStatuses.length > 0 && !allowedStatuses.includes(order.status)) {
      const exceptionId = uuidv4();
      db.prepare(`
        INSERT INTO EXCEPTION_REASON (id, order_id, type, message, operator_id, resolved)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        exceptionId,
        id,
        'STATUS_CONFLICT' as ExceptionType,
        `操作"${action}"不允许在状态"${order.status}"下执行`,
        req.user?.userId || 'system',
        0
      );

      return res.status(400).json({
        success: false,
        error: {
          type: 'STATUS_CONFLICT',
          message: `当前单据状态为"${order.status}"，不允许执行"${action}"操作`,
        },
      });
    }

    next();
  };
};

export const validateHandler = (req: Request, res: Response, next: NextFunction) => {
  const { id } = req.params;

  if (!id || !req.user) return next();

  const db = getDb();
  const order = db.prepare('SELECT * FROM DISH_ORDER WHERE id = ?').get(id) as DishOrder | undefined;

  if (!order) return next();

  if (order.current_handler_id !== req.user.userId) {
    const exceptionId = uuidv4();
    db.prepare(`
      INSERT INTO EXCEPTION_REASON (id, order_id, type, message, operator_id, resolved)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      exceptionId,
      id,
      'PERMISSION_DENIED' as ExceptionType,
      `当前处理人应为${order.current_handler_name}，实际操作人${req.user.name}`,
      req.user.userId,
      0
    );

    return res.status(403).json({
      success: false,
      error: {
        type: 'PERMISSION_DENIED',
        message: `该单据当前处理人为${order.current_handler_name}，您无权操作`,
      },
    });
  }

  next();
};
