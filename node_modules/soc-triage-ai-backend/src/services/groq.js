import Groq from 'groq-sdk';

const MODEL = 'llama-3.3-70b-versatile';
const TEMPERATURE = 0.2;
const MAX_TOKENS = 800;

let client = null;

/**
 * Lazily instantiate the Groq client so the module can be imported
 * even if the API key is configured later (or absent in tests).
 */
function getClient() {
  if (!client) {
    client = new Groq({ apiKey: process.env.GROQ_API_KEY });
  }
  return client;
}

const SYSTEM_PROMPT = `You are an expert Security Operations Center (SOC) analyst with deep experience in incident triage, threat detection, and the MITRE ATT&CK framework.

Your job is to analyze a single normalized security alert and produce a concise, accurate triage assessment that a Tier 1/Tier 2 analyst can act on immediately.

Guidelines:
- Be objective and evidence-based. Reason from the fields provided in the alert.
- Do not invent indicators that are not present in the alert.
- Map the activity to the most specific MITRE ATT&CK (sub-)technique. Prefer a sub-technique ID over its parent whenever the evidence identifies it (e.g. T1003.001 "LSASS Memory" rather than just T1003 when LSASS is dumped/accessed; T1003.002 for SAM).
- Recommendations must be specific, actionable next steps for an analyst.
- Respond with ONLY a single valid JSON object. No prose, no markdown, no code fences.`;

/**
 * Build the user prompt for a normalized alert.
 */
function buildUserPrompt(alert) {
  return `Analyze the following normalized security alert and return your triage assessment.

ALERT:
${JSON.stringify(alert, null, 2)}

Return ONLY a JSON object with EXACTLY this shape (no extra keys, no commentary, no markdown):
{
  "summary": "2-3 sentence plain English explanation of what happened and why it matters",
  "classification": "True Positive | False Positive | Needs Investigation",
  "confidence": 0-100,
  "risk": "Low | Medium | High | Critical",
  "recommendations": ["actionable step 1", "actionable step 2", "actionable step 3"],
  "mitre": { "technique_id": "Txxxx or Txxxx.xxx (use the sub-technique when identifiable)", "technique_name": "name", "tactic": "tactic name" }
}`;
}

/**
 * Remove markdown code fences (```json ... ```) and surrounding whitespace.
 */
