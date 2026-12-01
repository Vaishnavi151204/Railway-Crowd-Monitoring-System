import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import type {
  CrowdLevel,
  DeviceSummary,
  ProjectFileItem,
  SensorStatus,
  TelemetryRecord,
  TelemetrySource,
  ThresholdConfig,
} from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const STORE_FILE = path.resolve(DATA_DIR, 'telemetry_store.json');
const MAX_HISTORY_RECORDS = 500;

interface PersistedStore {
  thresholds: ThresholdConfig;
  history: TelemetryRecord[];
}

const DEFAULT_THRESHOLDS: ThresholdConfig = {
  moderateThreshold: 35,
  highThreshold: 65,
  criticalThreshold: 85,
  baselineDistanceCm: 200,
  detectionMarginCm: 35,
  maxZoneCapacityEst: 25,
  updatedAt: new Date().toISOString(),
};

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadStore(): PersistedStore {
  ensureDataDir();
  if (!fs.existsSync(STORE_FILE)) {
    return {
      thresholds: { ...DEFAULT_THRESHOLDS },
      history: [],
    };
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedStore>;
    return {
      thresholds: parsed.thresholds
        ? { ...DEFAULT_THRESHOLDS, ...parsed.thresholds }
        : { ...DEFAULT_THRESHOLDS },
      history: Array.isArray(parsed.history) ? parsed.history.slice(-MAX_HISTORY_RECORDS) : [],
    };
  } catch {
    return {
      thresholds: { ...DEFAULT_THRESHOLDS },
      history: [],
    };
  }
}

function saveStore(store: PersistedStore): void {
  ensureDataDir();
  const tempPath = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tempPath, STORE_FILE);
}

const store: PersistedStore = loadStore();
const sseClients = new Set<Response>();

function broadcastSse(eventName: string, payload: unknown): void {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
}

