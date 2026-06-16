import mongoose from 'mongoose';
import { TABLE_CHANGE_STATUS } from '../config/constants.js';

const tableChangeRequestSchema = new mongoose.Schema(
  {
    userSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'UserSession',
      required: true,
    },
    name: { type: String, required: true },
    phone: { type: String, required: true },
    currentTableId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Table',
      required: true,
    },
    currentTableNumber: { type: Number, required: true },
    requestedTableId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Table',
      required: true,
    },
    requestedTableNumber: { type: Number, required: true },
    status: {
      type: String,
      enum: Object.values(TABLE_CHANGE_STATUS),
      default: TABLE_CHANGE_STATUS.PENDING,
    },
    reviewedBy: { type: String },
    reviewedAt: { type: Date },
    reviewNote: { type: String },
  },
  { timestamps: true }
);

export default mongoose.model('TableChangeRequest', tableChangeRequestSchema);
