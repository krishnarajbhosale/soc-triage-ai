import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

console.log('MONGO_URI loaded:', process.env.MONGO_URI ? 'YES' : 'NO');

import http from 'http';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { Server } from 'socket.io';

import alertsRouter from './routes/alerts.js';
import triageRouter from './routes/triage.js';
import wazuhRouter from './routes/wazuh.js';
import reportsRouter from './routes/reports.js';
import incidentsRouter from './routes/incidents.js';

const app = express();
const server = http.createServer(app);

// Socket.io with CORS open to all origins.
export const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PATCH'],
  },
});

// Make the io instance available to routes via req.app.get('io').
app.set('io', io);

// Middleware
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// API routes
app.use('/api/alerts', alertsRouter);
app.use('/api/triage', triageRouter);
app.use('/api/wazuh', wazuhRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/incidents', incidentsRouter);

io.on('connection', (socket) => {
  console.log(`[socket] client connected: ${socket.id}`);
  socket.on('disconnect', () => {
    console.log(`[socket] client disconnected: ${socket.id}`);
  });
});

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;

async function start() {
  try {
    if (!MONGO_URI) {
      throw new Error('MONGO_URI is not set in the environment');
    }

    await mongoose.connect(MONGO_URI);
    console.log('[mongo] connected to MongoDB');

    server.listen(PORT, () => {
      console.log(`[server] listening on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('[startup] failed to start server:', err.message);
    process.exit(1);
  }
}

start();

export default app;