function sanitizeString(input: unknown, fallback: string, maxLen: number): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim().replace(/[\r\n\t]/g, ' ');
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function toFiniteNumber(input: unknown, fallback: number): number {
  const num = typeof input === 'number' ? input : Number(input);
  return Number.isFinite(num) ? num : fallback;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function validateThresholdsPayload(body: Record<string, unknown>): {
  valid: boolean;
  error?: string;
  config?: ThresholdConfig;
} {
  const moderateThreshold = toFiniteNumber(body.moderateThreshold, NaN);
  const highThreshold = toFiniteNumber(body.highThreshold, NaN);
  const criticalThreshold = toFiniteNumber(body.criticalThreshold, NaN);
  const baselineDistanceCm = toFiniteNumber(body.baselineDistanceCm, NaN);
  const detectionMarginCm = toFiniteNumber(body.detectionMarginCm, NaN);
  const maxZoneCapacityEst = Math.round(toFiniteNumber(body.maxZoneCapacityEst, NaN));

  if (
    !Number.isFinite(moderateThreshold) ||
    !Number.isFinite(highThreshold) ||
    !Number.isFinite(criticalThreshold) ||
    !Number.isFinite(baselineDistanceCm) ||
    !Number.isFinite(detectionMarginCm) ||
    !Number.isFinite(maxZoneCapacityEst)
  ) {
    return { valid: false, error: 'All threshold and calibration fields must be valid finite numbers.' };
  }

  if (
    moderateThreshold <= 0 ||
    moderateThreshold >= highThreshold ||
    highThreshold >= criticalThreshold ||
    criticalThreshold > 100
  ) {
    return {
      valid: false,
      error: 'Threshold ordering invalid: require 0 < Moderate < High < Critical <= 100.',
    };
  }

  if (baselineDistanceCm < 40 || baselineDistanceCm > 400) {
    return {
      valid: false,
      error: 'Baseline corridor width must be between 40 cm and 400 cm (HC-SR04 valid range).',
    };
  }

  if (detectionMarginCm < 10 || detectionMarginCm >= baselineDistanceCm - 15) {
    return {
      valid: false,
      error: 'Detection margin must be at least 10 cm and at least 15 cm smaller than baseline corridor width.',
    };
  }

  if (maxZoneCapacityEst < 1 || maxZoneCapacityEst > 5000) {
    return {
      valid: false,
      error: 'Max zone capacity reference must be between 1 and 5000.',
    };
  }

  return {
    valid: true,
    config: {
      moderateThreshold,
      highThreshold,
      criticalThreshold,
      baselineDistanceCm,
      detectionMarginCm,
      maxZoneCapacityEst,
      updatedAt: new Date().toISOString(),
    },
  };
}

function classifyCrowdLevel(
  crowdIndex: number,
  sensorStatus: SensorStatus,
  gateAValid: boolean,
  gateBValid: boolean,
  thresholds: ThresholdConfig,
): { level: CrowdLevel; alertActive: boolean; diagnostic: string } {
  // Never classify failed sensor readings as normal crowd conditions
  if (sensorStatus === 'FAULT' || !gateAValid || !gateBValid) {
    return {
      level: 'SENSOR_FAULT',
      alertActive: true,
      diagnostic: `Sensor fault detected (status=${sensorStatus}, gateAValid=${gateAValid}, gateBValid=${gateBValid})`,
    };
  }

  if (crowdIndex >= thresholds.criticalThreshold) {
    return {
      level: 'CRITICAL',
      alertActive: true,
      diagnostic: `CRITICAL overcrowding threshold reached (${crowdIndex.toFixed(1)} >= ${thresholds.criticalThreshold})`,
    };
  }
  if (crowdIndex >= thresholds.highThreshold) {
    return {
      level: 'HIGH',
      alertActive: true,
      diagnostic: `HIGH warning threshold exceeded (${crowdIndex.toFixed(1)} >= ${thresholds.highThreshold})`,
    };
  }
  if (crowdIndex >= thresholds.moderateThreshold) {
    return {
      level: 'MODERATE',
      alertActive: false,
      diagnostic: `MODERATE crowd activity (${crowdIndex.toFixed(1)} >= ${thresholds.moderateThreshold})`,
    };
  }
  return {
    level: 'LOW',
    alertActive: false,
    diagnostic: `LOW normal crowd conditions (${crowdIndex.toFixed(1)} < ${thresholds.moderateThreshold})`,
  };
}

function computeDeviceSummaries(history: TelemetryRecord[]): DeviceSummary[] {
  const byDevice = new Map<string, DeviceSummary>();
  for (const rec of history) {
    byDevice.set(rec.deviceId, {
      deviceId: rec.deviceId,
      stationZone: rec.stationZone,
      firmwareVersion: rec.firmwareVersion,
      lastSeenAt: rec.receivedAt,
      wifiRssi: rec.wifiRssi,
      source: rec.source,
      sensorStatus: rec.sensorStatus,
      crowdLevel: rec.crowdLevel,
    });
  }
  return Array.from(byDevice.values()).sort((a, b) =>
    b.lastSeenAt.localeCompare(a.lastSeenAt),
  );
}

const PROJECT_FILE_MANIFEST: Array<{
  id: string;
  relPath: string;
  category: 'firmware' | 'documentation';
  language: string;
  description: string;
}> = [
  {
    id: 'ino',
    relPath: 'firmware/esp32_crowd_monitor/esp32_crowd_monitor.ino',
    category: 'firmware',
    language: 'cpp',
    description: 'Main Arduino IDE sketch orchestrating 2 Hz sensor sampling, threshold evaluation, and 5 s Wi-Fi JSON telemetry.',
  },
  {
    id: 'config-h',
    relPath: 'firmware/esp32_crowd_monitor/config.h',
    category: 'firmware',
    language: 'cpp',
    description: 'Verified GPIO pin definitions, Wi-Fi/server endpoint settings, and default corridor calibration constants.',
  },
  {
    id: 'sensors-h',
    relPath: 'firmware/esp32_crowd_monitor/sensors.h',
    category: 'firmware',
    language: 'cpp',
    description: 'Hardware abstraction header for dual HC-SR04 ultrasonic sensors and HC-SR501 PIR motion detector.',
  },
  {
    id: 'sensors-cpp',
    relPath: 'firmware/esp32_crowd_monitor/sensors.cpp',
    category: 'firmware',
    language: 'cpp',
    description: '3-sample median filtering, anti-crosstalk timing, bounds checking [2..400 cm], and fail-streak fault detection.',
  },
  {
    id: 'crowd-logic-h',
    relPath: 'firmware/esp32_crowd_monitor/crowd_logic.h',
    category: 'firmware',
    language: 'cpp',
    description: 'Crowd density index calculation, directional passage tracking, and threshold evaluation API.',
  },
  {
    id: 'crowd-logic-cpp',
    relPath: 'firmware/esp32_crowd_monitor/crowd_logic.cpp',
    category: 'firmware',
    language: 'cpp',
    description: 'A<->B directional state machine, rolling 30s duty cycle, fault-safe classification, and LED/buzzer control.',
  },
  {
    id: 'wifi-comms-h',
    relPath: 'firmware/esp32_crowd_monitor/wifi_comms.h',
    category: 'firmware',
    language: 'cpp',
    description: 'Non-blocking Wi-Fi station manager and HTTP JSON telemetry client header.',
  },
  {
    id: 'wifi-comms-cpp',
    relPath: 'firmware/esp32_crowd_monitor/wifi_comms.cpp',
    category: 'firmware',
    language: 'cpp',
    description: 'Auto-reconnecting Wi-Fi loop, fixed-buffer JSON serialization, HTTP POST, and threshold sync.',
  },
  {
    id: 'readme',
    relPath: 'README.md',
    category: 'documentation',
    language: 'markdown',
    description: 'Complete project overview, folder structure, Arduino IDE setup, and dashboard execution guide.',
  },
  {
    id: 'wiring-doc',
    relPath: 'docs/HARDWARE_WIRING.md',
    category: 'documentation',
    language: 'markdown',
    description: 'Confirmed BOM, 5V-to-3.3V voltage divider calculation, GPIO pin map, and sensor placement rules.',
  },
  {
    id: 'arch-doc',
    relPath: 'docs/SYSTEM_ARCHITECTURE.md',
    category: 'documentation',
    language: 'markdown',
    description: 'End-to-end architecture diagram, Crowd Density Index formula, and JSON payload specification.',
  },
  {
    id: 'test-doc',
    relPath: 'docs/TESTING_AND_DEBUGGING.md',
    category: 'documentation',
    language: 'markdown',
    description: 'Physical bench verification checklist, troubleshooting matrix, and hardware observation log template.',
  },
  {
    id: 'future-doc',
    relPath: 'docs/FUTURE_ENHANCEMENTS.md',
    category: 'documentation',
    language: 'markdown',
    description: 'Scalability roadmap: MQTT over TLS, thermal infrared arrays, VL53L1X ToF, and LittleFS edge buffering.',
  },
];

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      serverTime: new Date().toISOString(),
      recordedPackets: store.history.length,
    });
  });

  app.get('/api/telemetry', (req: Request, res: Response) => {
    const host = req.get('host') || `localhost:${PORT}`;
    const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
    const ingestUrlHint = process.env.APP_URL
      ? `${process.env.APP_URL.replace(/\/$/, '')}/api/telemetry`
      : `${proto}://${host}/api/telemetry`;

    const latest = store.history.length > 0 ? store.history[store.history.length - 1] : null;
    res.json({
      latest,
      history: store.history.slice(-150).reverse(),
      devices: computeDeviceSummaries(store.history),
      thresholds: store.thresholds,
      serverTime: new Date().toISOString(),
      ingestUrlHint,
    });
  });

  app.post('/api/telemetry', (req: Request, res: Response) => {
    const requiredIngestKey = process.env.TELEMETRY_INGEST_KEY;
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ error: 'Request body must be a JSON object.' });
      return;
    }

    const sourceRaw = body.source === 'endpoint_verification_test'
      ? 'endpoint_verification_test'
      : 'esp32_hardware';

    // If TELEMETRY_INGEST_KEY is configured, enforce X-Device-Key for hardware ingestion
    if (requiredIngestKey && sourceRaw === 'esp32_hardware') {
      const providedKey = req.header('X-Device-Key') || '';
      if (providedKey !== requiredIngestKey) {
        res.status(401).json({ error: 'Invalid or missing X-Device-Key header.' });
        return;
      }
    }

    const rawSensorStatus = body.sensorStatus;
    const sensorStatus: SensorStatus =
      rawSensorStatus === 'OK' || rawSensorStatus === 'DEGRADED' || rawSensorStatus === 'FAULT'
        ? rawSensorStatus
        : 'FAULT';

    const gateAValid = typeof body.gateAValid === 'boolean' ? body.gateAValid : false;
    const gateBValid = typeof body.gateBValid === 'boolean' ? body.gateBValid : false;
    const distanceACm = toFiniteNumber(body.distanceACm, -1);
    const distanceBCm = toFiniteNumber(body.distanceBCm, -1);
    const pirMotionDetected = Boolean(body.pirMotionDetected);
    const beamOccupiedPct = clamp(toFiniteNumber(body.beamOccupiedPct, 0), 0, 100);
    const motionDutyPct = clamp(toFiniteNumber(body.motionDutyPct, 0), 0, 100);
    const entriesCount = Math.max(0, Math.round(toFiniteNumber(body.entriesCount, 0)));
    const exitsCount = Math.max(0, Math.round(toFiniteNumber(body.exitsCount, 0)));
    const netEstimatedOccupancy = Math.max(
      0,
      Math.round(toFiniteNumber(body.netEstimatedOccupancy, Math.max(0, entriesCount - exitsCount))),
    );
    const crowdIndex = clamp(toFiniteNumber(body.crowdIndex, 0), 0, 100);
    const wifiRssi = clamp(Math.round(toFiniteNumber(body.wifiRssi, -65)), -120, 0);
    const uptimeMs = Math.max(0, Math.round(toFiniteNumber(body.uptimeMs, 0)));

    const source: TelemetrySource = sourceRaw;
    const evaluated = classifyCrowdLevel(
      crowdIndex,
      sensorStatus,
      gateAValid,
      gateBValid,
      store.thresholds,
    );

    const record: TelemetryRecord = {
      id: crypto.randomUUID(),
      receivedAt: new Date().toISOString(),
      deviceId: sanitizeString(body.deviceId, 'ESP32-UNKNOWN', 64),
      stationZone: sanitizeString(body.stationZone, 'Platform Zone', 100),
      firmwareVersion: sanitizeString(body.firmwareVersion, '1.0.0', 24),
      source,
      uptimeMs,
      wifiRssi,
      sensorStatus,
      gateAValid,
      gateBValid,
      distanceACm: Number(distanceACm.toFixed(2)),
      distanceBCm: Number(distanceBCm.toFixed(2)),
      pirMotionDetected,
      beamOccupiedPct: Number(beamOccupiedPct.toFixed(1)),
      motionDutyPct: Number(motionDutyPct.toFixed(1)),
      entriesCount,
      exitsCount,
      netEstimatedOccupancy,
      crowdIndex: Number(crowdIndex.toFixed(1)),
      crowdLevel: evaluated.level,
      alertActive: evaluated.alertActive,
      diagnosticMessage: sanitizeString(body.diagnosticMessage, evaluated.diagnostic, 160),
    };

    store.history.push(record);
    if (store.history.length > MAX_HISTORY_RECORDS) {
      store.history = store.history.slice(-MAX_HISTORY_RECORDS);
    }
    saveStore(store);

    broadcastSse('telemetry', {
      latest: record,
      devices: computeDeviceSummaries(store.history),
    });

    res.status(201).json({
      accepted: true,
      record,
    });
  });

  app.delete('/api/telemetry', (_req: Request, res: Response) => {
    store.history = [];
    saveStore(store);
    broadcastSse('reset', { serverTime: new Date().toISOString() });
    res.json({ cleared: true });
  });

  app.get('/api/thresholds', (_req: Request, res: Response) => {
    res.json(store.thresholds);
  });

  app.put('/api/thresholds', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ error: 'Threshold payload must be a JSON object.' });
      return;
    }

    const validation = validateThresholdsPayload(body);
    if (!validation.valid || !validation.config) {
      res.status(400).json({ error: validation.error || 'Invalid threshold configuration.' });
      return;
    }

    store.thresholds = validation.config;
    saveStore(store);
    broadcastSse('thresholds', store.thresholds);
    res.json(store.thresholds);
  });

  app.get('/api/stream', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    sseClients.add(res);
    res.write(`event: connected\ndata: ${JSON.stringify({ serverTime: new Date().toISOString() })}\n\n`);

    const heartbeatTimer = setInterval(() => {
      try {
        res.write(`event: heartbeat\ndata: ${JSON.stringify({ serverTime: new Date().toISOString() })}\n\n`);
      } catch {
        clearInterval(heartbeatTimer);
        sseClients.delete(res);
      }
    }, 10000);

    req.on('close', () => {
      clearInterval(heartbeatTimer);
      sseClients.delete(res);
    });
  });

  app.get('/api/project-files', (_req: Request, res: Response) => {
    const items: ProjectFileItem[] = [];
    for (const entry of PROJECT_FILE_MANIFEST) {
      const resolved = path.resolve(ROOT_DIR, entry.relPath);
      if (!resolved.startsWith(ROOT_DIR + path.sep)) {
        continue;
      }
      let content = '';
      if (fs.existsSync(resolved)) {
        content = fs.readFileSync(resolved, 'utf-8');
      }
      items.push({
        id: entry.id,
        path: entry.relPath,
        category: entry.category,
        language: entry.language,
        description: entry.description,
        content,
      });
    }
    res.json({ files: items });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RailPulse monitoring server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
