import { Router } from 'express';
import { OrderController } from '../controllers/order.controller.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateOrderVersion, validateOrderStatus, validateHandler } from '../middleware/validation.js';

const router = Router();
const orderController = new OrderController();

router.get('/statistics', authenticate, orderController.getStatistics);

router.get('/', authenticate, orderController.getOrders);
router.post('/', authenticate, requireRole('STORE_MANAGER'), orderController.createOrder);

router.get('/:id', authenticate, orderController.getOrderDetail);
router.put('/:id', authenticate, validateOrderVersion, orderController.updateOrder);

router.post(
  '/:id/submit',
  authenticate,
  requireRole('STORE_MANAGER'),
  validateOrderVersion,
  validateHandler,
  validateOrderStatus({ SUBMIT: ['DRAFT', 'PENDING_SUBMIT', 'REJECTED'] }),
  orderController.submitOrder
);

router.post(
  '/:id/verify',
  authenticate,
  requireRole('QC_SPECIALIST'),
  validateOrderVersion,
  validateHandler,
  validateOrderStatus({ VERIFY: ['PENDING_VERIFY'] }),
  orderController.verifyOrder
);

router.post(
  '/:id/review',
  authenticate,
  requireRole('OPERATIONS_MANAGER'),
  validateOrderVersion,
  validateHandler,
  validateOrderStatus({ REVIEW: ['PENDING_REVIEW'] }),
  orderController.reviewOrder
);

router.post(
  '/:id/reject',
  authenticate,
  validateOrderVersion,
  validateHandler,
  validateOrderStatus({ REJECT: ['PENDING_VERIFY', 'PENDING_REVIEW'] }),
  orderController.rejectOrder
);

router.post('/batch', authenticate, orderController.batchProcess);

router.post('/import', authenticate, requireRole('STORE_MANAGER', 'OPERATIONS_MANAGER'), orderController.importBatch);
router.get('/import/:batchId', authenticate, orderController.getBatch);

export default router;
