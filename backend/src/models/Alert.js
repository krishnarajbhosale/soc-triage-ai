import mongoose from 'mongoose';

const { Schema } = mongoose;

const mitreSchema = new Schema(
  {
    technique_id: { type: String },
    technique_name: { type: String },
    tactic: { type: String },
  },
  { _id: false }
);

const triageSchema = new Schema(
  {
    summary: { type: String },
    classification: {
      type: String,
      // 'Informational' is used for connector housekeeping events that skip AI triage.
      enum: ['True Positive', 'False Positive', 'Needs Investigation', 'Informational'],
    },
    confidence: { type: Number, min: 0, max: 100 },
    risk: {
      // 'None' is used for non-security housekeeping events.
      type: String,
      enum: ['None', 'Low', 'Medium', 'High', 'Critical'],
    },
    recommendations: { type: [String], default: [] },
    mitre: { type: mitreSchema, default: () => ({}) },
    triaged_at: { type: Date },
  },
  { _id: false }
);

const alertSchema = new Schema(
  {
    // Raw data
    raw: { type: Object },
    source_type: {
      type: String,
      enum: ['wazuh', 'arcsight', 'sample', 'manual'],
    },

    // Normalized fields
    title: { type: String },
    severity: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
    },
    severity_score: { type: Number, min: 0, max: 15 },
    source_ip: { type: String },
    destination_ip: { type: String },
    hostname: { type: String },
    description: { type: String },
    rule_id: { type: String },
    timestamp: { type: Date },

    // AI triage result
    triage: { type: triageSchema, default: () => ({}) },

    // True when triage was assigned directly (housekeeping/noise) instead of via Groq.
    skipped_triage: { type: Boolean, default: false },

    // Analyst fields
    status: {
      type: String,
      enum: ['Open', 'In Progress', 'Closed', 'False Positive'],
      default: 'Open',
    },
    analyst_notes: { type: String },
    analyst_feedback: {
      type: String,
      enum: ['correct', 'incorrect', null],
      default: null,
    },
    assigned_to: { type: String },

    // Deduplication
    fingerprint: { type: String, index: true },
    duplicate_count: { type: Number, default: 1 },

    // Idempotency key: the OpenSearch document _id of the source alert.
    // Guarantees the same indexed event is imported at most once, while
    // preserving genuinely distinct incidents that share a fingerprint.
    source_event_id: { type: String, index: true, unique: true, sparse: true },

    // Link back to the correlated Incident this alert belongs to (if any).
    incident_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Incident', index: true },
  },
  { timestamps: true }
);

const Alert = mongoose.model('Alert', alertSchema);

export default Alert;
