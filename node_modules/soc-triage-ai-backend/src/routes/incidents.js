import express from 'express';
import Incident from '../models/Incident.js';

const router = express.Router();

/**
 * GET /api/incidents
 * List all incidents, most recently active first, with member alerts populated.
 */
router.get('/', async (req, res) => {
  try {
    const incidents = await Incident.find()
      .sort({ last_seen: -1 })
      .populate({ path: 'alert_ids', options: { sort: { timestamp: 1, createdAt: 1 } } });

    res.json({ count: incidents.length, incidents });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/incidents/:id
 * Single incident with its full, chronologically-ordered alert list.
 */
router.get('/:id', async (req, res) => {
  try {
    const incident = await Incident.findById(req.params.id).populate({
      path: 'alert_ids',
      options: { sort: { timestamp: 1, createdAt: 1 } },
    });

    if (!incident) {
      return res.status(404).json({ error: 'Incident not found' });
    }

    res.json(incident);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