function stripMarkdownFences(text = '') {
  let cleaned = text.trim();
  // Remove a leading ```json or ``` fence.
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '');
  // Remove a trailing ``` fence.
  cleaned = cleaned.replace(/\s*```$/i, '');
  return cleaned.trim();
}

/**
 * Best-effort extraction of the first JSON object in a string.
 */
function extractJsonObject(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1 || end < start) return text;
  return text.slice(start, end + 1);
}

/**
 * A safe fallback triage object used when the model output cannot be parsed
 * or the API call fails. Never throws.
 */
function fallbackTriage(reason = 'Unable to complete AI triage.') {
  return {
    summary: reason,
    classification: 'Needs Investigation',
    confidence: 0,
    risk: 'Medium',
    recommendations: [
      'Manually review the raw alert details.',
      'Correlate with related alerts and logs for additional context.',
      'Escalate to a senior analyst if malicious activity is suspected.',
    ],
    mitre: {
      technique_id: null,
      technique_name: null,
      tactic: null,
    },
    triaged_at: new Date(),
  };
}

const VALID_CLASSIFICATIONS = ['True Positive', 'False Positive', 'Needs Investigation'];
const VALID_RISKS = ['Low', 'Medium', 'High', 'Critical'];

/**
 * Coerce a parsed model response into the strict triage shape.
 */
function normalizeTriageResult(parsed) {
  const result = fallbackTriage();

  if (parsed && typeof parsed === 'object') {
    if (typeof parsed.summary === 'string' && parsed.summary.trim()) {
      result.summary = parsed.summary.trim();
    }
    if (VALID_CLASSIFICATIONS.includes(parsed.classification)) {
      result.classification = parsed.classification;
    }
    const conf = Number(parsed.confidence);
    if (!Number.isNaN(conf)) {
      result.confidence = Math.max(0, Math.min(100, conf));
    }
    if (VALID_RISKS.includes(parsed.risk)) {
      result.risk = parsed.risk;
    }
    if (Array.isArray(parsed.recommendations)) {
      result.recommendations = parsed.recommendations
        .filter((r) => typeof r === 'string' && r.trim())
        .map((r) => r.trim());
    }
    if (parsed.mitre && typeof parsed.mitre === 'object') {
      result.mitre = {
        technique_id: parsed.mitre.technique_id ?? null,
        technique_name: parsed.mitre.technique_name ?? null,
        tactic: parsed.mitre.tactic ?? null,
      };
    }
  }

  result.triaged_at = new Date();
  return result;
}

/**
 * Run AI triage on a normalized alert. Always resolves to a triage object;
 * never throws.
 *
 * @param {Object} normalizedAlert - the normalized alert produced by the normalizer
 * @returns {Promise<Object>} triage result
 */
export async function triageAlert(normalizedAlert) {
  if (!process.env.GROQ_API_KEY) {
    return fallbackTriage('GROQ_API_KEY is not configured; AI triage skipped.');
  }

  try {
    const completion = await getClient().chat.completions.create({
      model: MODEL,
      temperature: TEMPERATURE,
      max_tokens: MAX_TOKENS,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt(normalizedAlert) },
      ],
    });

    const content = completion?.choices?.[0]?.message?.content ?? '';
    if (!content) {
      return fallbackTriage('AI returned an empty response.');
    }

    const cleaned = stripMarkdownFences(content);

    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      // Retry with a best-effort extraction of the JSON object.
      try {
        parsed = JSON.parse(extractJsonObject(cleaned));
      } catch {
        return fallbackTriage('AI response could not be parsed as JSON.');
      }
    }

    return normalizeTriageResult(parsed);
  } catch (err) {
    return fallbackTriage(`AI triage failed: ${err?.message || 'unknown error'}`);
  }
}

// ---------------------------------------------------------------------------
// Incident-level triage: one combined Groq call for a group of related alerts.
// ---------------------------------------------------------------------------

const INCIDENT_SYSTEM_PROMPT = `You are an expert Security Operations Center (SOC) analyst. You are given a set of related security alerts that share a host and occurred close together in time. Treat them as ONE incident and produce a single combined triage.

Guidelines:
- Reason about the alerts as a time-ordered sequence and infer the likely attack progression.
- Map the activity to the most specific MITRE ATT&CK (sub-)techniques. Prefer sub-technique IDs over parents when the evidence identifies them (e.g. T1003.001 "LSASS Memory"). List EVERY distinct technique you can justify.
- Be objective and evidence-based. Do not invent indicators that are not present in the alerts.
- Recommendations must be specific, actionable next steps for an analyst.
- Respond with ONLY a single valid JSON object. No prose, no markdown, no code fences.`;

// Cap how many alerts are inlined into a single incident prompt, to stay well
// under the daily token budget for large (e.g. firewall sweep) incidents.
const MAX_PROMPT_ALERTS = 40;

function buildIncidentPrompt(alerts, context = {}) {
  const total = alerts.length;
  const sample = alerts.slice(0, MAX_PROMPT_ALERTS);
  const items = sample.map((a, i) => ({
    seq: i + 1,
    timestamp: a.timestamp,
    title: a.title,
    description: a.description,
    severity: a.severity,
    rule_id: a.rule_id,
  }));
  const truncatedNote =
    total > sample.length
      ? `\n\nNOTE: this incident has ${total} alerts; only the first ${sample.length} are shown above. Account for the full volume (${total}) in your assessment.`
      : '';

  const scope = [
    context.hostname ? `host "${context.hostname}"` : null,
    context.source_ip ? `source IP ${context.source_ip}` : null,
  ]
    .filter(Boolean)
    .join(' / ') || 'a single host';

  return `The following ${total} alert(s) are correlated into ONE incident on ${scope}, ordered chronologically.

ALERTS:
${JSON.stringify(items, null, 2)}${truncatedNote}

Return ONLY a JSON object with EXACTLY this shape (no extra keys, no commentary, no markdown):
{
  "summary": "2-3 sentence overview of the incident and why it matters",
  "classification": "True Positive | False Positive | Needs Investigation",
  "confidence": 0-100,
  "risk": "Low | Medium | High | Critical",
  "recommendations": ["actionable step 1", "actionable step 2", "actionable step 3"],
  "mitre_techniques": [ { "technique_id": "Txxxx or Txxxx.xxx", "technique_name": "name", "tactic": "tactic name" } ],
  "attack_narrative": "2-4 sentences telling the story in time order (e.g. 'procdump.exe accessed lsass.exe, then a memory dump file was written 40s later, indicating an active LSASS credential dump')"
}`;
}

/** Safe fallback for incident triage; never throws. */
function fallbackIncidentTriage(reason = 'Unable to complete AI incident triage.') {
  return {
    summary: reason,
    classification: 'Needs Investigation',
    confidence: 0,
    risk: 'Medium',
    recommendations: [
      'Review the correlated alerts manually and reconstruct the timeline.',
      'Confirm whether the activity is authorized administration or malicious.',
      'Escalate to a senior analyst if compromise is suspected.',
    ],
    mitre_techniques: [],
    attack_narrative: reason,
    triaged_at: new Date(),
  };
}

/** Coerce a parsed model response into the strict incident-triage shape. */
function normalizeIncidentTriage(parsed) {
  const result = fallbackIncidentTriage('AI incident triage produced no usable result.');

  if (parsed && typeof parsed === 'object') {
    if (typeof parsed.summary === 'string' && parsed.summary.trim()) {
      result.summary = parsed.summary.trim();
    }
    if (VALID_CLASSIFICATIONS.includes(parsed.classification)) {
      result.classification = parsed.classification;
    }
    const conf = Number(parsed.confidence);
    if (!Number.isNaN(conf)) {
      result.confidence = Math.max(0, Math.min(100, conf));
    }
    if (VALID_RISKS.includes(parsed.risk)) {
      result.risk = parsed.risk;
    }
    if (Array.isArray(parsed.recommendations)) {
      result.recommendations = parsed.recommendations
        .filter((r) => typeof r === 'string' && r.trim())
        .map((r) => r.trim());
    }
    if (Array.isArray(parsed.mitre_techniques)) {
      const seen = new Set();
      result.mitre_techniques = parsed.mitre_techniques
        .filter((m) => m && typeof m === 'object' && m.technique_id)
        .map((m) => ({
          technique_id: String(m.technique_id),
          technique_name: m.technique_name ?? null,
          tactic: m.tactic ?? null,
        }))
        .filter((m) => (seen.has(m.technique_id) ? false : seen.add(m.technique_id)));
    }
    if (typeof parsed.attack_narrative === 'string' && parsed.attack_narrative.trim()) {
      result.attack_narrative = parsed.attack_narrative.trim();
    }
  }

  result.triaged_at = new Date();
  return result;
}

/**
 * Run one combined AI triage over all alerts in an incident. Always resolves
 * to an incident-triage object; never throws.
 *
 * @param {Array<Object>} alerts - member alerts, ideally in chronological order
 * @param {Object} context - { hostname, source_ip } for prompt scoping
 */
export async function triageIncident(alerts, context = {}) {
  if (!process.env.GROQ_API_KEY) {
    return fallbackIncidentTriage('GROQ_API_KEY is not configured; incident triage skipped.');
  }

  const list = Array.isArray(alerts) ? alerts : [];
  if (list.length === 0) {
    return fallbackIncidentTriage('Incident has no alerts to triage.');
  }

  try {
    const completion = await getClient().chat.completions.create({
      model: MODEL,
      temperature: TEMPERATURE,
      max_tokens: 1200,
      messages: [
        { role: 'system', content: INCIDENT_SYSTEM_PROMPT },
        { role: 'user', content: buildIncidentPrompt(list, context) },
      ],
    });

    const content = completion?.choices?.[0]?.message?.content ?? '';
    if (!content) return fallbackIncidentTriage('AI returned an empty response.');

    const cleaned = stripMarkdownFences(content);
    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      try {
        parsed = JSON.parse(extractJsonObject(cleaned));
      } catch {
        return fallbackIncidentTriage('AI response could not be parsed as JSON.');
      }
    }

    return normalizeIncidentTriage(parsed);
  } catch (err) {
    return fallbackIncidentTriage(`AI incident triage failed: ${err?.message || 'unknown error'}`);
  }
}

export default triageAlert;
