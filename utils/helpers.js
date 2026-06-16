import crypto from 'crypto';
import { CGST_RATE, SGST_RATE } from '../config/constants.js';

export const generateSessionToken = () => crypto.randomBytes(32).toString('hex');

export const generateOrderNumber = () => {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ORD-${ts}-${rand}`;
};

export const normalizePhone = (phone) => phone.replace(/\D/g, '').slice(-10);

export const calculateTaxes = (subtotal) => {
  const cgst = Math.round(subtotal * CGST_RATE * 100) / 100;
  const sgst = Math.round(subtotal * SGST_RATE * 100) / 100;
  const total = Math.round((subtotal + cgst + sgst) * 100) / 100;
  return { subtotal, cgst, sgst, total };
};

export const buildTableQrUrl = (tableNumber, baseUrl) => {
  const menuBase = baseUrl || process.env.MENU_APP_URL || 'http://localhost:5173';
  return `${menuBase}/login?table=${tableNumber}`;
};
