import crypto from 'crypto';

/**
 * Map a numeric severity score (0-15) to a severity label.
 * 0-3 = Low, 4-7 = Medium, 8-11 = High, 12+ = Critical
 */
export function scoreToSeverity(score) {
  const n = Number(score) || 0;
  if (n >= 12) return 'Critical';
  if (n >= 8) return 'High';
  if (n >= 4) return 'Medium';
  return 'Low';
}

/**
 * Map a severity label back to a representative numeric score (0-15).
 * Used when a source only provides a textual severity.
 */
export function severityToScore(label) {
  switch (String(label).toLowerCase()) {
    case 'critical':
      return 14;
    case 'high':
      return 10;
    case 'medium':
      return 6;
    case 'low':
      return 2;
    default:
      return 0;
  }
}

/**
 * Build a stable MD5 fingerprint from the key identifying fields.
 */
export function buildFingerprint({ title, source_ip, rule_id }) {
  const input = `${title || ''}${source_ip || ''}${rule_id || ''}`;
  return crypto.createHash('md5').update(input).digest('hex');
}

function clampScore(score) {
  const n = Number(score);
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(15, n));
}

// --- CEF parsing --------------------------------------------------------

// CEF:Version|Vendor|Product|Version|SignatureID|Name|Severity|Extension
// Header fields may contain escaped pipes (\|); group 1 captures the extension.
const CEF_HEADER_RE = /CEF:\d+\|(?:(?:[^|\\]|\\.)*\|){6}(.*)$/s;

// Reverse the CEF value escaping (\= \| \\) so IPs/paths come out clean.
function unescapeCef(value) {
  return typeof value === 'string' ? value.replace(/\\([=|\\])/g, '$1') : value;
}

/**
 * Parse a CEF extension string ("key=value key=value ...") into an object.
 * Values may contain spaces, so each value runs until the next " key=" token.
 */
export function parseCefExtension(ext) {
  const out = {};
  if (typeof ext !== 'string' || !ext) return out;

  const keyRe = /(^|\s)([A-Za-z][A-Za-z0-9_.]*)=/g;
  const tokens = [];
  let m;
  while ((m = keyRe.exec(ext)) !== null) {
    tokens.push({ name: m[2], valStart: keyRe.lastIndex, matchStart: m.index });
  }
  for (let i = 0; i < tokens.length; i += 1) {
    const end = i + 1 < tokens.length ? tokens[i + 1].matchStart : ext.length;
    out[tokens[i].name] = unescapeCef(ext.slice(tokens[i].valStart, end).trim());
  }
  return out;
}

/**
 * Extract the CEF extension key/values from a raw event's full_log, if present.
 */
export function extractCefExtension(fullLog) {
  if (typeof fullLog !== 'string') return {};
  const match = fullLog.match(CEF_HEADER_RE);
  return match ? parseCefExtension(match[1]) : {};
}

const IPV4_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const IPV6_RE = /^[0-9a-fA-F:]+:[0-9a-fA-F:]+$/;

function looksLikeIp(value) {
  return typeof value === 'string' && (IPV4_RE.test(value) || IPV6_RE.test(value));
}

/**
 * Return the first value among the given keys that looks like an IP address.
 * CEF connectors vary, so callers pass an ordered preference list.
 */
function pickIp(fields, keys) {
  for (const key of keys) {
    if (looksLikeIp(fields[key])) return fields[key];
  }
  return null;
}

/**
 * Assemble the consistent internal alert shape and attach a fingerprint.
 */
function buildAlert(fields) {
  const alert = {
    source_type: fields.source_type,
    raw: fields.raw,
    title: fields.title || null,
    severity: fields.severity || 'Low',
    severity_score: fields.severity_score ?? 0,
    source_ip: fields.source_ip || null,
    destination_ip: fields.destination_ip || null,
    hostname: fields.hostname || null,
    description: fields.description || null,
    rule_id: fields.rule_id || null,
    timestamp: fields.timestamp || new Date(),
  };
  alert.fingerprint = buildFingerprint(alert);
  return alert;
}

/**
 * Normalize a Wazuh alert event.
 */
export function normalizeWazuh(event = {}) {
  const rule = event.rule || {};
  const data = event.data || {};
  const agent = event.agent || {};

  const score = clampScore(rule.level);
  const title = rule.description || 'Unknown Alert';
  const ruleId = rule.id != null ? String(rule.id) : null;

  // CEF-decoded events (e.g. ArcSight) carry the real host IP in the CEF
  // extension (dvc/agt/src/...), which Wazuh does not lift into structured
  // fields — so parse it out of full_log. Non-CEF events yield {} here and
  // fall back to the standard Wazuh data.*/agent.* fields.
  const cef = extractCefExtension(event.full_log);

  const source_ip =
    data.srcip ||
    pickIp(cef, ['src', 'sourceAddress', 'dvc', 'agt', 'deviceAddress']) ||
    agent.ip ||
    null;

  const destination_ip =
    data.dstip ||
    pickIp(cef, ['dst', 'destinationAddress', 'dhost']) ||
    null;

  const hostname =
    cef.dvchost || cef.shost || cef.dhost || cef.ahost || agent.name || null;

  return buildAlert({
    source_type: 'wazuh',
    raw: event,
    title,
    severity: scoreToSeverity(score),
    severity_score: score,
    source_ip,
    destination_ip,
    hostname,
    description: `Rule ${ruleId}: ${title}`,
    rule_id: ruleId,
    timestamp: event.timestamp ? new Date(event.timestamp) : new Date(),
  });
}

