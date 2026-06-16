import dotenv from 'dotenv';
import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server } from 'socket.io';
import { connectDB } from './config/db.js';
import { errorHandler } from './middleware/errorHandler.js';
import { setIO } from './services/socketService.js';

import authRoutes from './routes/auth.js';
import menuRoutes from './routes/menu.js';
import orderRoutes from './routes/orders.js';
import paymentRoutes from './routes/payments.js';
import adminTableRoutes from './routes/admin/tables.js';
import adminOrderRoutes from './routes/admin/orders.js';
import adminMenuRoutes from './routes/admin/menuItems.js';
import adminSettingsRoutes from './routes/admin/settings.js';
import adminAnalyticsRoutes from './routes/admin/analytics.js';

dotenv.config();

const app = express();
const server = http.createServer(app);

const corsOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:5174')
  .split(',')
  .map((o) => o.trim());

const io = new Server(server, {
  cors: {
    origin: corsOrigins,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
  },
});

setIO(io);

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  socket.on('join:table', (tableNumber) => {
    socket.join(`table:${tableNumber}`);
  });
  socket.on('join:admin', () => {
    socket.join('admin');
  });
  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

app.use(
  cors({
    origin: corsOrigins,
    credentials: true,
  })
);
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/seed', async (req, res) => {
  try {
    const bcrypt = require('bcryptjs');
    const Admin = require('./models/Admin'); // adjust path
    
    const existing = await Admin.findOne({ email: 'admin@gmail.com' });
    if (existing) return res.json({ message: 'Admin already exists' });

    const hashed = await bcrypt.hash('admin123', 10);
    await Admin.create({
      email: 'admin@gmail.com',
      password: hashed
    });

    res.json({ message: 'Admin seeded successfully ✅' });
  } catch (err) {
    res.json({ error: err.message });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/admin/tables', adminTableRoutes);
app.use('/api/admin/orders', adminOrderRoutes);
app.use('/api/admin/menu-items', adminMenuRoutes);
app.use('/api/admin/settings', adminSettingsRoutes);
app.use('/api/admin/analytics', adminAnalyticsRoutes);

app.use(errorHandler);

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  server.listen(PORT, () => {
    console.log(`Server running on port ${PORT} (${process.env.NODE_ENV || 'development'})`);
  });
});

export default app;
