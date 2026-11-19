const { canViewAllLeads } = require('../middleware/auth');

function buildLeadFilter(req) {
  const filter = {};
  if (!canViewAllLeads(req.user)) filter.assignedTo = req.user._id;
  if (req.query.stage) filter.stage = req.query.stage;
  if (req.query.assignedTo) filter.assignedTo = req.query.assignedTo;

  const search = (req.query.search || '').trim();
  if (search) {
    filter.$text = { $search: search };
  }

  const startDate = req.query.startDate || req.query.from;
  const endDate = req.query.endDate || req.query.to;

  if (startDate || endDate) {
    const createdAt = {};
    if (startDate) {
      const s = new Date(startDate);
      if (!isNaN(s.getTime())) {
        s.setHours(0, 0, 0, 0);
        createdAt.$gte = s;
      }
    }
    if (endDate) {
      const e = new Date(endDate);
      if (!isNaN(e.getTime())) {
        e.setHours(23, 59, 59, 999);
        createdAt.$lte = e;
      }
    }
    if (Object.keys(createdAt).length > 0) {
      filter.createdAt = createdAt;
    }
  }

  return filter;
}

module.exports = { buildLeadFilter };
