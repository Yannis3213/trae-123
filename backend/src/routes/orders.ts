import { Hono } from 'hono';
import { OrderService } from '../services/order-service.js';
import { authMiddleware } from '../middleware/auth.js';
import { ApiResponse, OrderStatus, WarningLevel, UserRole, BatchResponse, RectificationOrderDTO, PaginatedResponse } from '../types.js';

const orders = new Hono();
const orderService = new OrderService();

orders.use('*', authMiddleware());

orders.get('/', async (c) => {
  const auth = c.get('auth');
  const status = c.req.query('status') as OrderStatus | undefined;
  const warningLevel = c.req.query('warningLevel') as WarningLevel | undefined;
  const assigneeId = c.req.query('assigneeId');
  const keyword = c.req.query('keyword');
  const page = parseInt(c.req.query('page') || '1');
  const pageSize = parseInt(c.req.query('pageSize') || '10');

  const result = orderService.getOrders({
    status,
    warningLevel,
    assigneeId,
    keyword,
    page,
    pageSize,
  });

  return c.json<ApiResponse<PaginatedResponse<RectificationOrderDTO>>>({
    success: true,
    data: result,
    message: '',
    currentRole: auth.role,
  });
});

orders.post('/', authMiddleware(['clerk']), async (c) => {
  const auth = c.get('auth');
  const body = await c.req.json();

  if (!body.projectName || !body.hazardDescription || !body.dueDate) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少必填字段：项目名称、隐患描述、到期日期',
      currentRole: auth.role,
    }, 400);
  }

  const order = orderService.createOrder({
    projectName: body.projectName,
    hazardDescription: body.hazardDescription,
    dueDate: body.dueDate,
    assigneeId: auth.userId,
  });

  return c.json<ApiResponse<RectificationOrderDTO>>({
    success: true,
    data: order,
    message: '安全整改单创建成功',
    currentRole: auth.role,
  }, 201);
});

orders.get('/batch', async (c) => {
  const auth = c.get('auth');
  return c.json<ApiResponse<null>>({
    success: false,
    data: null,
    message: '请使用 POST 方法进行批量操作',
    currentRole: auth.role,
  }, 405);
});

orders.post('/batch', async (c) => {
  const auth = c.get('auth');
  const body = await c.req.json();

  if (!body.orderIds || !Array.isArray(body.orderIds) || body.orderIds.length === 0) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '请提供要操作的安全整改单ID列表',
      currentRole: auth.role,
    }, 400);
  }

  const action = body.action;
  const validActions = ['correct', 'process', 'inspect', 'review', 'confirm'];

  if (!action || !validActions.includes(action)) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: `无效操作类型，支持的操作：${validActions.join('、')}`,
      currentRole: auth.role,
    }, 400);
  }

  const roleActionMap: Record<string, UserRole[]> = {
    correct: ['clerk'],
    process: ['supervisor'],
    inspect: ['supervisor'],
    review: ['manager'],
    confirm: ['manager'],
  };

  const allowedRoles = roleActionMap[action];
  if (allowedRoles && !allowedRoles.includes(auth.role)) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: `越权操作：当前角色【${auth.role}】无权执行【${action}】操作`,
      currentRole: auth.role,
    }, 403);
  }

  if (!body.versions || typeof body.versions !== 'object') {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少 versions 字段，请提供每张单据的最新版本号',
      currentRole: auth.role,
    }, 400);
  }

  const results = orderService.batchOperation(
    body.orderIds,
    action,
    auth.userId,
    auth.displayName,
    auth.role,
    body.payload || {},
    body.versions
  );

  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;

  return c.json<ApiResponse<BatchResponse>>({
    success: true,
    data: {
      results,
      successCount,
      failCount,
    },
    message: `批量操作完成：成功${successCount}条，失败${failCount}条`,
    currentRole: auth.role,
  });
});

orders.get('/:id', async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');
  if (!id) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少安全整改单ID',
      currentRole: auth.role,
    }, 400);
  }

  const order = orderService.getOrderById(id);

  if (!order) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '安全整改单不存在',
      currentRole: auth.role,
    }, 404);
  }

  return c.json<ApiResponse<RectificationOrderDTO>>({
    success: true,
    data: order,
    message: '',
    currentRole: auth.role,
  });
});

orders.put('/:id/correct', authMiddleware(['clerk']), async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');
  if (!id) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少安全整改单ID',
      currentRole: auth.role,
    }, 400);
  }

  const body = await c.req.json();
  if (body.version === undefined || body.version === null) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少 version 字段，请提供单据当前版本号',
      currentRole: auth.role,
    }, 400);
  }

  const result = orderService.correctOrder(id, auth.userId, auth.displayName, auth.role, {
    evidence: body.evidence,
    correctionNote: body.correctionNote,
    exceptionReason: body.exceptionReason,
    version: body.version,
  });

  if (!result.success) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: result.reason || '补正失败',
      currentRole: auth.role,
    }, 400);
  }

  return c.json<ApiResponse<RectificationOrderDTO>>({
    success: true,
    data: result.order!,
    message: '补正成功',
    currentRole: auth.role,
  });
});

