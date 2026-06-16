import express from 'express';
import bcrypt from 'bcryptjs';
import Admin from '../../models/Admin.js';
import { authenticateAdmin } from '../../middleware/auth.js';
import { getAppSettings, setSetting, getSetting } from '../../services/settingsService.js';
import { SETTINGS_KEYS } from '../../models/Settings.js';
import { emitSettingsUpdate } from '../../services/socketService.js';
import { isRazorpayConfigured } from '../../services/razorpayService.js';

const router = express.Router();

router.get('/public', async (req, res, next) => {
  try {
    const settings = await getAppSettings();
    res.json({ settings });
  } catch (error) {
    next(error);
  }
});

router.use(authenticateAdmin);

router.get('/', async (req, res, next) => {
  try {
    const settings = await getAppSettings();
    res.json({
      settings: {
        ...settings,
        razorpayConfigured: isRazorpayConfigured(),
      },
    });
  } catch (error) {
    next(error);
  }
});

router.patch('/payment-toggle', async (req, res, next) => {
  try {
    const { enabled } = req.body;
    if (typeof enabled !== 'boolean') {
      return res.status(400).json({ message: 'enabled must be a boolean' });
    }

    if (enabled && !isRazorpayConfigured()) {
      return res.status(400).json({
        message: 'Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET before enabling online payment',
      });
    }

    await setSetting(SETTINGS_KEYS.ONLINE_PAYMENT_ENABLED, enabled);
    const settings = await getAppSettings();
    emitSettingsUpdate(settings);

    res.json({ message: `Online payment ${enabled ? 'enabled' : 'disabled'}`, settings });
  } catch (error) {
    next(error);
  }
});

router.patch('/cafe', async (req, res, next) => {
  try {
    const { cafeName, cafeLogoUrl } = req.body;
    if (cafeName) await setSetting(SETTINGS_KEYS.CAFE_NAME, cafeName);
    if (cafeLogoUrl !== undefined) await setSetting(SETTINGS_KEYS.CAFE_LOGO_URL, cafeLogoUrl);

    const settings = await getAppSettings();
    emitSettingsUpdate(settings);
    res.json({ settings });
  } catch (error) {
    next(error);
  }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({ message: 'Valid current and new password (min 6 chars) required' });
    }

    const admin = await Admin.findById(req.admin.adminId);
    if (!admin) return res.status(404).json({ message: 'Admin not found' });

    const valid = await bcrypt.compare(currentPassword, admin.passwordHash);
    if (!valid) return res.status(401).json({ message: 'Current password is incorrect' });

    admin.passwordHash = await bcrypt.hash(newPassword, 12);
    await admin.save();

    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
