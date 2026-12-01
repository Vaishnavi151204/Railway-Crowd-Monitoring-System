/**
 * wifi_comms.cpp
 * Implements non-blocking Wi-Fi reconnection, structured JSON payload building,
 * HTTP POST transmission, and lightweight threshold synchronization using built-in
 * ESP32 WiFi.h and HTTPClient.h (no external JSON library required).
 */

#include "wifi_comms.h"
#include "config.h"
#include <WiFi.h>
#include <HTTPClient.h>
#include <string.h>
#include <stdlib.h>

static unsigned long s_lastReconnectAttemptMs = 0;
static bool s_wasConnected = false;

/**
 * Helper to extract a numeric field from a flat JSON response string.
 * Returns true if key was found and parsed.
 */
static bool extractJsonFloat(const String& json, const char* key, float& outVal) {
  String pattern = String("\"") + key + "\"";
  int keyIdx = json.indexOf(pattern);
  if (keyIdx < 0) return false;

  int colonIdx = json.indexOf(':', keyIdx + pattern.length());
  if (colonIdx < 0) return false;

  int start = colonIdx + 1;
  while (start < (int)json.length() && (json[start] == ' ' || json[start] == '\t')) {
    start++;
  }

  int end = start;
  while (end < (int)json.length() && (isdigit(json[end]) || json[end] == '.' || json[end] == '-')) {
    end++;
  }
  if (end == start) return false;

  outVal = json.substring(start, end).toFloat();
  return true;
}

void wifiCommsInit() {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  s_lastReconnectAttemptMs = millis();
  Serial.printf("[WIFI] Connecting to SSID: %s\n", WIFI_SSID);
}

void wifiCommsMaintain() {
  wl_status_t status = WiFi.status();
  bool connected = (status == WL_CONNECTED);

  if (connected && !s_wasConnected) {
    s_wasConnected = true;
    Serial.printf("[WIFI] Connected. IP=%s RSSI=%d dBm\n",
                  WiFi.localIP().toString().c_str(), WiFi.RSSI());
  } else if (!connected && s_wasConnected) {
    s_wasConnected = false;
    Serial.println("[WIFI] Connection lost. Entering non-blocking reconnect mode.");
  }

  if (!connected) {
    unsigned long now = millis();
    if (now - s_lastReconnectAttemptMs >= WIFI_RETRY_INTERVAL_MS) {
      s_lastReconnectAttemptMs = now;
      Serial.println("[WIFI] Attempting reconnection...");
      WiFi.disconnect(false);
      WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    }
  }
}

bool wifiCommsIsConnected() {
  return (WiFi.status() == WL_CONNECTED);
}

int32_t wifiCommsGetRssi() {
  return wifiCommsIsConnected() ? WiFi.RSSI() : 0;
}