orders.put('/:id/process', authMiddleware(['supervisor']), async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');
  if (!id) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少安全整改单ID',
      currentRole: auth.role,
    }, 400);
  }

  const body = await c.req.json();
  if (body.version === undefined || body.version === null) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少 version 字段，请提供单据当前版本号',
      currentRole: auth.role,
    }, 400);
  }
  if (body.approved === undefined || body.approved === null) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少 approved 字段，请选择通过或驳回',
      currentRole: auth.role,
    }, 400);
  }

  const result = orderService.processOrder(id, auth.userId, auth.displayName, auth.role, {
    approved: body.approved,
    exceptionReason: body.exceptionReason,
    version: body.version,
  });

  if (!result.success) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: result.reason || '办理失败',
      currentRole: auth.role,
    }, 400);
  }

  return c.json<ApiResponse<RectificationOrderDTO>>({
    success: true,
    data: result.order!,
    message: result.order!.status === 'inspecting' ? '审核通过，已推进到核验中' : '审核驳回',
    currentRole: auth.role,
  });
});

orders.put('/:id/inspect', authMiddleware(['supervisor']), async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');
  if (!id) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少安全整改单ID',
      currentRole: auth.role,
    }, 400);
  }

  const body = await c.req.json();
  if (body.version === undefined || body.version === null) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少 version 字段，请提供单据当前版本号',
      currentRole: auth.role,
    }, 400);
  }
  if (body.passed === undefined || body.passed === null) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少 passed 字段，请选择合格或不合格',
      currentRole: auth.role,
    }, 400);
  }

  const result = orderService.inspectOrder(id, auth.userId, auth.displayName, auth.role, {
    passed: body.passed,
    exceptionReason: body.exceptionReason,
    version: body.version,
  });

  if (!result.success) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: result.reason || '复查销项失败',
      currentRole: auth.role,
    }, 400);
  }

  return c.json<ApiResponse<RectificationOrderDTO>>({
    success: true,
    data: result.order!,
    message: result.order!.status === 'completed' ? '复查销项通过，核验完成' : '复查销项不通过',
    currentRole: auth.role,
  });
});

orders.put('/:id/review', authMiddleware(['manager']), async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');
  if (!id) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少安全整改单ID',
      currentRole: auth.role,
    }, 400);
  }

  const body = await c.req.json();
  if (body.version === undefined || body.version === null) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少 version 字段，请提供单据当前版本号',
      currentRole: auth.role,
    }, 400);
  }
  if (body.archived === undefined || body.archived === null) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少 archived 字段，请选择归档或退回',
      currentRole: auth.role,
    }, 400);
  }

  const result = orderService.reviewOrder(id, auth.userId, auth.displayName, auth.role, {
    archived: body.archived,
    remark: body.remark,
    evidence: body.evidence,
    exceptionReason: body.exceptionReason,
    version: body.version,
  });

  if (!result.success) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: result.reason || '复核失败',
      currentRole: auth.role,
    }, 400);
  }

  return c.json<ApiResponse<RectificationOrderDTO>>({
    success: true,
    data: result.order!,
    message: result.order!.status === 'archived' ? '复核归档成功' : '已退回核验中',
    currentRole: auth.role,
  });
});

orders.put('/:id/confirm', authMiddleware(['manager']), async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');
  if (!id) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少安全整改单ID',
      currentRole: auth.role,
    }, 400);
  }

  const body = await c.req.json();
  if (body.version === undefined || body.version === null) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少 version 字段，请提供单据当前版本号',
      currentRole: auth.role,
    }, 400);
  }
  if (body.confirmed === undefined || body.confirmed === null) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少 confirmed 字段，请选择确认或驳回',
      currentRole: auth.role,
    }, 400);
  }

  const result = orderService.confirmOrder(id, auth.userId, auth.displayName, auth.role, {
    confirmed: body.confirmed,
    remark: body.remark,
    evidence: body.evidence,
    exceptionReason: body.exceptionReason,
    version: body.version,
  });

  if (!result.success) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: result.reason || '业主确认失败',
      currentRole: auth.role,
    }, 400);
  }

  return c.json<ApiResponse<RectificationOrderDTO>>({
    success: true,
    data: result.order!,
    message: result.order!.status === 'archived' ? '业主确认归档成功' : '业主退回',
    currentRole: auth.role,
  });
});

orders.get('/:id/logs', async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');
  if (!id) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '缺少安全整改单ID',
      currentRole: auth.role,
    }, 400);
  }

  const logs = orderService.getOperationLogs(id);
  const trails = orderService.getAuditTrails(id);

  return c.json<ApiResponse<{ operationLogs: typeof logs; auditTrails: typeof trails }>>({
    success: true,
    data: {
      operationLogs: logs,
      auditTrails: trails,
    },
    message: '',
    currentRole: auth.role,
  });
});

export default orders;
