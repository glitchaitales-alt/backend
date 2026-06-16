import mongoose from 'mongoose';

const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

export default mongoose.model('Settings', settingsSchema);

export const SETTINGS_KEYS = {
  ONLINE_PAYMENT_ENABLED: 'onlinePaymentEnabled',
  CAFE_NAME: 'cafeName',
  CAFE_LOGO_URL: 'cafeLogoUrl',
};
