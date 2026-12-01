export type CrowdLevel =
  | 'LOW'
  | 'MODERATE'
  | 'HIGH'
  | 'CRITICAL'
  | 'SENSOR_FAULT'
  | 'CONFIG_ERROR';

export type SensorStatus = 'OK' | 'DEGRADED' | 'FAULT';

export type TelemetrySource = 'esp32_hardware' | 'endpoint_verification_test';

export interface ThresholdConfig {
  moderateThreshold: number;
  highThreshold: number;
  criticalThreshold: number;
  baselineDistanceCm: number;
  detectionMarginCm: number;
  maxZoneCapacityEst: number;
  updatedAt: string;
}

export interface TelemetryRecord {
  id: string;
  receivedAt: string;
  deviceId: string;
  stationZone: string;
  firmwareVersion: string;
  source: TelemetrySource;
  uptimeMs: number;
  wifiRssi: number;
  sensorStatus: SensorStatus;
  gateAValid: boolean;
  gateBValid: boolean;
  distanceACm: number;
  distanceBCm: number;
  pirMotionDetected: boolean;
  beamOccupiedPct: number;
  motionDutyPct: number;
  entriesCount: number;
  exitsCount: number;
  netEstimatedOccupancy: number;
  crowdIndex: number;
  crowdLevel: CrowdLevel;
  alertActive: boolean;
  diagnosticMessage: string;
}

export interface DeviceSummary {
  deviceId: string;
  stationZone: string;
  firmwareVersion: string;
  lastSeenAt: string;
  wifiRssi: number;
  source: TelemetrySource;
  sensorStatus: SensorStatus;
  crowdLevel: CrowdLevel;
}

export interface TelemetryStateResponse {
  latest: TelemetryRecord | null;
  history: TelemetryRecord[];
  devices: DeviceSummary[];
  thresholds: ThresholdConfig;
  serverTime: string;
  ingestUrlHint: string;
}

export interface ProjectFileItem {
  id: string;
  path: string;
  category: 'firmware' | 'documentation';
  language: string;
  description: string;
  content: string;
}
