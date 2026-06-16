import express from 'express';
import { body, validationResult } from 'express-validator';
import MenuItem from '../../models/MenuItem.js';
import { authenticateAdmin } from '../../middleware/auth.js';

const router = express.Router();

router.use(authenticateAdmin);

router.get('/', async (req, res, next) => {
  try {
    const items = await MenuItem.find().sort({ category: 1, name: 1 });
    res.json({ items });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  [
    body('name').trim().notEmpty(),
    body('price').isFloat({ min: 0 }),
    body('category').trim().notEmpty(),
  ],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ message: 'Validation failed', errors: errors.array() });
      }

      const item = await MenuItem.create(req.body);
      res.status(201).json({ item });
    } catch (error) {
      next(error);
    }
  }
);

router.put('/:id', async (req, res, next) => {
  try {
    const item = await MenuItem.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!item) return res.status(404).json({ message: 'Item not found' });
    res.json({ item });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const item = await MenuItem.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found' });
    res.json({ message: 'Item deleted' });
  } catch (error) {
    next(error);
  }
});

export default router;