bool wifiCommsSendTelemetry(const RawSensorReading& raw, const CrowdAssessment& assessment) {
  if (!wifiCommsIsConnected()) {
    Serial.println("[HTTP] Skipped telemetry POST: Wi-Fi disconnected.");
    return false;
  }

  // Format structured JSON payload cleanly with fixed buffer to avoid heap fragmentation
  char jsonPayload[640];
  int len = snprintf(
    jsonPayload,
    sizeof(jsonPayload),
    "{"
      "\"deviceId\":\"%s\","
      "\"stationZone\":\"%s\","
      "\"firmwareVersion\":\"%s\","
      "\"source\":\"esp32_hardware\","
      "\"uptimeMs\":%lu,"
      "\"wifiRssi\":%ld,"
      "\"sensorStatus\":\"%s\","
      "\"gateAValid\":%s,"
      "\"gateBValid\":%s,"
      "\"distanceACm\":%.2f,"
      "\"distanceBCm\":%.2f,"
      "\"pirMotionDetected\":%s,"
      "\"beamOccupiedPct\":%.1f,"
      "\"motionDutyPct\":%.1f,"
      "\"entriesCount\":%lu,"
      "\"exitsCount\":%lu,"
      "\"netEstimatedOccupancy\":%ld,"
      "\"crowdIndex\":%.1f,"
      "\"crowdLevel\":\"%s\","
      "\"alertActive\":%s,"
      "\"diagnosticMessage\":\"%s\""
    "}",
    DEVICE_ID,
    STATION_ZONE,
    FIRMWARE_VERSION,
    millis(),
    static_cast<long>(WiFi.RSSI()),
    sensorHealthToString(raw.health),
    raw.gateAValid ? "true" : "false",
    raw.gateBValid ? "true" : "false",
    raw.distanceACm,
    raw.distanceBCm,
    raw.pirMotionDetected ? "true" : "false",
    assessment.beamOccupiedPct,
    assessment.motionDutyPct,
    static_cast<unsigned long>(assessment.entriesCount),
    static_cast<unsigned long>(assessment.exitsCount),
    static_cast<long>(assessment.netEstimatedOccupancy),
    assessment.crowdIndex,
    crowdLevelToString(assessment.level),
    assessment.alertActive ? "true" : "false",
    assessment.diagnosticMessage
  );

  if (len <= 0 || len >= (int)sizeof(jsonPayload)) {
    Serial.println("[HTTP] Error: JSON payload buffer overflow.");
    return false;
  }

  HTTPClient http;
  String url = String(SERVER_BASE_URL) + String(TELEMETRY_PATH);
  http.setTimeout(5000);

  if (!http.begin(url)) {
    Serial.println("[HTTP] Failed to initialize HTTPClient.");
    return false;
  }

  http.addHeader("Content-Type", "application/json");
  if (strlen(INGEST_API_KEY) > 0) {
    http.addHeader("X-Device-Key", INGEST_API_KEY);
  }

  int httpCode = http.POST(reinterpret_cast<uint8_t*>(jsonPayload), len);
  if (httpCode >= 200 && httpCode < 300) {
    Serial.printf("[HTTP] POST %s -> %d OK (Index=%.1f, Level=%s)\n",
                  url.c_str(), httpCode, assessment.crowdIndex,
                  crowdLevelToString(assessment.level));
    http.end();
    return true;
  }

  Serial.printf("[HTTP] POST failed -> code=%d (%s)\n",
                httpCode, http.errorToString(httpCode).c_str());
  http.end();
  return false;
}

bool wifiCommsSyncThresholds() {
  if (!wifiCommsIsConnected()) {
    return false;
  }

  HTTPClient http;
  String url = String(SERVER_BASE_URL) + String(THRESHOLDS_PATH);
  http.setTimeout(4000);

  if (!http.begin(url)) {
    return false;
  }

  int httpCode = http.GET();
  if (httpCode != 200) {
    http.end();
    return false;
  }

  String body = http.getString();
  http.end();

  ThresholdConfig updated = crowdLogicGetThresholds();
  float capFloat = static_cast<float>(updated.maxZoneCapacityEst);

  bool ok = true;
  ok &= extractJsonFloat(body, "moderateThreshold", updated.moderateThreshold);
  ok &= extractJsonFloat(body, "highThreshold", updated.highThreshold);
  ok &= extractJsonFloat(body, "criticalThreshold", updated.criticalThreshold);
  ok &= extractJsonFloat(body, "baselineDistanceCm", updated.baselineDistanceCm);
  ok &= extractJsonFloat(body, "detectionMarginCm", updated.detectionMarginCm);
  ok &= extractJsonFloat(body, "maxZoneCapacityEst", capFloat);

  if (!ok || capFloat < 1.0f) {
    Serial.println("[SYNC] Threshold JSON parse incomplete; retaining current config.");
    return false;
  }

  updated.maxZoneCapacityEst = static_cast<uint16_t>(capFloat);
  if (crowdLogicSetThresholds(updated)) {
    Serial.printf("[SYNC] Thresholds updated: MOD>=%.0f HIGH>=%.0f CRIT>=%.0f\n",
                  updated.moderateThreshold, updated.highThreshold, updated.criticalThreshold);
    return true;
  }

  Serial.println("[SYNC] Rejected invalid remote threshold values.");
  return false;
}
