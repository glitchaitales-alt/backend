export const USER_SESSION_MS = () =>
  (parseInt(process.env.USER_SESSION_HOURS, 10) || 6) * 60 * 60 * 1000;

export const ORDER_STATUS = {
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  PREPARING: 'preparing',
  READY: 'ready',
  SERVED: 'served',
  CANCELLED: 'cancelled',
};

export const PAYMENT_STATUS = {
  UNPAID: 'unpaid',
  PENDING: 'pending',
  PAID: 'paid',
  FAILED: 'failed',
};

export const PAYMENT_METHOD = {
  RECEPTION: 'reception',
  ONLINE: 'online',
};

export const TABLE_SESSION_STATUS = {
  ACTIVE: 'active',
  CLOSED: 'closed',
};

export const TABLE_CHANGE_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
};

export const CGST_RATE = 0.025;
export const SGST_RATE = 0.025;
