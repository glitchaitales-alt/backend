import mongoose from 'mongoose';
import { TABLE_SESSION_STATUS } from '../config/constants.js';

const tableSchema = new mongoose.Schema(
  {
    tableNumber: { type: Number, required: true, unique: true },
    qrCodeData: { type: String, required: true },
    isActive: { type: Boolean, default: true },
    currentSession: {
      status: {
        type: String,
        enum: Object.values(TABLE_SESSION_STATUS),
        default: TABLE_SESSION_STATUS.ACTIVE,
      },
      openedAt: { type: Date, default: Date.now },
      closedAt: { type: Date },
      closedBy: { type: String },
    },
  },
  { timestamps: true }
);

export default mongoose.model('Table', tableSchema);
