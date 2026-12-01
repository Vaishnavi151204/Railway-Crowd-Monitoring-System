import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Radio,
  RefreshCw,
  Search,
  Trash2,
  WifiOff,
  XCircle,
} from 'lucide-react';
import type {
  CrowdLevel,
  DeviceSummary,
  TelemetryRecord,
  ThresholdConfig,
} from '../types';

interface LiveMonitorViewProps {
  latest: TelemetryRecord | null;
  history: TelemetryRecord[];
  devices: DeviceSummary[];
  thresholds: ThresholdConfig;
  ingestUrlHint: string;
  sseConnected: boolean;
  nowMs: number;
  loading: boolean;
  onRefresh: () => void;
  onClearHistory: () => Promise<void>;
  onNavigateTab: (tab: 'monitor' | 'thresholds' | 'hardware' | 'firmware') => void;
}

const OFFLINE_TIMEOUT_MS = 15000;

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function formatAgeSeconds(iso: string, nowMs: number): string {
  const diff = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  if (diff < 60) return `${diff}s ago`;
  const mins = Math.floor(diff / 60);
  return `${mins}m ${diff % 60}s ago`;
}

function getLevelMeta(level: CrowdLevel): {
  label: string;
  textColor: string;
  surfaceTint: string;
  glyph: string;
} {
  switch (level) {
    case 'LOW':
      return {
        label: 'LOW · Normal Flow',
        textColor: 'text-emerald-700',
        surfaceTint: 'bg-emerald-50 border-emerald-200',
        glyph: '●',
      };
    case 'MODERATE':
      return {
        label: 'MODERATE · Rising Activity',
        textColor: 'text-amber-700',
        surfaceTint: 'bg-amber-50 border-amber-200',
        glyph: '▲',
      };
    case 'HIGH':
      return {
        label: 'HIGH · Warning Threshold Exceeded',
        textColor: 'text-orange-700',
        surfaceTint: 'bg-orange-50 border-orange-200',
        glyph: '▲',
      };
    case 'CRITICAL':
      return {
        label: 'CRITICAL · Overcrowding Alert',
        textColor: 'text-rose-700',
        surfaceTint: 'bg-rose-50 border-rose-200',
        glyph: '✖',
      };
    case 'SENSOR_FAULT':
      return {
        label: 'SENSOR FAULT · Invalid Reading',
        textColor: 'text-rose-700',
        surfaceTint: 'bg-rose-50 border-rose-200',
        glyph: '✖',
      };
    case 'CONFIG_ERROR':
      return {
        label: 'CONFIG ERROR · Invalid Thresholds',
        textColor: 'text-rose-700',
        surfaceTint: 'bg-rose-50 border-rose-200',
        glyph: '✖',
      };
  }
}

