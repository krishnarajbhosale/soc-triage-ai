import express from 'express';
import Alert from '../models/Alert.js';
import { normalize } from '../normalizer/index.js';
import { triageAlert } from '../services/groq.js';

const router = express.Router();

const DEDUP_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Process a single raw event end to end:
 *   normalize -> dedup check -> AI triage -> save -> emit
 *
 * Returns { alert, duplicate }.
 */
async function processEvent(rawEvent, io) {
  const normalized = normalize(rawEvent);

  // Deduplication: same fingerprint within the dedup window.
  const since = new Date(Date.now() - DEDUP_WINDOW_MS);
  const existing = await Alert.findOne({
    fingerprint: normalized.fingerprint,
    createdAt: { $gte: since },
  }).sort({ createdAt: -1 });

  if (existing) {
    existing.duplicate_count = (existing.duplicate_count || 1) + 1;
    await existing.save();
    if (io) io.emit('alert:duplicate', existing.toObject());
    return { alert: existing.toObject(), duplicate: true };
  }

  // AI triage (never throws; returns a fallback on failure).
  const triage = await triageAlert(normalized);

  const alert = await Alert.create({ ...normalized, triage });
  const plain = alert.toObject();

  if (io) io.emit('alert:new', plain);

  return { alert: plain, duplicate: false };
}

/**
 * POST /api/triage
 * Triage a single alert.
 */
router.post('/', async (req, res) => {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ error: 'Request body must be an alert object' });
    }

    const io = req.app.get('io');
    const { alert, duplicate } = await processEvent(req.body, io);

    res.status(duplicate ? 200 : 201).json({ duplicate, alert });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/triage/bulk
 * Triage an array of alerts.
 */
router.post('/bulk', async (req, res) => {
  try {
    const events = Array.isArray(req.body) ? req.body : req.body?.alerts;
    if (!Array.isArray(events) || events.length === 0) {
      return res
        .status(400)
        .json({ error: 'Request body must be a non-empty array of alerts' });
    }

    const io = req.app.get('io');
    const results = [];
    let created = 0;
    let duplicates = 0;

    for (const event of events) {
      try {
        const { alert, duplicate } = await processEvent(event, io);
        results.push({ duplicate, alert });
        if (duplicate) duplicates += 1;
        else created += 1;
      } catch (err) {
        results.push({ error: err.message });
      }
    }

    res.status(201).json({
      processed: events.length,
      created,
      duplicates,
      results,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
