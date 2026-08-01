import mongoose from 'mongoose';

const { Schema } = mongoose;

// A MITRE technique reference. An incident can span several of these.
const incidentMitreSchema = new Schema(
  {
    technique_id: { type: String },
    technique_name: { type: String },
    tactic: { type: String },
  },
  { _id: false }
);

const incidentTriageSchema = new Schema(
  {
    summary: { type: String },
    classification: {
      type: String,
      enum: ['True Positive', 'False Positive', 'Needs Investigation', 'Informational'],
    },
    confidence: { type: Number, min: 0, max: 100 },
    risk: {
      type: String,
      enum: ['None', 'Low', 'Medium', 'High', 'Critical'],
    },
    recommendations: { type: [String], default: [] },
    // Distinct techniques observed across the incident's alerts.
    mitre_techniques: { type: [incidentMitreSchema], default: [] },
    // Short, time-ordered paragraph describing the likely attack sequence.
    attack_narrative: { type: String },
    triaged_at: { type: Date },
  },
  { _id: false }
);

const incidentSchema = new Schema(
  {
    // Grouping key: hostname preferred, source_ip as fallback.
    hostname: { type: String, index: true },
    source_ip: { type: String, index: true },

    // Member alerts, in the order they were attached.
    alert_ids: [{ type: Schema.Types.ObjectId, ref: 'Alert' }],

    first_seen: { type: Date },
    last_seen: { type: Date, index: true },

    status: {
      type: String,
      enum: ['Open', 'Investigating', 'Closed', 'False Positive'],
      default: 'Open',
    },

    // Combined, incident-level AI triage (one Groq call for the whole group).
    triage: { type: incidentTriageSchema, default: () => ({}) },
  },
  { timestamps: true }
);

const Incident = mongoose.model('Incident', incidentSchema);

export default Incident;
