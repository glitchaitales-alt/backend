import express from 'express';
import MenuItem from '../models/MenuItem.js';

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const { search, isVeg, category } = req.query;
    const filter = { isAvailable: true };

    if (isVeg === 'true') filter.isVeg = true;
    if (isVeg === 'false') filter.isVeg = false;
    if (category) filter.category = category;

    let items;
    if (search?.trim()) {
      items = await MenuItem.find({
        ...filter,
        $or: [
          { name: { $regex: search.trim(), $options: 'i' } },
          { description: { $regex: search.trim(), $options: 'i' } },
          { category: { $regex: search.trim(), $options: 'i' } },
        ],
      }).sort({ category: 1, name: 1 });
    } else {
      items = await MenuItem.find(filter).sort({ category: 1, name: 1 });
    }

    const categories = [...new Set(items.map((i) => i.category))];
    res.json({ items, categories });
  } catch (error) {
    next(error);
  }
});

router.get('/categories', async (req, res, next) => {
  try {
    const categories = await MenuItem.distinct('category', { isAvailable: true });
    res.json({ categories });
  } catch (error) {
    next(error);
  }
});

export default router;
