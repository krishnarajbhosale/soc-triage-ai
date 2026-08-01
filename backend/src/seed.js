import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';

import Alert from './models/Alert.js';
import { normalizeGeneric } from './normalizer/index.js';
import { triageAlert } from './services/groq.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_PATH = path.join(__dirname, 'data', 'sample-alerts.json');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function seed() {
  const { MONGO_URI } = process.env;
  if (!MONGO_URI) {
    console.error('[seed] MONGO_URI is not set in the environment');
    process.exit(1);
  }

  try {
    await mongoose.connect(MONGO_URI);
    console.log('[seed] connected to MongoDB');

    const raw = fs.readFileSync(SAMPLE_PATH, 'utf-8');
    const samples = JSON.parse(raw);
    console.log(`[seed] loaded ${samples.length} sample alerts`);

    let created = 0;
    let skipped = 0;

    for (let i = 0; i < samples.length; i += 1) {
      const sample = samples[i];
      const normalized = normalizeGeneric(sample);
      const label = `[${i + 1}/${samples.length}] ${normalized.title}`;

      const exists = await Alert.findOne({ fingerprint: normalized.fingerprint }).lean();
      if (exists) {
        skipped += 1;
        console.log(`${label} — skipped (fingerprint already exists)`);
        continue;
      }

      console.log(`${label} — triaging...`);
      const triage = await triageAlert(normalized);

      await Alert.create({ ...normalized, triage });
      created += 1;
      console.log(
        `${label} — saved (classification: ${triage.classification}, risk: ${triage.risk})`
      );

      // Throttle to avoid Groq rate limits.
      if (i < samples.length - 1) await sleep(500);
    }

    console.log(`[seed] done. created: ${created}, skipped: ${skipped}`);
  } catch (err) {
    console.error('[seed] failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log('[seed] disconnected from MongoDB');
    process.exit(process.exitCode || 0);
  }
}

seed();
