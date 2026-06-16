import express from 'express';
import { body, validationResult } from 'express-validator';
import {
  createRazorpayOrder,
  verifyRazorpaySignature,
  isRazorpayConfigured,
} from '../services/razorpayService.js';
import Order from '../models/Order.js';
import { authenticateUser } from '../middleware/auth.js';
import { PAYMENT_STATUS, PAYMENT_METHOD } from '../config/constants.js';
import { isOnlinePaymentEnabled } from '../services/settingsService.js';
import { emitOrderUpdate, emitOrdersRefresh } from '../services/socketService.js';

const router = express.Router();

router.post('/create-order', authenticateUser, async (req, res, next) => {
  try {
    const onlineEnabled = await isOnlinePaymentEnabled();
    if (!onlineEnabled) {
      return res.status(403).json({ message: 'Online payment is disabled' });
    }

    if (!isRazorpayConfigured()) {
      return res.status(503).json({ message: 'Razorpay is not configured on server' });
    }

    const { orderId } = req.body;
    const order = await Order.findOne({
      _id: orderId,
      userSessionId: req.userSession._id,
    });

    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.paymentStatus === PAYMENT_STATUS.PAID) {
      return res.status(400).json({ message: 'Order already paid' });
    }

    const razorpayOrder = await createRazorpayOrder({
      amount: order.total,
      receipt: order.orderNumber,
      notes: {
        orderId: order._id.toString(),
        tableNumber: String(order.tableNumber),
      },
    });

    order.paymentMethod = PAYMENT_METHOD.ONLINE;
    order.razorpayOrderId = razorpayOrder.id;
    order.paymentStatus = PAYMENT_STATUS.PENDING;
    await order.save();

    res.json({
      razorpayOrderId: razorpayOrder.id,
      amount: order.total,
      currency: 'INR',
      keyId: process.env.RAZORPAY_KEY_ID,
      order,
    });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/verify',
  authenticateUser,
  [
    body('orderId').notEmpty(),
    body('razorpayOrderId').notEmpty(),
    body('razorpayPaymentId').notEmpty(),
    body('razorpaySignature').notEmpty(),
  ],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ message: 'Validation failed', errors: errors.array() });
      }

      const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;

      const valid = verifyRazorpaySignature({
        orderId: razorpayOrderId,
        paymentId: razorpayPaymentId,
        signature: razorpaySignature,
      });

      if (!valid) {
        return res.status(400).json({ message: 'Payment verification failed' });
      }

      const order = await Order.findOne({
        _id: orderId,
        userSessionId: req.userSession._id,
        razorpayOrderId,
      });

      if (!order) return res.status(404).json({ message: 'Order not found' });

      order.paymentStatus = PAYMENT_STATUS.PAID;
      order.razorpayPaymentId = razorpayPaymentId;
      order.razorpaySignature = razorpaySignature;
      await order.save();

      emitOrderUpdate(order);
      emitOrdersRefresh();

      res.json({ message: 'Payment successful', order });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
