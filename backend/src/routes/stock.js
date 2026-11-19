const express = require('express');
const router = express.Router();
const StockItem = require('../models/StockItem');
const StockVoucher = require('../models/StockVoucher');
const LoadItemGroup = require('../models/LoadItemGroup');
const {
  protect, stockAccess, stockItemManage, stockTransact, isAdmin,
} = require('../middleware/auth');
const { parsePagination, paginationMeta } = require('../utils/pagination');
const { sendError } = require('../utils/sendError');
const dashCache = require('../utils/dashboardCache');
const { upload, compressAndUpload } = require('../middleware/upload');

// Public route - get active stock items list for Quotation page
router.get('/public/items', async (req, res) => {
  try {
    const items = await StockItem.find({ isActive: true })
      .select('name category unit sellPrice quantity imageUrl')
      .sort({ name: 1 })
      .lean();
    res.json({ items });
  } catch (err) {
    sendError(res, err, 'Could not load public stock items.');
  }
});

// Public route - get active load groups for leads, quotations & bill forms
router.get('/public/groups', async (req, res) => {
  try {
    const groups = await LoadItemGroup.find({ isActive: true })
      .populate('items.item', 'name quantity unit sellPrice purchasePrice')
      .sort({ loadCapacity: 1, name: 1 })
      .lean();
    res.json({ groups });
  } catch (err) {
    sendError(res, err, 'Could not load public load groups.');
  }
});

router.use(protect);

// POST /api/stock/upload-image - Upload an item image
router.post('/upload-image', stockItemManage, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }
    const result = await compressAndUpload(req.file, { folder: 'solarji/stock' });
    res.json({ imageUrl: result.url });
  } catch (err) {
    sendError(res, err, 'Could not upload image.');
  }
});

async function loadStockItemMap(itemIds) {
  const uniqueIds = [...new Set(itemIds.map(String))];
  if (!uniqueIds.length) return new Map();
  const stockItems = await StockItem.find({ _id: { $in: uniqueIds }, isActive: true });
  return new Map(stockItems.map((item) => [String(item._id), item]));
}

function applyVoucherRowChange(changes, stockItem, type, row) {
  const id = String(stockItem._id);
  if (!changes.has(id)) {
    changes.set(id, {
      item: stockItem,
      quantityDelta: 0,
      purchasePrice: undefined,
      sellPrice: undefined,
    });
  }

  const change = changes.get(id);
  const price = type === 'ADD'
    ? (row.price ?? stockItem.purchasePrice)
    : (row.price ?? stockItem.sellPrice);

  const rowQty = Math.round((Number(row.quantity) || 0) * 10000) / 10000;
  const delta = type === 'ADD' ? rowQty : -rowQty;
  change.quantityDelta = Math.round((change.quantityDelta + delta) * 10000) / 10000;
  if (row.price && type === 'ADD') change.purchasePrice = Number(row.price);
  if (row.price && type === 'SELL') change.sellPrice = Number(row.price);

  const gst = Number(row.gst) || 0;
  const total = Math.round(price * rowQty * (1 + gst / 100) * 100) / 100;
  return { price, total, quantity: rowQty };
}

function buildStockBulkOps(changes) {
  return [...changes.entries()].map(([id, change]) => {
    const update = { $inc: { quantity: change.quantityDelta } };
    const $set = {};
    if (change.purchasePrice !== undefined) $set.purchasePrice = change.purchasePrice;
    if (change.sellPrice !== undefined) $set.sellPrice = change.sellPrice;
    if (Object.keys($set).length) update.$set = $set;
    return { updateOne: { filter: { _id: id }, update } };
  });
}

// Stock Items
router.get('/items', stockAccess, async (req, res) => {
  try {
    const isAdminUser = isAdmin(req.user);
    if (req.query.picker === '1') {
      const search = (req.query.search || '').trim();
      const limit = Math.min(1000, Math.max(1, parseInt(req.query.limit, 10) || 1000));
      const filter = { isActive: true };
      if (search) filter.name = { $regex: search, $options: 'i' };
      const selectFields = isAdminUser
        ? 'name quantity unit purchasePrice sellPrice'
        : 'name quantity unit sellPrice';
      const items = await StockItem.find(filter)
        .select(selectFields)
        .sort({ name: 1 })
        .limit(limit)
        .lean();
      return res.json({ items });
    }

    const { page, limit, skip } = parsePagination(req.query, 20, 10000);
    const filter = { isActive: true };
    const search = (req.query.search || '').trim();
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { category: { $regex: search, $options: 'i' } },
      ];
    }

    const query = StockItem.find(filter).sort({ name: 1 }).skip(skip).limit(limit);
    if (!isAdminUser) {
      query.select('-purchasePrice');
    }

    const [items, total] = await Promise.all([
      query,
      StockItem.countDocuments(filter),
    ]);

    res.json({ items, pagination: paginationMeta(page, limit, total) });
  } catch (err) {
    sendError(res, err, 'Could not load stock items.');
  }
});

