const express = require('express');
const router = express.Router();
const QuotationTemplate = require('../models/QuotationTemplate');
const Quotation = require('../models/Quotation');
const { protect, adminOnly } = require('../middleware/auth');

const { sendError } = require('../utils/sendError');

// --- Quotations History ---

router.get('/', protect, async (req, res) => {
  try {
    const filter = {};
    const { category, search, startDate, endDate } = req.query;

    if (category && category !== 'all') {
      filter.category = category;
    }

    if (search && search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { estimateNo: regex },
        { customerName: regex },
        { customerPhone: regex },
        { customerAddress: regex },
      ];
    }

    const start = startDate || req.query.from;
    const end = endDate || req.query.to;

    if (start || end) {
      const dateFilter = {};
      if (start) {
        const s = new Date(start);
        if (!isNaN(s.getTime())) {
          s.setHours(0, 0, 0, 0);
          dateFilter.$gte = s;
        }
      }
      if (end) {
        const e = new Date(end);
        if (!isNaN(e.getTime())) {
          e.setHours(23, 59, 59, 999);
          dateFilter.$lte = e;
        }
      }
      if (Object.keys(dateFilter).length > 0) {
        filter.createdAt = dateFilter;
      }
    }

    const quotations = await Quotation.find(filter)
      .populate('createdBy', 'name')
      .sort({ createdAt: -1 });
    res.json(quotations);
  } catch (err) {
    sendError(res, err);
  }
});

router.post('/', protect, async (req, res) => {
  try {
    const quotation = await Quotation.create({
      ...req.body,
      createdBy: req.user._id
    });
    res.status(201).json(quotation);
  } catch (err) {
    sendError(res, err);
  }
});

router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    await Quotation.findByIdAndDelete(req.params.id);
    res.json({ message: 'Quotation deleted successfully' });
  } catch (err) {
    sendError(res, err);
  }
});

// --- Templates ---

router.get('/templates', protect, async (req, res) => {
  try {
    const templates = await QuotationTemplate.find({ isActive: true }).populate('createdBy', 'name');
    res.json(templates);
  } catch (err) {
    sendError(res, err);
  }
});

router.post('/templates', protect, adminOnly, async (req, res) => {
  try {
    const template = await QuotationTemplate.create({ ...req.body, createdBy: req.user._id });
    res.status(201).json(template);
  } catch (err) {
    sendError(res, err);
  }
});

router.put('/templates/:id', protect, adminOnly, async (req, res) => {
  try {
    const template = await QuotationTemplate.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(template);
  } catch (err) {
    sendError(res, err);
  }
});

router.delete('/templates/:id', protect, adminOnly, async (req, res) => {
  try {
    await QuotationTemplate.findByIdAndUpdate(req.params.id, { isActive: false });
    res.json({ message: 'Template deleted' });
  } catch (err) {
    sendError(res, err);
  }
});

module.exports = router;
