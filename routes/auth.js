import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { body, validationResult } from 'express-validator';
import UserSession from '../models/UserSession.js';
import Table from '../models/Table.js';
import TableChangeRequest from '../models/TableChangeRequest.js';
import Admin from '../models/Admin.js';
import { authenticateUser } from '../middleware/auth.js';
import { USER_SESSION_MS, TABLE_SESSION_STATUS, TABLE_CHANGE_STATUS } from '../config/constants.js';
import { generateSessionToken, normalizePhone } from '../utils/helpers.js';
import { emitTableChangeRequest } from '../services/socketService.js';

const router = express.Router();

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: 'Validation failed', errors: errors.array() });
  }
  next();
};

const createUserToken = (session) => {
  return jwt.sign(
    {
      sessionId: session._id.toString(),
      sessionToken: session.sessionToken,
      tableId: session.tableId.toString(),
      tableNumber: session.tableNumber,
    },
    process.env.JWT_USER_SECRET,
    { expiresIn: `${process.env.USER_SESSION_HOURS || 6}h` }
  );
};

// User login / resume session
router.post(
  '/login',
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('phone').trim().notEmpty().withMessage('Phone is required'),
    body('tableNumber').isInt({ min: 1 }).withMessage('Valid table number required'),
  ],
  validate,
  async (req, res, next) => {
    try {
      const name = req.body.name.trim();
      const phone = normalizePhone(req.body.phone);
      const tableNumber = parseInt(req.body.tableNumber, 10);

      if (phone.length !== 10) {
        return res.status(400).json({ message: 'Phone must be a valid 10-digit number' });
      }

      const table = await Table.findOne({ tableNumber, isActive: true });
      if (!table) {
        return res.status(404).json({ message: 'Table not found' });
      }

      if (table.currentSession.status === TABLE_SESSION_STATUS.CLOSED) {
        return res.status(403).json({
          message: 'This table is closed. Please wait for staff to reopen it.',
          code: 'TABLE_CLOSED',
        });
      }

      const expiresAt = new Date(Date.now() + USER_SESSION_MS());

      // Resume existing active session for same phone + table within expiry
      let session = await UserSession.findOne({
        phone,
        tableId: table._id,
        isActive: true,
        expiresAt: { $gt: new Date() },
      });

      if (session) {
        session.name = name;
        session.lastLoginAt = new Date();
        session.expiresAt = expiresAt;
        await session.save();

        const token = createUserToken(session);
        return res.json({
          message: 'Session resumed',
          token,
          session: formatSession(session),
          resumed: true,
        });
      }

      // Check if phone has active session on different table
      const otherTableSession = await UserSession.findOne({
        phone,
        isActive: true,
        expiresAt: { $gt: new Date() },
        tableId: { $ne: table._id },
      });

      if (otherTableSession) {
        return res.status(403).json({
          message: `You have an active session at Table ${otherTableSession.tableNumber}. Request admin approval to switch tables.`,
          code: 'WRONG_TABLE',
          currentTableNumber: otherTableSession.tableNumber,
        });
      }

      // Create new session
      session = await UserSession.create({
        name,
        phone,
        tableId: table._id,
        tableNumber: table.tableNumber,
        sessionToken: generateSessionToken(),
        expiresAt,
      });

      const token = createUserToken(session);
      res.status(201).json({
        message: 'Login successful',
        token,
        session: formatSession(session),
        resumed: false,
      });
    } catch (error) {
      next(error);
    }
  }
);

router.get('/me', authenticateUser, async (req, res) => {
  res.json({ session: formatSession(req.userSession), table: req.table });
});

router.post('/logout', authenticateUser, async (req, res, next) => {
  try {
    // Client-side logout only — session stays active so re-login within 6h resumes it
    res.json({ message: 'Logged out successfully. Re-login with same phone to continue your session.' });
  } catch (error) {
    next(error);
  }
});

// Request table change (created in menu app, approved in admin)
router.post(
  '/table-change-request',
  authenticateUser,
  [body('requestedTableNumber').isInt({ min: 1 })],
  validate,
  async (req, res, next) => {
    try {
      const requestedTableNumber = parseInt(req.body.requestedTableNumber, 10);

      if (requestedTableNumber === req.userSession.tableNumber) {
        return res.status(400).json({ message: 'You are already at this table' });
      }

      const requestedTable = await Table.findOne({
        tableNumber: requestedTableNumber,
        isActive: true,
      });
      if (!requestedTable) {
        return res.status(404).json({ message: 'Requested table not found' });
      }

      if (requestedTable.currentSession.status === TABLE_SESSION_STATUS.CLOSED) {
        return res.status(403).json({ message: 'Requested table is currently closed' });
      }

      const existingPending = await TableChangeRequest.findOne({
        userSessionId: req.userSession._id,
        status: TABLE_CHANGE_STATUS.PENDING,
      });

      if (existingPending) {
        return res.status(409).json({
          message: 'You already have a pending table change request',
          request: existingPending,
        });
      }

      const request = await TableChangeRequest.create({
        userSessionId: req.userSession._id,
        name: req.userSession.name,
        phone: req.userSession.phone,
        currentTableId: req.userSession.tableId,
        currentTableNumber: req.userSession.tableNumber,
        requestedTableId: requestedTable._id,
        requestedTableNumber: requestedTable.tableNumber,
      });

      emitTableChangeRequest(request);
      res.status(201).json({ message: 'Table change request submitted', request });
    } catch (error) {
      next(error);
    }
  }
);

router.get('/table-change-request/status', authenticateUser, async (req, res, next) => {
  try {
    const request = await TableChangeRequest.findOne({
      userSessionId: req.userSession._id,
    }).sort({ createdAt: -1 });

    res.json({ request });
  } catch (error) {
    next(error);
  }
});

// Admin login
router.post(
  '/admin/login',
  [
    body('username').trim().notEmpty(),
    body('password').notEmpty(),
  ],
  validate,
  async (req, res, next) => {
    try {
      const admin = await Admin.findOne({ username: req.body.username.trim() });
      if (!admin) {
        return res.status(401).json({ message: 'Invalid credentials' });
      }

      const valid = await bcrypt.compare(req.body.password, admin.passwordHash);
      if (!valid) {
        return res.status(401).json({ message: 'Invalid credentials' });
      }

      const token = jwt.sign(
        { adminId: admin._id.toString(), username: admin.username },
        process.env.JWT_ADMIN_SECRET,
        { expiresIn: '24h' }
      );

      res.json({ token, admin: { username: admin.username } });
    } catch (error) {
      next(error);
    }
  }
);

function formatSession(session) {
  return {
    id: session._id,
    name: session.name,
    phone: session.phone,
    tableNumber: session.tableNumber,
    tableId: session.tableId,
    expiresAt: session.expiresAt,
    lastLoginAt: session.lastLoginAt,
  };
}

export default router;
