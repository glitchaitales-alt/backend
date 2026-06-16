import express from 'express';
import { body, validationResult } from 'express-validator';
import Order from '../../models/Order.js';
import { authenticateAdmin } from '../../middleware/auth.js';
import { ORDER_STATUS, PAYMENT_STATUS } from '../../config/constants.js';
import { emitOrderUpdate, emitOrdersRefresh } from '../../services/socketService.js';

const router = express.Router();

router.use(authenticateAdmin);

router.get('/', async (req, res, next) => {
  try {
    const { status, tableNumber } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (tableNumber) filter.tableNumber = parseInt(tableNumber, 10);

    const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(200);
    res.json({ orders });
  } catch (error) {
    next(error);
  }
});

router.get('/live', async (req, res, next) => {
  try {
    const orders = await Order.find({
      status: { $nin: [ORDER_STATUS.CANCELLED, ORDER_STATUS.SERVED] },
      confirmedAt: { $exists: true },
    }).sort({ createdAt: -1 });
    res.json({ orders });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.json({ order });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/status', [body('status').notEmpty()], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: 'Validation failed', errors: errors.array() });
    }

    const { status } = req.body;
    if (!Object.values(ORDER_STATUS).includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    order.status = status;
    order.statusHistory.push({ status, changedBy: req.admin.username });
    await order.save();

    emitOrderUpdate(order);
    emitOrdersRefresh();

    res.json({ order });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/payment', async (req, res, next) => {
  try {
    const { paymentStatus } = req.body;
    if (!Object.values(PAYMENT_STATUS).includes(paymentStatus)) {
      return res.status(400).json({ message: 'Invalid payment status' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    order.paymentStatus = paymentStatus;
    await order.save();

    emitOrderUpdate(order);
    emitOrdersRefresh();

    res.json({ order });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    order.status = ORDER_STATUS.CANCELLED;
    order.statusHistory.push({ status: ORDER_STATUS.CANCELLED, changedBy: req.admin.username });
    await order.save();

    emitOrderUpdate(order);
    emitOrdersRefresh();

    res.json({ message: 'Order cancelled', order });
  } catch (error) {
    next(error);
  }
});

export default router;
