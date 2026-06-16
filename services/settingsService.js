import Settings, { SETTINGS_KEYS } from '../models/Settings.js';

export const getSetting = async (key, defaultValue) => {
  const doc = await Settings.findOne({ key });
  return doc ? doc.value : defaultValue;
};

export const setSetting = async (key, value) => {
  return Settings.findOneAndUpdate(
    { key },
    { value },
    { upsert: true, new: true }
  );
};

export const getAppSettings = async () => {
  const [onlinePaymentEnabled, cafeName, cafeLogoUrl] = await Promise.all([
    getSetting(SETTINGS_KEYS.ONLINE_PAYMENT_ENABLED, false),
    getSetting(SETTINGS_KEYS.CAFE_NAME, process.env.CAFE_NAME || 'Glitch Cafe'),
    getSetting(SETTINGS_KEYS.CAFE_LOGO_URL, process.env.CAFE_LOGO_URL || ''),
  ]);

  return { onlinePaymentEnabled, cafeName, cafeLogoUrl };
};

export const isOnlinePaymentEnabled = async () => {
  return getSetting(SETTINGS_KEYS.ONLINE_PAYMENT_ENABLED, false);
};
