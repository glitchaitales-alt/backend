import jwt from 'jsonwebtoken';
import UserSession from '../models/UserSession.js';
import Table from '../models/Table.js';
import { TABLE_SESSION_STATUS } from '../config/constants.js';

export const authenticateUser = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const token = authHeader.split(' ')[1];
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_USER_SECRET);
    } catch {
      return res.status(401).json({ message: 'Session expired or invalid. Please login again.' });
    }

    const session = await UserSession.findById(decoded.sessionId);
    if (!session || !session.isActive) {
      return res.status(401).json({ message: 'Session not found or inactive' });
    }

    if (session.sessionToken !== decoded.sessionToken) {
      return res.status(401).json({ message: 'Invalid session token' });
    }

    if (new Date() > session.expiresAt) {
      session.isActive = false;
      await session.save();
      return res.status(401).json({ message: 'Session expired. Please login again.' });
    }

    const table = await Table.findById(session.tableId);
    if (!table || !table.isActive) {
      return res.status(403).json({ message: 'Table is not available' });
    }

    if (table.currentSession.status === TABLE_SESSION_STATUS.CLOSED) {
      session.isActive = false;
      await session.save();
      return res.status(403).json({
        message: 'This table session has been closed by admin. Please scan QR again after approval.',
        code: 'TABLE_CLOSED',
      });
    }

    req.userSession = session;
    req.table = table;
    next();
  } catch (error) {
    next(error);
  }
};

export const authenticateAdmin = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Admin authentication required' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_ADMIN_SECRET);
    req.admin = decoded;
    next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired admin token' });
  }
};
