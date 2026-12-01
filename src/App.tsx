/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { LiveMonitorView } from './components/LiveMonitorView';
import { ThresholdsTestView } from './components/ThresholdsTestView';
import { HardwareWiringView } from './components/HardwareWiringView';
import { FirmwareDocsView } from './components/FirmwareDocsView';
import type {
  DeviceSummary,
  TelemetryRecord,
  TelemetryStateResponse,
  ThresholdConfig,
} from './types';

type ActiveTab = 'monitor' | 'thresholds' | 'hardware' | 'firmware';

const DEFAULT_THRESHOLDS: ThresholdConfig = {
  moderateThreshold: 35,
  highThreshold: 65,
  criticalThreshold: 85,
  baselineDistanceCm: 200,
  detectionMarginCm: 35,
  maxZoneCapacityEst: 25,
  updatedAt: new Date().toISOString(),
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('monitor');
  const [latest, setLatest] = useState<TelemetryRecord | null>(null);
  const [history, setHistory] = useState<TelemetryRecord[]>([]);
  const [devices, setDevices] = useState<DeviceSummary[]>([]);
  const [thresholds, setThresholds] = useState<ThresholdConfig>(DEFAULT_THRESHOLDS);
  const [ingestUrlHint, setIngestUrlHint] = useState<string>(
    `${window.location.origin}/api/telemetry`,
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/telemetry');
      if (!res.ok) return;
      const data = (await res.json()) as TelemetryStateResponse;
      setLatest(data.latest);
      setHistory(data.history);
      setDevices(data.devices);
      setThresholds(data.thresholds);
      if (data.ingestUrlHint) {
        setIngestUrlHint(data.ingestUrlHint);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchState();

    const clockTimer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    const es = new EventSource('/api/stream');
    es.addEventListener('connected', () => {
      setSseConnected(true);
    });
    es.addEventListener('telemetry', (event) => {
      const parsed = JSON.parse((event as MessageEvent).data) as {
        latest: TelemetryRecord;
        devices: DeviceSummary[];
      };
      setLatest(parsed.latest);
      setDevices(parsed.devices);
      setHistory((prev) => [parsed.latest, ...prev].slice(0, 150));
    });
    es.addEventListener('thresholds', (event) => {
      const parsed = JSON.parse((event as MessageEvent).data) as ThresholdConfig;
      setThresholds(parsed);
    });
    es.addEventListener('reset', () => {
      setLatest(null);
      setHistory([]);
      setDevices([]);
    });
    es.onerror = () => {
      setSseConnected(false);
    };

    return () => {
      clearInterval(clockTimer);
      es.close();
    };
  }, [fetchState]);

  const handleSaveThresholds = async (next: Omit<ThresholdConfig, 'updatedAt'>) => {
    const res = await fetch('/api/thresholds', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || 'Failed to update thresholds.');
    }
    const updated = (await res.json()) as ThresholdConfig;
    setThresholds(updated);
  };

  const handleSendTestPacket = async (payload: Record<string, unknown>) => {
    const res = await fetch('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || 'Endpoint rejected telemetry payload.');
    }
  };

  const handleClearHistory = async () => {
    const res = await fetch('/api/telemetry', { method: 'DELETE' });
    if (res.ok) {
      setLatest(null);
      setHistory([]);
      setDevices([]);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Three-Zone Single-Row Top Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('monitor')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            RailPulse Monitor
          </button>

          <nav
            aria-label="Primary sections"
            className="flex items-center gap-6 overflow-x-auto text-sm font-medium"
          >
            {(
              [
                ['monitor', 'Live Monitor'],
                ['thresholds', 'Thresholds & Test'],
                ['hardware', 'Hardware & Wiring'],
                ['firmware', 'Firmware & Docs'],
              ] as const
            ).map(([key, label]) => {
              const isActive = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-blue-600 text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="hidden sm:flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('thresholds')}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Calibrate Thresholds
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {activeTab === 'monitor' && (
          <LiveMonitorView
            latest={latest}
            history={history}
            devices={devices}
            thresholds={thresholds}
            ingestUrlHint={ingestUrlHint}
            sseConnected={sseConnected}
            nowMs={nowMs}
            loading={loading}
            onRefresh={() => void fetchState()}
            onClearHistory={handleClearHistory}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'thresholds' && (
          <ThresholdsTestView
            thresholds={thresholds}
            ingestUrlHint={ingestUrlHint}
            onSaveThresholds={handleSaveThresholds}
            onSendTestPacket={handleSendTestPacket}
            onNavigateMonitor={() => setActiveTab('monitor')}
          />
        )}

        {activeTab === 'hardware' && <HardwareWiringView />}

        {activeTab === 'firmware' && <FirmwareDocsView />}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>ESP32 Railway Station Crowd Measurement System</span>
          <span className="font-mono">
            Hardware: ESP32-WROOM-32 · 2× HC-SR04 (1k/2k divider) · HC-SR501 PIR
          </span>
        </div>
      </footer>
    </div>
  );
}
