import express from 'express';
import { body, validationResult } from 'express-validator';
import Order from '../models/Order.js';
import MenuItem from '../models/MenuItem.js';
import { authenticateUser } from '../middleware/auth.js';
import {
  ORDER_STATUS,
  PAYMENT_STATUS,
  PAYMENT_METHOD,
} from '../config/constants.js';
import { generateOrderNumber, calculateTaxes } from '../utils/helpers.js';
import { emitOrderUpdate, emitOrdersRefresh } from '../services/socketService.js';
import { isOnlinePaymentEnabled } from '../services/settingsService.js';

const router = express.Router();

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: 'Validation failed', errors: errors.array() });
  }
  next();
};

router.get('/', authenticateUser, async (req, res, next) => {
  try {
    const orders = await Order.find({ userSessionId: req.userSession._id })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ orders });
  } catch (error) {
    next(error);
  }
});

router.get('/bill', authenticateUser, async (req, res, next) => {
  try {
    const orders = await Order.find({
      userSessionId: req.userSession._id,
      status: { $ne: ORDER_STATUS.CANCELLED },
    }).lean();

    const billOrders = orders.filter(
      (o) => o.status !== ORDER_STATUS.PENDING || o.confirmedAt
    );

    const subtotal = billOrders.reduce((sum, o) => sum + o.subtotal, 0);
    const taxes = calculateTaxes(subtotal);

    const allPaid = billOrders.length > 0 && billOrders.every(
      (o) => o.paymentStatus === PAYMENT_STATUS.PAID
    );

    res.json({
      orders: billOrders,
      summary: taxes,
      allPaid,
      tableNumber: req.userSession.tableNumber,
      customerName: req.userSession.name,
    });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  authenticateUser,
  [
    body('items').isArray({ min: 1 }),
    body('items.*.menuItemId').notEmpty(),
    body('items.*.quantity').isInt({ min: 1 }),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { items, notes } = req.body;
      const orderItems = [];
      let subtotal = 0;

      for (const item of items) {
        const menuItem = await MenuItem.findById(item.menuItemId);
        if (!menuItem || !menuItem.isAvailable) {
          return res.status(400).json({ message: `Item unavailable: ${item.menuItemId}` });
        }
        const lineTotal = menuItem.price * item.quantity;
        subtotal += lineTotal;
        orderItems.push({
          menuItemId: menuItem._id,
          name: menuItem.name,
          price: menuItem.price,
          quantity: item.quantity,
          isVeg: menuItem.isVeg,
          notes: item.notes || '',
        });
      }

      const taxes = calculateTaxes(subtotal);
      const onlineEnabled = await isOnlinePaymentEnabled();

      const order = await Order.create({
        orderNumber: generateOrderNumber(),
        userSessionId: req.userSession._id,
        tableId: req.userSession.tableId,
        tableNumber: req.userSession.tableNumber,
        customerName: req.userSession.name,
        customerPhone: req.userSession.phone,
        items: orderItems,
        ...taxes,
        status: ORDER_STATUS.PENDING,
        paymentStatus: PAYMENT_STATUS.UNPAID,
        statusHistory: [{ status: ORDER_STATUS.PENDING, changedBy: 'customer' }],
      });

      emitOrderUpdate(order);
      emitOrdersRefresh();

      res.status(201).json({
        order,
        onlinePaymentEnabled: onlineEnabled,
        message: 'Order placed. Confirm in cart to send to kitchen.',
      });
    } catch (error) {
      next(error);
    }
  }
);

router.patch('/:id/confirm', authenticateUser, async (req, res, next) => {
  try {
    const order = await Order.findOne({
      _id: req.params.id,
      userSessionId: req.userSession._id,
    });

    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.status !== ORDER_STATUS.PENDING) {
      return res.status(400).json({ message: 'Order already confirmed' });
    }

    order.status = ORDER_STATUS.CONFIRMED;
    order.confirmedAt = new Date();
    order.statusHistory.push({ status: ORDER_STATUS.CONFIRMED, changedBy: 'customer' });
    await order.save();

    emitOrderUpdate(order);
    emitOrdersRefresh();

    res.json({ order, message: 'Order confirmed and sent to kitchen' });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/payment-method', authenticateUser, async (req, res, next) => {
  try {
    const { paymentMethod } = req.body;
    if (!Object.values(PAYMENT_METHOD).includes(paymentMethod)) {
      return res.status(400).json({ message: 'Invalid payment method' });
    }

    const onlineEnabled = await isOnlinePaymentEnabled();
    if (paymentMethod === PAYMENT_METHOD.ONLINE && !onlineEnabled) {
      return res.status(403).json({ message: 'Online payment is currently disabled' });
    }

    const order = await Order.findOne({
      _id: req.params.id,
      userSessionId: req.userSession._id,
    });

    if (!order) return res.status(404).json({ message: 'Order not found' });

    order.paymentMethod = paymentMethod;
    if (paymentMethod === PAYMENT_METHOD.RECEPTION) {
      order.paymentStatus = PAYMENT_STATUS.UNPAID;
    }
    await order.save();

    res.json({ order });
  } catch (error) {
    next(error);
  }
});

export default router;