export const LiveMonitorView: React.FC<LiveMonitorViewProps> = ({
  latest,
  history,
  devices,
  thresholds,
  ingestUrlHint,
  sseConnected,
  nowMs,
  loading,
  onRefresh,
  onClearHistory,
  onNavigateTab,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | 'alerts' | 'hardware' | 'test'>('all');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [clearing, setClearing] = useState(false);

  const isDeviceOnline = useMemo(() => {
    if (!latest) return false;
    const elapsed = nowMs - new Date(latest.receivedAt).getTime();
    return elapsed <= OFFLINE_TIMEOUT_MS;
  }, [latest, nowMs]);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return history.filter((item) => {
      if (levelFilter === 'alerts' && !item.alertActive) return false;
      if (levelFilter === 'hardware' && item.source !== 'esp32_hardware') return false;
      if (levelFilter === 'test' && item.source !== 'endpoint_verification_test') return false;
      if (!q) return true;
      return (
        item.deviceId.toLowerCase().includes(q) ||
        item.stationZone.toLowerCase().includes(q) ||
        item.crowdLevel.toLowerCase().includes(q) ||
        item.diagnosticMessage.toLowerCase().includes(q)
      );
    });
  }, [history, levelFilter, searchQuery]);

  // Chronological slice for SVG chart (oldest -> newest, max 40 points)
  const chartPoints = useMemo(() => {
    return history.slice(0, 40).reverse();
  }, [history]);

  const handleExportCsv = () => {
    if (history.length === 0) return;
    const headers = [
      'receivedAt',
      'deviceId',
      'stationZone',
      'source',
      'sensorStatus',
      'distanceACm',
      'distanceBCm',
      'pirMotionDetected',
      'beamOccupiedPct',
      'motionDutyPct',
      'entriesCount',
      'exitsCount',
      'netEstimatedOccupancy',
      'crowdIndex',
      'crowdLevel',
      'alertActive',
      'wifiRssi',
      'diagnosticMessage',
    ];
    const rows = history.map((r) =>
      [
        r.receivedAt,
        r.deviceId,
        `"${r.stationZone.replace(/"/g, '""')}"`,
        r.source,
        r.sensorStatus,
        r.distanceACm,
        r.distanceBCm,
        r.pirMotionDetected,
        r.beamOccupiedPct,
        r.motionDutyPct,
        r.entriesCount,
        r.exitsCount,
        r.netEstimatedOccupancy,
        r.crowdIndex,
        r.crowdLevel,
        r.alertActive,
        r.wifiRssi,
        `"${r.diagnosticMessage.replace(/"/g, '""')}"`,
      ].join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `railpulse_telemetry_${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleClear = async () => {
    setClearing(true);
    try {
      await onClearHistory();
    } finally {
      setClearing(false);
    }
  };

  if (loading && !latest) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-28 bg-white border border-slate-200 rounded-lg animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 bg-white border border-slate-200 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (!latest) {
    return (
      <div className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-lg p-8">
          <div className="max-w-3xl">
            <div className="flex items-center gap-2 text-xs font-mono text-slate-500 mb-3">
              <span>TELEMETRY STREAM: {sseConnected ? 'READY' : 'CONNECTING'}</span>
              <span aria-hidden="true">·</span>
              <span>DEVICE STATUS: AWAITING HARDWARE</span>
            </div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight mb-3 text-balance">
              No ESP32 Telemetry Received Yet
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              This monitor displays only real incoming JSON payloads from your ESP32 hardware or
              explicit endpoint verification requests. No simulated crowd readings are injected.
            </p>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 mb-6">
              <div className="text-xs font-medium text-slate-700 mb-1.5">
                Configure `SERVER_BASE_URL` in `firmware/esp32_crowd_monitor/config.h` to post JSON
                packets to:
              </div>
              <div className="font-mono text-xs text-slate-900 bg-white border border-slate-200 rounded px-3 py-2 break-all">
                POST {ingestUrlHint}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigateTab('thresholds')}
                className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                Verify Endpoint &amp; Thresholds
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('hardware')}
                className="px-4 py-2 text-sm font-medium bg-white text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                Inspect Wiring Schematic
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('firmware')}
                className="px-4 py-2 text-sm font-medium bg-white text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                View ESP32 Firmware
              </button>
            </div>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-3">
            Active Threshold Calibration
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-sm">
            <div>
              <div className="text-xs text-slate-500">Moderate</div>
              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                &ge; {thresholds.moderateThreshold}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">High Warning</div>
              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                &ge; {thresholds.highThreshold}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Critical Alert</div>
              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                &ge; {thresholds.criticalThreshold}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Gate Width Baseline</div>
              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                {thresholds.baselineDistanceCm} cm
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Trigger Margin</div>
              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                {thresholds.detectionMarginCm} cm
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Reference Capacity</div>
              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                {thresholds.maxZoneCapacityEst} pax
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  const levelMeta = getLevelMeta(latest.crowdLevel);
  const triggerThresholdCm = thresholds.baselineDistanceCm - thresholds.detectionMarginCm;
  const gateAObstructed = latest.gateAValid && latest.distanceACm < triggerThresholdCm;
  const gateBObstructed = latest.gateBValid && latest.distanceBCm < triggerThresholdCm;

  // Chart geometry
  const chartW = 760;
  const chartH = 220;
  const padL = 40;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const yForValue = (val: number) => padT + plotH - (Math.min(100, Math.max(0, val)) / 100) * plotH;
  const xForIndex = (idx: number, total: number) =>
    total <= 1 ? padL + plotW / 2 : padL + (idx / (total - 1)) * plotW;

  const linePath = chartPoints
    .map((pt, i) => {
      const x = xForIndex(i, chartPoints.length);
      const y = yForValue(pt.crowdIndex);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const hoveredPoint =
    hoverIdx !== null && chartPoints[hoverIdx] ? chartPoints[hoverIdx] : null;

  return (
    <div className="space-y-6">
      {/* Alert / Connectivity Banner */}
      {(latest.alertActive || !isDeviceOnline) && (
        <div
          role="alert"
          className={`border rounded-lg px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            latest.crowdLevel === 'CRITICAL' || latest.crowdLevel === 'SENSOR_FAULT'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3">
            {latest.crowdLevel === 'CRITICAL' || latest.crowdLevel === 'SENSOR_FAULT' ? (
              <XCircle className="w-5 h-5 shrink-0 text-rose-600 mt-0.5 sm:mt-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5 sm:mt-0" />
            )}
            <div className="text-sm">
              <span className="font-semibold">
                {!isDeviceOnline
                  ? 'Device Heartbeat Timed Out'
                  : latest.crowdLevel === 'SENSOR_FAULT'
                  ? 'Sensor Communication / Reading Fault'
                  : `${latest.crowdLevel} Crowd Alert Active`}
              </span>
              <span className="mx-2 text-slate-400" aria-hidden="true">
                ·
              </span>
              <span>
                {!isDeviceOnline
                  ? `No packet received from ${latest.deviceId} for >15 seconds (last seen ${formatAgeSeconds(latest.receivedAt, nowMs)}).`
                  : latest.diagnosticMessage}
              </span>
            </div>
          </div>
          <span className="font-mono text-xs tabular-nums shrink-0">
            {formatTimestamp(latest.receivedAt)}
          </span>
        </div>
      )}

      {/* Device Header Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono mb-1">
            <span>{latest.deviceId}</span>
            <span aria-hidden="true">·</span>
            <span>{latest.stationZone}</span>
            <span aria-hidden="true">·</span>
            <span>
              Source:{' '}
              {latest.source === 'esp32_hardware'
                ? 'ESP32 Hardware'
                : 'Endpoint Verification Test'}
            </span>
          </div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Station Zone Telemetry Overview
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-mono text-slate-600">
            <Radio
              className={`w-3.5 h-3.5 ${sseConnected ? 'text-emerald-600' : 'text-slate-400'}`}
            />
            <span>{sseConnected ? 'Live Stream Active' : 'Stream Reconnecting'}</span>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Primary 4-Column KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`border rounded-lg p-5 ${levelMeta.surfaceTint}`}>
          <div className="text-xs font-medium text-slate-600 mb-2">Crowd Density Classification</div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-mono font-semibold tabular-nums text-slate-900">
              {latest.sensorStatus === 'FAULT' ? 'FAULT' : latest.crowdIndex.toFixed(1)}
            </span>
            {latest.sensorStatus !== 'FAULT' && (
              <span className="text-xs font-mono text-slate-500">/ 100 idx</span>
            )}
          </div>
          <div className={`mt-2 text-xs font-semibold ${levelMeta.textColor}`}>
            <span aria-hidden="true" className="mr-1.5">
              {levelMeta.glyph}
            </span>
            {levelMeta.label}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-600 mb-2">
            Estimated Gate Net Occupancy
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-mono font-semibold tabular-nums text-slate-900">
              {latest.netEstimatedOccupancy}
            </span>
            <span className="text-xs font-mono text-slate-500">
              / {thresholds.maxZoneCapacityEst} ref
            </span>
          </div>
          <div className="mt-2 text-xs font-mono tabular-nums text-slate-600">
            Entries: {latest.entriesCount} · Exits: {latest.exitsCount}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-600 mb-2">
            30s Sensor Activity Duty
          </div>
          <div className="flex items-baseline gap-4">
            <div>
              <span className="text-3xl font-mono font-semibold tabular-nums text-slate-900">
                {latest.beamOccupiedPct.toFixed(0)}%
              </span>
              <span className="text-xs font-mono text-slate-500 ml-1">beam</span>
            </div>
            <div>
              <span className="text-xl font-mono font-semibold tabular-nums text-slate-700">
                {latest.motionDutyPct.toFixed(0)}%
              </span>
              <span className="text-xs font-mono text-slate-500 ml-1">PIR</span>
            </div>
          </div>
          <div className="mt-2 text-xs text-slate-600">
            PIR Zone: {latest.pirMotionDetected ? 'Motion Active' : 'Idle'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-600 mb-2">
            Node Connectivity &amp; Clock
          </div>
          <div className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            {isDeviceOnline ? (
              <>
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>Online</span>
              </>
            ) : (
              <>
                <WifiOff className="w-5 h-5 text-amber-600 shrink-0" />
                <span>Stale (&gt;15s)</span>
              </>
            )}
          </div>
          <div className="mt-2 text-xs font-mono tabular-nums text-slate-600">
            RSSI {latest.wifiRssi} dBm · {formatTimestamp(latest.receivedAt)} (
            {formatAgeSeconds(latest.receivedAt, nowMs)})
          </div>
        </div>
      </section>

      {/* Main Chart + Sensor Hardware Channels */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Crowd Density Index Trend
              </h2>
              <p className="text-xs text-slate-500">
                Last {chartPoints.length} recorded packets against calibrated warning thresholds
              </p>
            </div>
            {hoveredPoint ? (
              <div className="text-xs font-mono tabular-nums text-slate-700 bg-slate-50 border border-slate-200 rounded px-2.5 py-1">
                {formatTimestamp(hoveredPoint.receivedAt)} · Index {hoveredPoint.crowdIndex.toFixed(1)} ·{' '}
                {hoveredPoint.crowdLevel}
              </div>
            ) : (
              <div className="text-xs font-mono tabular-nums text-slate-500">
                Mod &ge;{thresholds.moderateThreshold} · High &ge;{thresholds.highThreshold} · Crit &ge;
                {thresholds.criticalThreshold}
              </div>
            )}
          </div>

          <div className="w-full overflow-x-auto flex-1 flex items-center">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-56 select-none"
              role="img"
              aria-label="Crowd Density Index time series chart"
            >
              {/* Grid lines */}
              {[0, 25, 50, 75, 100].map((tick) => {
                const y = yForValue(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={chartW - padR}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 font-mono text-[10px]"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {/* Threshold reference lines */}
              <line
                x1={padL}
                y1={yForValue(thresholds.moderateThreshold)}
                x2={chartW - padR}
                y2={yForValue(thresholds.moderateThreshold)}
                stroke="#d97706"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <line
                x1={padL}
                y1={yForValue(thresholds.highThreshold)}
                x2={chartW - padR}
                y2={yForValue(thresholds.highThreshold)}
                stroke="#ea580c"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <line
                x1={padL}
                y1={yForValue(thresholds.criticalThreshold)}
                x2={chartW - padR}
                y2={yForValue(thresholds.criticalThreshold)}
                stroke="#dc2626"
                strokeDasharray="4 4"
                strokeWidth="1.2"
              />

              {/* Primary line */}
              {chartPoints.length > 1 && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              )}

              {/* Data points */}
              {chartPoints.map((pt, i) => {
                const cx = xForIndex(i, chartPoints.length);
                const cy = yForValue(pt.crowdIndex);
                const fill =
                  pt.crowdLevel === 'CRITICAL' || pt.crowdLevel === 'SENSOR_FAULT'
                    ? '#dc2626'
                    : pt.crowdLevel === 'HIGH'
                    ? '#ea580c'
                    : pt.crowdLevel === 'MODERATE'
                    ? '#d97706'
                    : '#16a34a';
                return (
                  <g key={pt.id}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={hoverIdx === i ? 5 : 3.5}
                      fill={fill}
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />
                    <rect
                      x={cx - 8}
                      y={padT}
                      width="16"
                      height={plotH}
                      fill="transparent"
                      className="cursor-crosshair"
                      onMouseEnter={() => setHoverIdx(i)}
                      onMouseLeave={() => setHoverIdx(null)}
                    />
                  </g>
                );
              })}

              {/* X-axis timestamps */}
              {chartPoints.length > 0 && (
                <>
                  <text
                    x={padL}
                    y={chartH - 6}
                    textAnchor="start"
                    className="fill-slate-400 font-mono text-[10px]"
                  >
                    {formatTimestamp(chartPoints[0].receivedAt)}
                  </text>
                  <text
                    x={chartW - padR}
                    y={chartH - 6}
                    textAnchor="end"
                    className="fill-slate-400 font-mono text-[10px]"
                  >
                    {formatTimestamp(chartPoints[chartPoints.length - 1].receivedAt)}
                  </text>
                </>
              )}
            </svg>
          </div>
        </div>

        {/* Sensor Channel Diagnostics */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 mb-1">
              Physical Sensor Channels
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Baseline corridor width: {thresholds.baselineDistanceCm} cm (trigger &lt;{' '}
              {triggerThresholdCm} cm)
            </p>

            <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
              <div className="py-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-medium text-slate-900">
                    Ultrasonic Gate A (GPIO 5 / 18)
                  </div>
                  <div className="text-xs text-slate-500">
                    {!latest.gateAValid
                      ? 'Timeout / Out-of-Range Fault'
                      : gateAObstructed
                      ? 'Beam Obstructed (Passenger Detected)'
                      : 'Corridor Clear'}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-sm font-semibold text-slate-900">
                    {latest.gateAValid ? `${latest.distanceACm.toFixed(1)} cm` : 'ERR'}
                  </div>
                  <div
                    className={`text-xs ${
                      !latest.gateAValid
                        ? 'text-rose-600'
                        : gateAObstructed
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {latest.gateAValid ? (gateAObstructed ? 'ACTIVE' : 'CLEAR') : 'FAULT'}
                  </div>
                </div>
              </div>

              <div className="py-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-medium text-slate-900">
                    Ultrasonic Gate B (GPIO 19 / 21)
                  </div>
                  <div className="text-xs text-slate-500">
                    {!latest.gateBValid
                      ? 'Timeout / Out-of-Range Fault'
                      : gateBObstructed
                      ? 'Beam Obstructed (Passenger Detected)'
                      : 'Corridor Clear'}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-sm font-semibold text-slate-900">
                    {latest.gateBValid ? `${latest.distanceBCm.toFixed(1)} cm` : 'ERR'}
                  </div>
                  <div
                    className={`text-xs ${
                      !latest.gateBValid
                        ? 'text-rose-600'
                        : gateBObstructed
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {latest.gateBValid ? (gateBObstructed ? 'ACTIVE' : 'CLEAR') : 'FAULT'}
                  </div>
                </div>
              </div>

              <div className="py-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-medium text-slate-900">
                    HC-SR501 PIR Zone (GPIO 27)
                  </div>
                  <div className="text-xs text-slate-500">
                    Waiting area infrared occupancy activity
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-sm font-semibold text-slate-900">
                    {latest.pirMotionDetected ? 'HIGH' : 'LOW'}
                  </div>
                  <div className="text-xs text-slate-500">
                    {latest.motionDutyPct.toFixed(0)}% duty
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 flex items-center justify-between text-xs text-slate-500 font-mono">
            <span>FW v{latest.firmwareVersion}</span>
            <span>Uptime {Math.floor(latest.uptimeMs / 1000)}s</span>
          </div>
        </div>
      </section>

      {/* Historical Readings Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Telemetry Log ({filteredHistory.length} records)
            </h2>
            <p className="text-xs text-slate-500">
              Active devices seen: {devices.map((d) => d.deviceId).join(', ')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter device, level, message..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
              {(
                [
                  ['all', 'All'],
                  ['alerts', 'Alerts'],
                  ['hardware', 'ESP32 Only'],
                  ['test', 'Test Packets'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setLevelFilter(key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    levelFilter === key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleClear}
              disabled={clearing || history.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-white border border-rose-200 rounded-md hover:bg-rose-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Log
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                <th className="py-2.5 px-4 whitespace-nowrap">Timestamp</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Device / Source</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Level</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Index</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Gate A / B (cm)</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Net (In/Out)</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Diagnostic</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredHistory.slice(0, 50).map((row) => {
                const rowMeta = getLevelMeta(row.crowdLevel);
                return (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatTimestamp(row.receivedAt)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className="font-mono text-slate-900">{row.deviceId}</span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-500">
                        {row.source === 'esp32_hardware' ? 'Hardware' : 'Test'}
                      </span>
                    </td>
                    <td className={`py-2.5 px-4 font-medium whitespace-nowrap ${rowMeta.textColor}`}>
                      {rowMeta.glyph} {row.crowdLevel}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {row.sensorStatus === 'FAULT' ? '—' : `${row.crowdIndex.toFixed(1)}%`}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {row.gateAValid ? row.distanceACm.toFixed(1) : 'ERR'} /{' '}
                      {row.gateBValid ? row.distanceBCm.toFixed(1) : 'ERR'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {row.netEstimatedOccupancy} ({row.entriesCount}/{row.exitsCount})
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 max-w-xs truncate">
                      {row.diagnosticMessage}
                    </td>
                  </tr>
                );
              })}
              {filteredHistory.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No telemetry records match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