function duplicateItemMessage(name) {
  return `"${name}" already exists. Edit that item or use Stock Voucher to add quantity.`;
}

router.post('/items', stockItemManage, async (req, res) => {
  try {
    const body = { ...req.body, name: req.body.name?.trim() };
    if (!body.name) return res.status(400).json({ message: 'Item name required' });
    if (body.quantity !== undefined && body.quantity !== '') {
      body.quantity = Math.round(Number(body.quantity) * 10000) / 10000;
    }
    if (body.minQuantity !== undefined && body.minQuantity !== '') {
      body.minQuantity = Math.round(Number(body.minQuantity) * 10000) / 10000;
    }

    const existing = await StockItem.findOne({ name: body.name });
    if (existing) {
      if (existing.isActive) {
        return res.status(409).json({ message: duplicateItemMessage(existing.name) });
      }
      Object.assign(existing, body, { isActive: true });
      await existing.save();
      dashCache.invalidateStock();
      dashCache.invalidateAdmin();
      return res.json(existing);
    }

    const item = await StockItem.create(body);
    dashCache.invalidateStock();
    dashCache.invalidateAdmin();
    res.status(201).json(item);
  } catch (err) {
    sendError(res, err, 'Could not save stock item.');
  }
});

router.put('/items/:id', stockItemManage, async (req, res) => {
  try {
    const body = { ...req.body };
    if (body.name) body.name = body.name.trim();
    if (body.quantity !== undefined && body.quantity !== '') {
      body.quantity = Math.round(Number(body.quantity) * 10000) / 10000;
    }
    if (body.minQuantity !== undefined && body.minQuantity !== '') {
      body.minQuantity = Math.round(Number(body.minQuantity) * 10000) / 10000;
    }

    if (body.name) {
      const duplicate = await StockItem.findOne({
        name: body.name,
        _id: { $ne: req.params.id },
        isActive: true,
      });
      if (duplicate) {
        return res.status(409).json({ message: duplicateItemMessage(duplicate.name) });
      }
    }

    const item = await StockItem.findByIdAndUpdate(req.params.id, body, { new: true });
    dashCache.invalidateStock();
    res.json(item);
  } catch (err) {
    sendError(res, err, 'Could not update stock item.');
  }
});

router.delete('/items/:id', stockItemManage, async (req, res) => {
  try {
    await StockItem.findByIdAndUpdate(req.params.id, { isActive: false });
    dashCache.invalidateStock();
    dashCache.invalidateAdmin();
    res.json({ message: 'Item deactivated' });
  } catch (err) {
    sendError(res, err, 'Could not deactivate stock item.');
  }
});

// Vouchers
router.get('/vouchers', stockAccess, async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, 20, 10000);
    const filter = {};
    if (req.query.type) filter.type = req.query.type;

    const isAdminUser = isAdmin(req.user);
    if (!isAdminUser) {
      filter.type = 'SELL';
    }

    const startDate = req.query.startDate || req.query.from;
    const endDate = req.query.endDate || req.query.to;

    if (startDate || endDate) {
      const dateFilter = {};
      if (startDate) {
        const s = new Date(startDate);
        if (!isNaN(s.getTime())) {
          s.setHours(0, 0, 0, 0);
          dateFilter.$gte = s;
        }
      }
      if (endDate) {
        const e = new Date(endDate);
        if (!isNaN(e.getTime())) {
          e.setHours(23, 59, 59, 999);
          dateFilter.$lte = e;
        }
      }
      if (Object.keys(dateFilter).length > 0) {
        filter.$or = [
          { date: dateFilter },
          { date: { $exists: false }, createdAt: dateFilter },
        ];
      }
    }

    const [vouchers, total, summaryAgg] = await Promise.all([
      StockVoucher.find(filter)
        .populate('createdBy', 'name')
        .populate('items.item', 'name')
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit),
      StockVoucher.countDocuments(filter),
      StockVoucher.aggregate([
        ...(Object.keys(filter).length ? [{ $match: filter }] : []),
        { $group: { _id: '$type', total: { $sum: '$totalAmount' } } },
      ]),
    ]);

    const summary = { purchase: 0, sales: 0, expense: 0 };
    summaryAgg.forEach((row) => {
      if (row._id === 'ADD') summary.purchase = row.total;
      if (row._id === 'SELL') summary.sales = row.total;
      if (row._id === 'EXPENSE') summary.expense = row.total;
    });

    res.json({ vouchers, pagination: paginationMeta(page, limit, total), summary });
  } catch (err) {
    sendError(res, err, 'Could not load vouchers.');
  }
});