/**
 * Normalize an ArcSight alert event.
 */
export function normalizeArcSight(event = {}) {
  // ArcSight severity may arrive as a number (0-10ish) or a label.
  let score;
  let severity;
  const rawSeverity = event.severity;
  if (rawSeverity != null && !Number.isNaN(Number(rawSeverity))) {
    score = clampScore(rawSeverity);
    severity = scoreToSeverity(score);
  } else if (rawSeverity != null) {
    severity = String(rawSeverity);
    score = severityToScore(severity);
  } else {
    severity = 'Low';
    score = 0;
  }

  return buildAlert({
    source_type: 'arcsight',
    raw: event,
    title: event.event_name || 'ArcSight Alert',
    severity,
    severity_score: score,
    source_ip: event.sourceAddress || null,
    destination_ip: event.destinationAddress || null,
    hostname: event.deviceHostName || null,
    description: event.event_name || null,
    rule_id: event.deviceEventClassId != null ? String(event.deviceEventClassId) : null,
    timestamp: event.endTime || event.startTime ? new Date(event.endTime || event.startTime) : new Date(),
  });
}

/**
 * Normalize a generic / sample JSON alert that already uses our field names.
 */
export function normalizeGeneric(event = {}) {
  let severity = event.severity || null;
  let score = event.severity_score;

  if (score != null && !Number.isNaN(Number(score))) {
    score = clampScore(score);
    if (!severity) severity = scoreToSeverity(score);
  } else if (severity) {
    score = severityToScore(severity);
  } else {
    severity = 'Low';
    score = 0;
  }

  return buildAlert({
    source_type: event.source_type || 'sample',
    raw: event,
    title: event.title || 'Alert',
    severity,
    severity_score: score,
    source_ip: event.source_ip || null,
    destination_ip: event.destination_ip || null,
    hostname: event.hostname || null,
    description: event.description || event.title || null,
    rule_id: event.rule_id != null ? String(event.rule_id) : null,
    timestamp: event.timestamp ? new Date(event.timestamp) : new Date(),
  });
}

// --- Noise / housekeeping filtering ------------------------------------

// Operational events that are not security alerts and should skip AI triage.
//  - 100200: generic "ArcSight CEF event" base rule (empty/agent signatures).
//  - 500/501/502: Wazuh/OSSEC control messages (log rotation, agent/server
//    started) — pure daemon operational noise, not security events.
// The title patterns also catch housekeeping events that a more specific custom
// rule may have re-titled (e.g. a filename-triggered match).
const NOISE_RULE_IDS = new Set(['100200', '500', '501', '502']);

const NOISE_TITLE_PATTERNS = [
  /raw event statistics/i,
  /device (connection|status)\s+(up|down)/i,
  /\bconnection (up|down)\b/i,
  /file processing (started|complete|completed|finished|ended)/i,
  /agent\s*\[[^\]]*\]\s*type\s*\[[^\]]*\]\s*(started|shutting down|stopped|restarted)/i,
  /\bagent\b.*\b(started|shutting down|stopped|restarted)\b/i,
  /connector\b.*\b(started|stopped|restarted|shutting down|raw event)/i,
  /\b(wazuh|ossec) server started\b/i,
  /\bheartbeat\b/i,
];

/**
 * Decide whether a normalized alert is connector housekeeping (not a real
 * security event) and should therefore skip AI triage.
 */
export function isNoiseAlert({ title, rule_id } = {}) {
  if (rule_id != null && NOISE_RULE_IDS.has(String(rule_id))) return true;
  const t = typeof title === 'string' ? title : '';
  return NOISE_TITLE_PATTERNS.some((re) => re.test(t));
}

/**
 * The canned triage result assigned to housekeeping events instead of calling
 * Groq. Mirrors the shape produced by the Groq service.
 */
export function noiseTriage() {
  return {
    summary: 'Connector housekeeping/operational event, not a security alert.',
    classification: 'Informational',
    confidence: 100,
    risk: 'None',
    recommendations: [],
    mitre: { technique_id: null, technique_name: null, tactic: null },
    triaged_at: new Date(),
  };
}

/**
 * Detect the source type of an incoming event.
 */
export function detectSourceType(event = {}) {
  if (event.rule && (event.rule.level !== undefined || event.agent)) {
    return 'wazuh';
  }
  if (
    event.deviceHostName !== undefined ||
    event.sourceAddress !== undefined ||
    event.event_name !== undefined
  ) {
    return 'arcsight';
  }
  return 'generic';
}

/**
 * Auto-detect the source type and normalize accordingly.
 */
export function normalize(event = {}) {
  const type = detectSourceType(event);
  switch (type) {
    case 'wazuh':
      return normalizeWazuh(event);
    case 'arcsight':
      return normalizeArcSight(event);
    default:
      return normalizeGeneric(event);
  }
}

export default normalize;
