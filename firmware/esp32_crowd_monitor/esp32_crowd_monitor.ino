/**
 * esp32_crowd_monitor.ino
 * Main Arduino IDE firmware entry point for the ESP32 Railway Station Crowd Measurement System.
 *
 * Workflow:
 *   1. Initialize Serial Monitor, sensor GPIOs, threshold logic, and Wi-Fi station mode.
 *   2. Sample dual HC-SR04 ultrasonic sensors + HC-SR501 PIR every 500 ms.
 *   3. Evaluate crowd density index, directional flow, and fault-safe thresholds.
 *   4. Drive local Green/Amber/Red LEDs and active piezo buzzer immediately.
 *   5. Transmit structured JSON telemetry over Wi-Fi every 5000 ms and sync thresholds every 30 s.
 */

#include <Arduino.h>
#include "config.h"
#include "sensors.h"
#include "crowd_logic.h"
#include "wifi_comms.h"

static unsigned long g_lastSampleMs = 0;
static unsigned long g_lastTelemetryMs = 0;
static unsigned long g_lastSyncMs = 0;

static RawSensorReading g_latestRaw;
static CrowdAssessment g_latestAssessment;
static bool g_hasSample = false;

void setup() {
  Serial.begin(115200);
  delay(500);

  Serial.println();
  Serial.println("============================================================");
  Serial.printf(" RailPulse ESP32 Crowd Monitor v%s\n", FIRMWARE_VERSION);
  Serial.printf(" Device ID : %s\n", DEVICE_ID);
  Serial.printf(" Zone      : %s\n", STATION_ZONE);
  Serial.println("============================================================");

  sensorsInit();
  Serial.println("[INIT] Ultrasonic Gate A/B & PIR Motion GPIOs configured.");

  crowdLogicInit();
  ThresholdConfig cfg = crowdLogicGetThresholds();
  Serial.printf("[INIT] Thresholds: MOD>=%.1f HIGH>=%.1f CRIT>=%.1f Baseline=%.1f cm\n",
                cfg.moderateThreshold, cfg.highThreshold, cfg.criticalThreshold,
                cfg.baselineDistanceCm);

  wifiCommsInit();

  // Trigger initial read immediately
  g_lastSampleMs = 0;
  g_lastTelemetryMs = millis();
  g_lastSyncMs = 0;
}

void loop() {
  unsigned long now = millis();

  // Maintain non-blocking Wi-Fi link
  wifiCommsMaintain();

  // Optional Serial Monitor command for manual counter reset ('r')
  if (Serial.available() > 0) {
    char cmd = static_cast<char>(Serial.read());
    if (cmd == 'r' || cmd == 'R') {
      crowdLogicResetCounters();
      Serial.println("[CMD] Directional entry/exit counters reset to 0.");
    }
  }

  // 1. Acquire sensor data & run local crowd/threshold evaluation at 2 Hz
  if (!g_hasSample || (now - g_lastSampleMs >= SAMPLE_INTERVAL_MS)) {
    g_lastSampleMs = now;
    g_latestRaw = sensorsRead();
    g_latestAssessment = crowdLogicEvaluate(g_latestRaw);
    g_hasSample = true;

    Serial.printf("[DATA] A=%.1fcm(%s) B=%.1fcm(%s) PIR=%d | Beam=%.0f%% Motion=%.0f%% Net=%ld | Index=%.1f [%s]\n",
                  g_latestRaw.distanceACm,
                  g_latestRaw.gateAValid ? "OK" : "ERR",
                  g_latestRaw.distanceBCm,
                  g_latestRaw.gateBValid ? "OK" : "ERR",
                  g_latestRaw.pirMotionDetected ? 1 : 0,
                  g_latestAssessment.beamOccupiedPct,
                  g_latestAssessment.motionDutyPct,
                  static_cast<long>(g_latestAssessment.netEstimatedOccupancy),
                  g_latestAssessment.crowdIndex,
                  crowdLevelToString(g_latestAssessment.level));
  }

  // 2. Transmit JSON telemetry when interval elapses
  if (g_hasSample && (now - g_lastTelemetryMs >= TELEMETRY_INTERVAL_MS)) {
    g_lastTelemetryMs = now;
    wifiCommsSendTelemetry(g_latestRaw, g_latestAssessment);
  }

  // 3. Periodically pull updated threshold settings from dashboard backend
  if (now - g_lastSyncMs >= THRESHOLD_SYNC_INTERVAL_MS) {
    g_lastSyncMs = now;
    wifiCommsSyncThresholds();
  }
}