router.get('/vouchers/:id', stockAccess, async (req, res) => {
  try {
    const voucher = await StockVoucher.findById(req.params.id)
      .populate('createdBy', 'name')
      .populate('items.item');
    if (!voucher) return res.status(404).json({ message: 'Voucher not found' });

    if ((voucher.type === 'ADD' || voucher.type === 'EXPENSE') && !isAdmin(req.user)) {
      return res.status(403).json({ message: 'Only admins can access Purchase/Expense Vouchers' });
    }

    res.json(voucher);
  } catch (err) {
    sendError(res, err, 'Could not load voucher details.');
  }
});

router.delete('/vouchers/:id', stockTransact, async (req, res) => {
  try {
    const voucher = await StockVoucher.findById(req.params.id).populate('items.item');
    if (!voucher) return res.status(404).json({ message: 'Voucher not found' });

    if ((voucher.type === 'ADD' || voucher.type === 'EXPENSE') && !isAdmin(req.user)) {
      return res.status(403).json({ message: 'Only admins can delete Purchase/Expense Vouchers' });
    }

    const reverseType = voucher.type === 'ADD' ? 'SELL' : 'ADD';
    const changes = new Map();

    for (const row of voucher.items) {
      const stockItem = row.item;
      if (!stockItem?._id) continue;
      applyVoucherRowChange(changes, stockItem, reverseType, row);
    }

    const bulkOps = buildStockBulkOps(changes);
    if (bulkOps.length) await StockItem.bulkWrite(bulkOps);

    await StockVoucher.findByIdAndDelete(req.params.id);
    dashCache.invalidateStock();
    dashCache.invalidateAdmin();
    res.json({ message: 'Voucher deleted and stock reversed' });
  } catch (err) {
    sendError(res, err, 'Could not delete voucher.');
  }
});

router.post('/vouchers', stockTransact, async (req, res) => {
  try {
    const { type, items, party, partyAddress, note, date } = req.body;
    if ((type === 'ADD' || type === 'EXPENSE') && !isAdmin(req.user)) {
      return res.status(403).json({ message: 'Only admins can create Purchase/Expense Vouchers' });
    }
    if (!items?.length) {
      return res.status(400).json({ message: 'At least one item is required' });
    }

    if (type === 'EXPENSE') {
      let totalAmount = 0;
      const processedItems = [];

      for (const row of items) {
        const qty = row.quantity != null && row.quantity !== '' ? Number(row.quantity) : 1;
        const validQty = Math.round(qty * 10000) / 10000;
        const price = Number(row.price) || 0;
        const gst = Number(row.gst) || 0;
        const total = Math.round(validQty * price * (1 + gst / 100) * 100) / 100;
        totalAmount += total;

        processedItems.push({
          itemName: row.itemName,
          unit: row.unit || 'piece',
          quantity: validQty,
          price,
          gst,
          total,
        });
      }

      const voucher = await StockVoucher.create({
        type,
        items: processedItems,
        totalAmount,
        party,
        partyAddress,
        note,
        date: date ? new Date(date) : new Date(),
        createdBy: req.user._id,
      });

      await voucher.populate('createdBy', 'name');
      dashCache.invalidateStock();
      dashCache.invalidateAdmin();
      return res.status(201).json(voucher);
    }

    const itemMap = await loadStockItemMap(items.map((row) => row.item));
    const changes = new Map();
    let totalAmount = 0;
    const processedItems = [];

    for (const row of items) {
      const stockItem = itemMap.get(String(row.item));
      if (!stockItem) {
        return res.status(400).json({ message: `Item not found: ${row.item}` });
      }

      const rowQty = Math.round((Number(row.quantity) || 0) * 10000) / 10000;
      if (rowQty <= 0) {
        return res.status(400).json({ message: `Quantity must be greater than 0 for ${stockItem.name}` });
      }

      const { price, total } = applyVoucherRowChange(changes, stockItem, type, { ...row, quantity: rowQty });
      totalAmount += total;

      processedItems.push({
        item: stockItem._id,
        itemName: stockItem.name,
        unit: stockItem.unit || 'piece',
        quantity: rowQty,
        price,
        gst: Number(row.gst) || 0,
        total,
      });
    }

    for (const change of changes.values()) {
      const newQuantity = Math.round((change.item.quantity + change.quantityDelta) * 10000) / 10000;
      if (newQuantity < -0.00001) {
        return res.status(400).json({ message: `Insufficient stock for ${change.item.name}. Available: ${change.item.quantity} ${change.item.unit || ''}` });
      }
    }

    const bulkOps = buildStockBulkOps(changes);
    if (bulkOps.length) await StockItem.bulkWrite(bulkOps);

    const voucher = await StockVoucher.create({
      type,
      items: processedItems,
      totalAmount,
      party,
      partyAddress,
      note,
      date: date ? new Date(date) : new Date(),
      createdBy: req.user._id,
    });

    await voucher.populate('createdBy', 'name');
    dashCache.invalidateStock();
    dashCache.invalidateAdmin();
    res.status(201).json(voucher);
  } catch (err) {
    sendError(res, err, 'Could not create voucher.');
  }
});

