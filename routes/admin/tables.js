import express from 'express';
import { body, validationResult } from 'express-validator';
import Table from '../../models/Table.js';
import UserSession from '../../models/UserSession.js';
import TableChangeRequest from '../../models/TableChangeRequest.js';
import { authenticateAdmin } from '../../middleware/auth.js';
import { TABLE_SESSION_STATUS, TABLE_CHANGE_STATUS } from '../../config/constants.js';
import { buildTableQrUrl } from '../../utils/helpers.js';
import {
  emitTableClosed,
  emitTableChangeResolved,
  emitOrdersRefresh,
} from '../../services/socketService.js';

const router = express.Router();

router.use(authenticateAdmin);

router.get('/', async (req, res, next) => {
  try {
    const tables = await Table.find().sort({ tableNumber: 1 });
    res.json({ tables });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  [body('tableNumber').isInt({ min: 1 })],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ message: 'Validation failed', errors: errors.array() });
      }

      const tableNumber = parseInt(req.body.tableNumber, 10);
      const qrCodeData = buildTableQrUrl(tableNumber, req.body.menuAppUrl);

      const table = await Table.create({
        tableNumber,
        qrCodeData,
        currentSession: { status: TABLE_SESSION_STATUS.ACTIVE, openedAt: new Date() },
      });

      res.status(201).json({ table });
    } catch (error) {
      next(error);
    }
  }
);

router.get('/:id/qr', async (req, res, next) => {
  try {
    const table = await Table.findById(req.params.id);
    if (!table) return res.status(404).json({ message: 'Table not found' });

    const qrUrl = buildTableQrUrl(table.tableNumber, process.env.MENU_APP_URL);
    res.json({ tableNumber: table.tableNumber, qrUrl, qrCodeData: table.qrCodeData || qrUrl });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/close', async (req, res, next) => {
  try {
    const table = await Table.findById(req.params.id);
    if (!table) return res.status(404).json({ message: 'Table not found' });

    table.currentSession = {
      status: TABLE_SESSION_STATUS.CLOSED,
      openedAt: table.currentSession.openedAt,
      closedAt: new Date(),
      closedBy: req.admin.username,
    };
    await table.save();

    await UserSession.updateMany(
      { tableId: table._id, isActive: true },
      { isActive: false }
    );

    emitTableClosed(table);
    emitOrdersRefresh();

    res.json({ message: `Table ${table.tableNumber} closed. New customers can now login.`, table });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/reopen', async (req, res, next) => {
  try {
    const table = await Table.findById(req.params.id);
    if (!table) return res.status(404).json({ message: 'Table not found' });

    table.currentSession = {
      status: TABLE_SESSION_STATUS.ACTIVE,
      openedAt: new Date(),
    };
    table.qrCodeData = buildTableQrUrl(table.tableNumber, process.env.MENU_APP_URL);
    await table.save();

    res.json({ message: `Table ${table.tableNumber} reopened`, table });
  } catch (error) {
    next(error);
  }
});

router.get('/change-requests/pending', async (req, res, next) => {
  try {
    const requests = await TableChangeRequest.find({
      status: TABLE_CHANGE_STATUS.PENDING,
    })
      .sort({ createdAt: -1 })
      .populate('currentTableId requestedTableId');
    res.json({ requests });
  } catch (error) {
    next(error);
  }
});

router.patch('/change-requests/:id/approve', async (req, res, next) => {
  try {
    const request = await TableChangeRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ message: 'Request not found' });
    if (request.status !== TABLE_CHANGE_STATUS.PENDING) {
      return res.status(400).json({ message: 'Request already processed' });
    }

    const session = await UserSession.findById(request.userSessionId);
    if (!session || !session.isActive) {
      return res.status(400).json({ message: 'User session no longer active' });
    }

    session.tableId = request.requestedTableId;
    session.tableNumber = request.requestedTableNumber;
    await session.save();

    request.status = TABLE_CHANGE_STATUS.APPROVED;
    request.reviewedBy = req.admin.username;
    request.reviewedAt = new Date();
    await request.save();

    emitTableChangeResolved(request);

    res.json({ message: 'Table change approved', request, session });
  } catch (error) {
    next(error);
  }
});

router.patch('/change-requests/:id/reject', async (req, res, next) => {
  try {
    const request = await TableChangeRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ message: 'Request not found' });
    if (request.status !== TABLE_CHANGE_STATUS.PENDING) {
      return res.status(400).json({ message: 'Request already processed' });
    }

    request.status = TABLE_CHANGE_STATUS.REJECTED;
    request.reviewedBy = req.admin.username;
    request.reviewedAt = new Date();
    request.reviewNote = req.body.note || '';
    await request.save();

    emitTableChangeResolved(request);

    res.json({ message: 'Table change rejected', request });
  } catch (error) {
    next(error);
  }
});

export default router;
