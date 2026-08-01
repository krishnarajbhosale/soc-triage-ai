import express from 'express';
import https from 'https';
import axios from 'axios';

import { io } from '../index.js';
import Alert from '../models/Alert.js';
import Incident from '../models/Incident.js';
import { normalizeWazuh, isNoiseAlert, noiseTriage } from '../normalizer/index.js';
import { triageIncident } from '../services/groq.js';

const router = express.Router();

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

// OpenSearch caps `size` at index.max_result_window (default 10000).
const MAX_SIZE = 10000;
// Accepts OpenSearch date-math windows like 7d, 24h, 30m, 90d.
const WINDOW_RE = /^\d+[smhdwMy]$/;

// Alerts on the same host within this window are correlated into one incident.
const CORRELATION_WINDOW_MS = 30 * 60 * 1000;
// Hostnames too generic to correlate on; fall back to source_ip for these.
const GENERIC_HOSTNAMES = new Set(['wazuh.manager', 'localhost', 'localhost.localdomain', '-', '']);

/**
 * Pick the correlation key for an alert: a real hostname if present, else the
 * source IP. Returns null when neither is usable (alert becomes its own incident).
 */
function groupingKey(alert) {
  const h = alert.hostname;
  if (h && !GENERIC_HOSTNAMES.has(h)) return { field: 'hostname', value: h };
  if (alert.source_ip) return { field: 'source_ip', value: alert.source_ip };
  return null;
}

// OpenSearch (Wazuh Indexer) config — port 9200
function indexerConfig() {
  return {
    baseURL: process.env.WAZUH_INDEXER_URL || 'https://localhost:9200',
    user: process.env.WAZUH_INDEXER_USER || 'admin',
    password: process.env.WAZUH_INDEXER_PASSWORD || 'SecretPassword',
  };
}

// Wazuh REST API config — port 55000 (for status check only)
let cachedToken = null;

async function getWazuhToken(force = false) {
  if (cachedToken && !force) return cachedToken;

  const user = process.env.WAZUH_USER;
  const pass = process.env.WAZUH_PASSWORD;
  const baseURL = process.env.WAZUH_API_URL;
  const agent = new https.Agent({ rejectUnauthorized: false });

  try {
    const res = await axios.post(
      `${baseURL}/security/user/authenticate`,
      {},
      {
        auth: { username: user, password: pass },
        httpsAgent: agent,
        params: { raw: true },
      }
    );
    const data = res.data;
    const token = data?.data?.token || (typeof data === 'string' ? data.trim() : null);
    if (token) { cachedToken = token; return cachedToken; }
  } catch (e) {
    console.log('[wazuh] Auth failed:', e.response?.data || e.message);
  }

  throw new Error('Wazuh authentication failed');
}

/**
 * GET /api/wazuh/status
 * Confirm Wazuh REST API is reachable.
 */
router.get('/status', async (req, res) => {
  try {
    await getWazuhToken(true);
    res.json({ connected: true, message: 'Wazuh API reachable' });
  } catch (error) {
    res.json({
      connected: false,
      message: error.response?.data?.detail || error.message,
    });
  }
});

/**
 * GET /api/wazuh/alerts
 * Pull alerts from OpenSearch (wazuh-alerts-4.x-* index), normalize, import
 * (idempotently by source event id), AI-triage real alerts, and push via
 * Socket.io. Connector housekeeping/noise events skip Groq entirely.
 *
 * Query params:
 *   limit      (default 20, max 10000) — number of alerts to fetch
 *   min_level  (default 3)             — minimum rule.level
 *   window     (default 7d)            — @timestamp lookback (date math)
 */