// Load Item Groupings (BOM Kits per load capacity like 3 kW, 5 kW)
router.get('/groups', stockAccess, async (req, res) => {
  try {
    const groups = await LoadItemGroup.find({ isActive: true })
      .populate('items.item', 'name quantity unit sellPrice purchasePrice category')
      .populate('createdBy', 'name')
      .sort({ loadCapacity: 1, name: 1 })
      .lean();
    res.json({ groups });
  } catch (err) {
    sendError(res, err, 'Could not load load groups.');
  }
});

router.get('/groups/:id', stockAccess, async (req, res) => {
  try {
    const group = await LoadItemGroup.findById(req.params.id)
      .populate('items.item', 'name quantity unit sellPrice purchasePrice category')
      .populate('createdBy', 'name');
    if (!group || !group.isActive) {
      return res.status(404).json({ message: 'Load group not found' });
    }
    res.json(group);
  } catch (err) {
    sendError(res, err, 'Could not load load group details.');
  }
});

router.post('/groups', stockItemManage, async (req, res) => {
  try {
    const { name, load, systemType, description, items } = req.body;
    if (!name || !load) {
      return res.status(400).json({ message: 'Name and Load (e.g. 3 kW) are required.' });
    }

    const numMatch = String(load).match(/[\d.]+/);
    const loadCapacity = numMatch ? parseFloat(numMatch[0]) : 0;

    const cleanItems = (Array.isArray(items) ? items : []).map((i) => ({
      item: i.item || undefined,
      itemName: (i.itemName || '').trim(),
      category: (i.category || 'General').trim(),
      quantity: Math.max(0, Math.round((Number(i.quantity) || 0) * 10000) / 10000),
      unit: (i.unit || 'piece').trim(),
      price: Number(i.price) || 0,
      notes: (i.notes || '').trim(),
    })).filter((i) => i.itemName);

    const totalEstimatedCost = cleanItems.reduce((acc, i) => acc + (i.quantity * i.price), 0);

    const group = await LoadItemGroup.create({
      name: name.trim(),
      load: load.trim(),
      loadCapacity,
      systemType: (systemType || 'On-Grid').trim(),
      description: (description || '').trim(),
      items: cleanItems,
      totalEstimatedCost,
      createdBy: req.user._id,
    });

    await group.populate('items.item', 'name quantity unit sellPrice purchasePrice category');
    res.status(201).json(group);
  } catch (err) {
    sendError(res, err, 'Could not create load group.');
  }
});

router.put('/groups/:id', stockItemManage, async (req, res) => {
  try {
    const { name, load, systemType, description, items } = req.body;
    const numMatch = load ? String(load).match(/[\d.]+/) : null;
    const loadCapacity = numMatch ? parseFloat(numMatch[0]) : undefined;

    const cleanItems = (Array.isArray(items) ? items : []).map((i) => ({
      item: i.item || undefined,
      itemName: (i.itemName || '').trim(),
      category: (i.category || 'General').trim(),
      quantity: Math.max(0, Math.round((Number(i.quantity) || 0) * 10000) / 10000),
      unit: (i.unit || 'piece').trim(),
      price: Number(i.price) || 0,
      notes: (i.notes || '').trim(),
    })).filter((i) => i.itemName);

    const totalEstimatedCost = cleanItems.reduce((acc, i) => acc + (i.quantity * i.price), 0);

    const update = {
      ...(name && { name: name.trim() }),
      ...(load && { load: load.trim() }),
      ...(loadCapacity !== undefined && { loadCapacity }),
      ...(systemType && { systemType: systemType.trim() }),
      description: (description || '').trim(),
      items: cleanItems,
      totalEstimatedCost,
    };

    const group = await LoadItemGroup.findByIdAndUpdate(req.params.id, update, { new: true })
      .populate('items.item', 'name quantity unit sellPrice purchasePrice category')
      .populate('createdBy', 'name');

    if (!group) return res.status(404).json({ message: 'Load group not found' });
    res.json(group);
  } catch (err) {
    sendError(res, err, 'Could not update load group.');
  }
});

router.delete('/groups/:id', stockItemManage, async (req, res) => {
  try {
    await LoadItemGroup.findByIdAndUpdate(req.params.id, { isActive: false });
    res.json({ message: 'Load group deactivated successfully' });
  } catch (err) {
    sendError(res, err, 'Could not deactivate load group.');
  }
});

module.exports = router;
