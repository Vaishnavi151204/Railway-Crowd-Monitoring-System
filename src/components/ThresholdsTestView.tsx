import React, { useEffect, useState } from 'react';
import { Check, Copy, Play, Save, ShieldAlert } from 'lucide-react';
import type { ThresholdConfig } from '../types';

interface ThresholdsTestViewProps {
  thresholds: ThresholdConfig;
  ingestUrlHint: string;
  onSaveThresholds: (next: Omit<ThresholdConfig, 'updatedAt'>) => Promise<void>;
  onSendTestPacket: (payload: Record<string, unknown>) => Promise<void>;
  onNavigateMonitor: () => void;
}

export const ThresholdsTestView: React.FC<ThresholdsTestViewProps> = ({
  thresholds,
  ingestUrlHint,
  onSaveThresholds,
  onSendTestPacket,
  onNavigateMonitor,
}) => {
  const [moderateThreshold, setModerateThreshold] = useState(thresholds.moderateThreshold);
  const [highThreshold, setHighThreshold] = useState(thresholds.highThreshold);
  const [criticalThreshold, setCriticalThreshold] = useState(thresholds.criticalThreshold);
  const [baselineDistanceCm, setBaselineDistanceCm] = useState(thresholds.baselineDistanceCm);
  const [detectionMarginCm, setDetectionMarginCm] = useState(thresholds.detectionMarginCm);
  const [maxZoneCapacityEst, setMaxZoneCapacityEst] = useState(thresholds.maxZoneCapacityEst);

  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [testBusy, setTestBusy] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [copiedCurl, setCopiedCurl] = useState(false);

  useEffect(() => {
    setModerateThreshold(thresholds.moderateThreshold);
    setHighThreshold(thresholds.highThreshold);
    setCriticalThreshold(thresholds.criticalThreshold);
    setBaselineDistanceCm(thresholds.baselineDistanceCm);
    setDetectionMarginCm(thresholds.detectionMarginCm);
    setMaxZoneCapacityEst(thresholds.maxZoneCapacityEst);
  }, [thresholds]);

  const clientValidationError = (() => {
    if (
      moderateThreshold <= 0 ||
      moderateThreshold >= highThreshold ||
      highThreshold >= criticalThreshold ||
      criticalThreshold > 100
    ) {
      return 'Invalid ordering: require 0 < Moderate < High < Critical <= 100.';
    }
    if (baselineDistanceCm < 40 || baselineDistanceCm > 400) {
      return 'Baseline corridor width must be between 40 cm and 400 cm (HC-SR04 limit).';
    }
    if (detectionMarginCm < 10 || detectionMarginCm >= baselineDistanceCm - 15) {
      return 'Detection margin must be >= 10 cm and at least 15 cm below baseline width.';
    }
    if (maxZoneCapacityEst < 1) {
      return 'Reference zone capacity must be at least 1.';
    }
    return null;
  })();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(null);

    if (clientValidationError) {
      setSaveError(clientValidationError);
      return;
    }

    setSaving(true);
    try {
      await onSaveThresholds({
        moderateThreshold,
        highThreshold,
        criticalThreshold,
        baselineDistanceCm,
        detectionMarginCm,
        maxZoneCapacityEst,
      });
      setSaveSuccess('Thresholds validated and saved. ESP32 nodes will sync on next 30s poll.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save thresholds.');
    } finally {
      setSaving(false);
    }
  };

  const triggerVerificationPacket = async (
    scenario: 'low' | 'moderate' | 'high' | 'critical' | 'fault',
  ) => {
    setTestBusy(true);
    setTestResult(null);
    try {
      const payloads: Record<typeof scenario, Record<string, unknown>> = {
        low: {
          deviceId: 'ESP32-PF1-NORTH',
          stationZone: 'Platform 1 Footbridge North',
          firmwareVersion: '1.0.0',
          source: 'endpoint_verification_test',
          uptimeMs: 60000,
          wifiRssi: -56,
          sensorStatus: 'OK',
          gateAValid: true,
          gateBValid: true,
          distanceACm: baselineDistanceCm - 2,
          distanceBCm: baselineDistanceCm - 1,
          pirMotionDetected: false,
          beamOccupiedPct: 8.0,
          motionDutyPct: 15.0,
          entriesCount: 6,
          exitsCount: 4,
          netEstimatedOccupancy: 2,
          crowdIndex: Math.max(5, Number((moderateThreshold * 0.5).toFixed(1))),
        },
        moderate: {
          deviceId: 'ESP32-PF1-NORTH',
          stationZone: 'Platform 1 Footbridge North',
          firmwareVersion: '1.0.0',
          source: 'endpoint_verification_test',
          uptimeMs: 95000,
          wifiRssi: -58,
          sensorStatus: 'OK',
          gateAValid: true,
          gateBValid: true,
          distanceACm: Math.max(20, baselineDistanceCm - detectionMarginCm - 15),
          distanceBCm: baselineDistanceCm - 3,
          pirMotionDetected: true,
          beamOccupiedPct: 42.0,
          motionDutyPct: 60.0,
          entriesCount: 18,
          exitsCount: 8,
          netEstimatedOccupancy: 10,
          crowdIndex: Number(((moderateThreshold + highThreshold) / 2).toFixed(1)),
        },
        high: {
          deviceId: 'ESP32-PF1-NORTH',
          stationZone: 'Platform 1 Footbridge North',
          firmwareVersion: '1.0.0',
          source: 'endpoint_verification_test',
          uptimeMs: 130000,
          wifiRssi: -61,
          sensorStatus: 'OK',
          gateAValid: true,
          gateBValid: true,
          distanceACm: 62.4,
          distanceBCm: 74.1,
          pirMotionDetected: true,
          beamOccupiedPct: 72.0,
          motionDutyPct: 85.0,
          entriesCount: 28,
          exitsCount: 10,
          netEstimatedOccupancy: 18,
          crowdIndex: Number(((highThreshold + criticalThreshold) / 2).toFixed(1)),
        },
        critical: {
          deviceId: 'ESP32-PF1-NORTH',
          stationZone: 'Platform 1 Footbridge North',
          firmwareVersion: '1.0.0',
          source: 'endpoint_verification_test',
          uptimeMs: 180000,
          wifiRssi: -63,
          sensorStatus: 'OK',
          gateAValid: true,
          gateBValid: true,
          distanceACm: 38.0,
          distanceBCm: 41.5,
          pirMotionDetected: true,
          beamOccupiedPct: 93.0,
          motionDutyPct: 98.0,
          entriesCount: 41,
          exitsCount: 12,
          netEstimatedOccupancy: 29,
          crowdIndex: Math.min(99, Number((criticalThreshold + 7).toFixed(1))),
        },
        fault: {
          deviceId: 'ESP32-PF1-NORTH',
          stationZone: 'Platform 1 Footbridge North',
          firmwareVersion: '1.0.0',
          source: 'endpoint_verification_test',
          uptimeMs: 210000,
          wifiRssi: -59,
          sensorStatus: 'FAULT',
          gateAValid: false,
          gateBValid: true,
          distanceACm: -1.0,
          distanceBCm: 194.2,
          pirMotionDetected: false,
          beamOccupiedPct: 0,
          motionDutyPct: 0,
          entriesCount: 41,
          exitsCount: 12,
          netEstimatedOccupancy: 29,
          crowdIndex: 0,
          diagnosticMessage: 'Sensor fault: Gate A ultrasonic echo timeout',
        },
      };

      await onSendTestPacket(payloads[scenario]);
      setTestResult(
        `Sent "${scenario.toUpperCase()}" verification packet to /api/telemetry. Tagged as Endpoint Verification Test in Live Monitor.`,
      );
    } catch (err) {
      setTestResult(err instanceof Error ? err.message : 'Test request failed.');
    } finally {
      setTestBusy(false);
    }
  };

  const curlCommand = `curl -X POST "${ingestUrlHint}" \\
  -H "Content-Type: application/json" \\
  -d '{"deviceId":"ESP32-PF1-NORTH","stationZone":"Platform 1 Footbridge North","source":"esp32_hardware","sensorStatus":"OK","gateAValid":true,"gateBValid":true,"distanceACm":192.5,"distanceBCm":194.0,"pirMotionDetected":false,"beamOccupiedPct":12.0,"motionDutyPct":20.0,"entriesCount":4,"exitsCount":2,"netEstimatedOccupancy":2,"crowdIndex":15.2}'`;

  const handleCopyCurl = async () => {
    await navigator.clipboard.writeText(curlCommand);
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
          Threshold Calibration &amp; Endpoint Verification
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Configure crowd classification boundaries synced to ESP32 nodes and test alert / fault
          handling on the telemetry API.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Threshold Calibration Form */}
        <form
          onSubmit={handleSave}
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-5"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Crowd Density Thresholds (0–100 Index)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Strict ordering enforced: 0 &lt; Moderate &lt; High &lt; Critical &le; 100
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Moderate (&ge;)</span>
              <input
                type="number"
                min={1}
                max={97}
                step={1}
                value={moderateThreshold}
                onChange={(e) => setModerateThreshold(Number(e.target.value))}
                className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">High Warning (&ge;)</span>
              <input
                type="number"
                min={2}
                max={98}
                step={1}
                value={highThreshold}
                onChange={(e) => setHighThreshold(Number(e.target.value))}
                className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Critical Alert (&ge;)</span>
              <input
                type="number"
                min={3}
                max={100}
                step={1}
                value={criticalThreshold}
                onChange={(e) => setCriticalThreshold(Number(e.target.value))}
                className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Physical Corridor Calibration
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Corridor Width (cm)</span>
                <input
                  type="number"
                  min={40}
                  max={400}
                  step={1}
                  value={baselineDistanceCm}
                  onChange={(e) => setBaselineDistanceCm(Number(e.target.value))}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">Trigger Margin (cm)</span>
                <input
                  type="number"
                  min={10}
                  max={350}
                  step={1}
                  value={detectionMarginCm}
                  onChange={(e) => setDetectionMarginCm(Number(e.target.value))}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">Capacity Ref (pax)</span>
                <input
                  type="number"
                  min={1}
                  max={5000}
                  step={1}
                  value={maxZoneCapacityEst}
                  onChange={(e) => setMaxZoneCapacityEst(Number(e.target.value))}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>
            </div>
          </div>

          {(clientValidationError || saveError) && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{saveError || clientValidationError}</span>
            </div>
          )}

          {saveSuccess && (
            <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
              {saveSuccess}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs font-mono text-slate-500">
              Updated: {new Date(thresholds.updatedAt).toLocaleString()}
            </span>
            <button
              type="submit"
              disabled={saving || Boolean(clientValidationError)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Calibration'}
            </button>
          </div>
        </form>

        {/* Endpoint Verification & Fault-Handling Test Panel */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Endpoint &amp; Fault-Safety Verification Tool
            </h2>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Before connecting your physical ESP32 board, send labeled verification payloads to{' '}
              <code className="font-mono text-slate-900">POST /api/telemetry</code> to confirm
              threshold alerts and verify that failed sensor readings trigger{' '}
              <code className="font-mono text-slate-900">SENSOR_FAULT</code> instead of{' '}
              <code className="font-mono text-slate-900">LOW</code>.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={testBusy}
              onClick={() => triggerVerificationPacket('low')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Test LOW
            </button>
            <button
              type="button"
              disabled={testBusy}
              onClick={() => triggerVerificationPacket('moderate')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Test MODERATE
            </button>
            <button
              type="button"
              disabled={testBusy}
              onClick={() => triggerVerificationPacket('high')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-orange-800 bg-orange-50 border border-orange-200 rounded-md hover:bg-orange-100 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Test HIGH
            </button>
            <button
              type="button"
              disabled={testBusy}
              onClick={() => triggerVerificationPacket('critical')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-md hover:bg-rose-100 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Test CRITICAL
            </button>
            <button
              type="button"
              disabled={testBusy}
              onClick={() => triggerVerificationPacket('fault')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-900 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 cursor-pointer whitespace-nowrap col-span-2 sm:col-span-2"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
              Test SENSOR_FAULT Safety
            </button>
          </div>

          {testResult && (
            <div className="text-xs bg-slate-50 border border-slate-200 rounded-md px-3 py-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-700">{testResult}</span>
              <button
                type="button"
                onClick={onNavigateMonitor}
                className="text-blue-600 font-medium hover:underline shrink-0 cursor-pointer"
              >
                View in Monitor
              </button>
            </div>
          )}

          <div className="border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-700">
                Direct CLI / Bench Hardware Test Command
              </span>
              <button
                type="button"
                onClick={handleCopyCurl}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                {copiedCurl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCurl ? 'Copied' : 'Copy cURL'}
              </button>
            </div>
            <pre className="text-[11px] font-mono bg-slate-900 text-slate-100 p-3 rounded-md overflow-x-auto leading-relaxed">
              {curlCommand}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