router.get('/alerts', async (req, res) => {
  const parsedLimit = parseInt(req.query.limit, 10);
  const limit = Math.min(Math.max(Number.isFinite(parsedLimit) ? parsedLimit : 20, 1), MAX_SIZE);

  const parsedLevel = parseInt(req.query.min_level, 10);
  const minLevel = Number.isFinite(parsedLevel) ? parsedLevel : 3;

  const window = WINDOW_RE.test(req.query.window || '') ? req.query.window : '7d';

  const { baseURL, user, password } = indexerConfig();

  try {
    // Query OpenSearch for recent alerts sorted by timestamp descending
    const response = await axios.post(
      `${baseURL}/wazuh-alerts-4.x-*/_search`,
      {
        size: limit,
        track_total_hits: true,
        sort: [{ '@timestamp': { order: 'desc' } }],
        query: {
          bool: {
            filter: [
              { range: { 'rule.level': { gte: minLevel } } },
              { range: { '@timestamp': { gte: `now-${window}` } } },
            ],
          },
        },
      },
      {
        auth: { username: user, password },
        httpsAgent,
        headers: { 'Content-Type': 'application/json' },
        timeout: 20000,
      }
    );

    const hits = response.data?.hits?.hits || [];
    const totalMatching = response.data?.hits?.total?.value ?? hits.length;

    const savedAlerts = [];
    let created = 0;
    let duplicatesSkipped = 0;
    let skippedNoise = 0;
    let incidentsCreated = 0;
    const affectedIncidentIds = new Set();

    for (const hit of hits) {
      const event = hit._source;
      const sourceEventId = hit._id;
      const normalized = normalizeWazuh(event);

      // Idempotency: an OpenSearch document is imported at most once. This
      // preserves genuinely distinct incidents that share a fingerprint,
      // which the old (title+ip+rule within 10m) dedup collapsed together.
      const existing = await Alert.findOne({ source_event_id: sourceEventId }).lean();
      if (existing) {
        duplicatesSkipped += 1;
        continue;
      }

      const noise = isNoiseAlert(normalized);

      // Housekeeping/noise: canned Informational triage, never hits Groq, and
      // never enters an incident.
      if (noise) {
        let alert;
        try {
          alert = await Alert.create({
            ...normalized,
            source_event_id: sourceEventId,
            skipped_triage: true,
            triage: noiseTriage(),
          });
        } catch (err) {
          if (err && err.code === 11000) { duplicatesSkipped += 1; continue; }
          throw err;
        }
        skippedNoise += 1;
        created += 1;
        const plain = alert.toObject();
        if (io) io.emit('new_alert', plain);
        savedAlerts.push(plain);
        continue;
      }

      // Real alert: save it (individual Groq triage is deferred — it happens
      // once at the incident level below), then correlate into an incident.
      let alert;
      try {
        alert = await Alert.create({
          ...normalized,
          source_event_id: sourceEventId,
          skipped_triage: false,
          triage: {},
        });
      } catch (err) {
        if (err && err.code === 11000) { duplicatesSkipped += 1; continue; }
        throw err;
      }
      created += 1;

      const when = alert.timestamp || alert.createdAt || new Date();
      const key = groupingKey(alert);

      // Find an open incident on the same host/IP seen within the window.
      let incident = null;
      if (key) {
        incident = await Incident.findOne({
          status: { $in: ['Open', 'Investigating'] },
          last_seen: { $gte: new Date(Date.now() - CORRELATION_WINDOW_MS) },
          [key.field]: key.value,
        }).sort({ last_seen: -1 });
      }

      if (incident) {
        incident.alert_ids.push(alert._id);
        if (when > incident.last_seen) incident.last_seen = when;
        if (when < incident.first_seen) incident.first_seen = when;
        await incident.save();
      } else {
        incident = await Incident.create({
          hostname: key && key.field === 'hostname' ? key.value : alert.hostname || null,
          source_ip: alert.source_ip || null,
          alert_ids: [alert._id],
          first_seen: when,
          last_seen: when,
          status: 'Open',
        });
        incidentsCreated += 1;
      }

      alert.incident_id = incident._id;
      await alert.save();
      affectedIncidentIds.add(String(incident._id));

      const plain = alert.toObject();
      if (io) io.emit('new_alert', plain);
      savedAlerts.push(plain);
    }

    // One combined Groq triage per incident that received a new alert this pull.
    let incidentsTriaged = 0;
    for (const incId of affectedIncidentIds) {
      const incident = await Incident.findById(incId).populate({
        path: 'alert_ids',
        options: { sort: { timestamp: 1, createdAt: 1 } },
      });
      if (!incident) continue;

      const memberAlerts = incident.alert_ids || [];
      const triage = await triageIncident(memberAlerts, {
        hostname: incident.hostname,
        source_ip: incident.source_ip,
      });

      // Merge the authoritative rule-level ATT&CK mapping (from member alerts'
      // raw Wazuh events) ahead of Groq's free-form techniques, so the incident
      // reflects what the detection rules actually mapped to.
      const ruleTechniques = [];
      const seenTech = new Set();
      for (const a of memberAlerts) {
        const m = a.raw?.rule?.mitre;
        if (!m) continue;
        const ids = Array.isArray(m.id) ? m.id : m.id ? [m.id] : [];
        const names = Array.isArray(m.technique) ? m.technique : m.technique ? [m.technique] : [];
        const tactics = Array.isArray(m.tactic) ? m.tactic : m.tactic ? [m.tactic] : [];
        ids.forEach((id, idx) => {
          if (id && !seenTech.has(id)) {
            seenTech.add(id);
            ruleTechniques.push({
              technique_id: id,
              technique_name: names[idx] ?? null,
              tactic: tactics[idx] ?? null,
            });
          }
        });
      }
      if (ruleTechniques.length) {
        const groqExtra = (triage.mitre_techniques || []).filter((t) => !seenTech.has(t.technique_id));
        triage.mitre_techniques = [...ruleTechniques, ...groqExtra];
      }

      incident.triage = triage;
      await incident.save();
      incidentsTriaged += 1;

      // Snapshot the incident verdict onto member alerts so the existing
      // Dashboard (which reads alert.triage) still shows a classification and
      // technique. Copied from the single incident call — no extra Groq calls.
      const snapshot = {
        summary: triage.summary,
        classification: triage.classification,
        confidence: triage.confidence,
        risk: triage.risk,
        recommendations: triage.recommendations,
        mitre: triage.mitre_techniques?.[0] || {
          technique_id: null,
          technique_name: null,
          tactic: null,
        },
        triaged_at: triage.triaged_at,
      };
      await Alert.updateMany(
        { _id: { $in: incident.alert_ids.map((a) => a._id) } },
        { $set: { triage: snapshot } }
      );

      if (io) io.emit('incident_update', incident.toObject());
    }

    res.json({
      total_matching_in_window: totalMatching,
      fetched: hits.length,
      new_alerts: created,
      duplicates_skipped: duplicatesSkipped,
      skipped_noise: skippedNoise,
      incidents_created: incidentsCreated,
      incidents_triaged: incidentsTriaged,
      // Groq is now called once per affected incident, not once per alert.
      triaged_by_groq: incidentsTriaged,
      window,
      min_level: minLevel,
      limit,
      alerts: savedAlerts,
    });
  } catch (error) {
    console.error('[wazuh] OpenSearch query failed:', error.response?.data || error.message);
    res.status(502).json({
      error: error.response?.data || error.message,
    });
  }
});

export default router;