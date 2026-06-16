let ioInstance = null;

export const setIO = (io) => {
  ioInstance = io;
};

export const getIO = () => ioInstance;

export const emitOrderUpdate = (order) => {
  if (ioInstance) {
    ioInstance.emit('order:updated', order);
    ioInstance.emit(`order:table:${order.tableNumber}`, order);
  }
};

export const emitOrdersRefresh = () => {
  if (ioInstance) ioInstance.emit('orders:refresh');
};

export const emitTableChangeRequest = (request) => {
  if (ioInstance) ioInstance.emit('table-change:request', request);
};

export const emitTableChangeResolved = (request) => {
  if (ioInstance) {
    ioInstance.emit('table-change:resolved', request);
    ioInstance.emit(`table-change:user:${request.userSessionId}`, request);
  }
};

export const emitTableClosed = (table) => {
  if (ioInstance) {
    ioInstance.emit('table:closed', table);
    ioInstance.emit(`table:closed:${table.tableNumber}`, table);
  }
};

export const emitSettingsUpdate = (settings) => {
  if (ioInstance) ioInstance.emit('settings:updated', settings);
};
