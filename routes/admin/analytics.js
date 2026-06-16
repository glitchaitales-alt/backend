import express from 'express';
import Order from '../../models/Order.js';
import MenuItem from '../../models/MenuItem.js';
import UserSession from '../../models/UserSession.js';
import Table from '../../models/Table.js';
import { authenticateAdmin } from '../../middleware/auth.js';
import { ORDER_STATUS, PAYMENT_STATUS, PAYMENT_METHOD } from '../../config/constants.js';

const router = express.Router();

router.use(authenticateAdmin);

router.get('/dashboard', async (req, res, next) => {
  try {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(startOfDay);
    startOfWeek.setDate(startOfWeek.getDate() - 7);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      totalOrders,
      todayOrders,
      weekOrders,
      monthOrders,
      liveOrders,
      activeSessions,
      activeTables,
      totalMenuItems,
      revenueAgg,
      todayRevenueAgg,
      paymentMethodAgg,
      statusAgg,
      topItemsAgg,
      hourlyAgg,
    ] = await Promise.all([
      Order.countDocuments({ status: { $ne: ORDER_STATUS.CANCELLED } }),
      Order.countDocuments({ createdAt: { $gte: startOfDay }, status: { $ne: ORDER_STATUS.CANCELLED } }),
      Order.countDocuments({ createdAt: { $gte: startOfWeek }, status: { $ne: ORDER_STATUS.CANCELLED } }),
      Order.countDocuments({ createdAt: { $gte: startOfMonth }, status: { $ne: ORDER_STATUS.CANCELLED } }),
      Order.countDocuments({
        status: { $nin: [ORDER_STATUS.CANCELLED, ORDER_STATUS.SERVED] },
        confirmedAt: { $exists: true },
      }),
      UserSession.countDocuments({ isActive: true, expiresAt: { $gt: now } }),
      Table.countDocuments({ 'currentSession.status': 'active', isActive: true }),
      MenuItem.countDocuments({ isAvailable: true }),
      Order.aggregate([
        { $match: { status: { $ne: ORDER_STATUS.CANCELLED }, paymentStatus: PAYMENT_STATUS.PAID } },
        { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
      ]),
      Order.aggregate([
        {
          $match: {
            createdAt: { $gte: startOfDay },
            status: { $ne: ORDER_STATUS.CANCELLED },
            paymentStatus: PAYMENT_STATUS.PAID,
          },
        },
        { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
      ]),
      Order.aggregate([
        { $match: { status: { $ne: ORDER_STATUS.CANCELLED }, paymentStatus: PAYMENT_STATUS.PAID } },
        { $group: { _id: '$paymentMethod', count: { $sum: 1 }, revenue: { $sum: '$total' } } },
      ]),
      Order.aggregate([
        { $match: { status: { $ne: ORDER_STATUS.CANCELLED } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Order.aggregate([
        { $match: { status: { $ne: ORDER_STATUS.CANCELLED } } },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.name',
            quantity: { $sum: '$items.quantity' },
            revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
          },
        },
        { $sort: { quantity: -1 } },
        { $limit: 10 },
      ]),
      Order.aggregate([
        {
          $match: {
            createdAt: { $gte: startOfWeek },
            status: { $ne: ORDER_STATUS.CANCELLED },
          },
        },
        {
          $group: {
            _id: { $hour: '$createdAt' },
            orders: { $sum: 1 },
            revenue: { $sum: '$total' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    res.json({
      summary: {
        totalOrders,
        todayOrders,
        weekOrders,
        monthOrders,
        liveOrders,
        activeSessions,
        activeTables,
        totalMenuItems,
        totalRevenue: revenueAgg[0]?.total || 0,
        paidOrders: revenueAgg[0]?.count || 0,
        todayRevenue: todayRevenueAgg[0]?.total || 0,
        todayPaidOrders: todayRevenueAgg[0]?.count || 0,
      },
      paymentMethods: paymentMethodAgg,
      orderStatuses: statusAgg,
      topItems: topItemsAgg,
      hourlyOrders: hourlyAgg,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
