import express from 'express';
import mongoose from 'mongoose';
import Alert from '../models/Alert.js';

const router = express.Router();

/**
 * GET /api/alerts
 * List alerts with optional filters: severity, status, classification, search, limit, page
 */
router.get('/', async (req, res) => {
  try {
    const { severity, status, classification, search } = req.query;
    const limit = Math.max(1, Math.min(200, parseInt(req.query.limit, 10) || 100));
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const skip = (page - 1) * limit;

    const query = {};
    if (severity) query.severity = severity;
    if (status) query.status = status;
    if (classification) query['triage.classification'] = classification;
    if (search) {
      const rx = new RegExp(search, 'i');
      query.$or = [
        { title: rx },
        { description: rx },
        { source_ip: rx },
        { destination_ip: rx },
        { hostname: rx },
        { rule_id: rx },
      ];
    }

    const [items, total] = await Promise.all([
      Alert.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Alert.countDocuments(query),
    ]);

    res.json({
      data: items,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/alerts/stats
 * Aggregations: counts by severity, classification, status + 7-day trend
 */
router.get('/stats', async (req, res) => {
  try {
    const groupCount = (field) =>
      Alert.aggregate([{ $group: { _id: `$${field}`, count: { $sum: 1 } } }]);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setHours(0, 0, 0, 0);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

    const [bySeverity, byClassification, byStatus, trend, total] = await Promise.all([
      groupCount('severity'),
      groupCount('triage.classification'),
      groupCount('status'),
      Alert.aggregate([
        { $match: { createdAt: { $gte: sevenDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Alert.countDocuments(),
    ]);

    const toMap = (arr) =>
      arr.reduce((acc, { _id, count }) => {
        acc[_id ?? 'Unknown'] = count;
        return acc;
      }, {});

    res.json({
      total,
      bySeverity: toMap(bySeverity),
      byClassification: toMap(byClassification),
      byStatus: toMap(byStatus),
      trend: trend.map((t) => ({ date: t._id, count: t.count })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/alerts/:id
 * Single alert by id
 */
router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid alert id' });
    }
    const alert = await Alert.findById(req.params.id).lean();
    if (!alert) return res.status(404).json({ error: 'Alert not found' });
    res.json(alert);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PATCH /api/alerts/:id
 * Update analyst-controlled fields
 */
router.patch('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid alert id' });
    }

    const allowed = ['status', 'analyst_notes', 'analyst_feedback', 'assigned_to'];
    const updates = {};
    for (const key of allowed) {
      if (key in req.body) updates[key] = req.body[key];
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No updatable fields provided' });
    }

    const alert = await Alert.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    }).lean();

    if (!alert) return res.status(404).json({ error: 'Alert not found' });

    const io = req.app.get('io');
    if (io) io.emit('alert:updated', alert);

    res.json(alert);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
