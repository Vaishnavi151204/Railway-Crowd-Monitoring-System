/**
 * wifi_comms.h
 * Non-blocking Wi-Fi connection manager, JSON telemetry transmitter,
 * and remote threshold configuration synchronizer.
 */

#ifndef WIFI_COMMS_H
#define WIFI_COMMS_H

#include <Arduino.h>
#include "sensors.h"
#include "crowd_logic.h"

/**
 * Starts Wi-Fi in Station (STA) mode and initiates non-blocking connection.
 */
void wifiCommsInit();

/**
 * Maintains Wi-Fi connectivity and automatically attempts reconnection
 * after disconnections without blocking sensor acquisition.
 */
void wifiCommsMaintain();

/**
 * Returns true if ESP32 currently holds an active Wi-Fi link with an IP address.
 */
bool wifiCommsIsConnected();

/**
 * Returns Wi-Fi signal strength (RSSI in dBm) or 0 if disconnected.
 */
int32_t wifiCommsGetRssi();

/**
 * Serializes sensor & crowd assessment data into structured JSON and transmits
 * via HTTP POST to SERVER_BASE_URL + TELEMETRY_PATH.
 * Returns true on HTTP 2xx acknowledgement.
 */
bool wifiCommsSendTelemetry(const RawSensorReading& raw, const CrowdAssessment& assessment);

/**
 * Fetches latest threshold configuration from SERVER_BASE_URL + THRESHOLDS_PATH
 * and updates crowdLogicSetThresholds() if valid values are received.
 */
bool wifiCommsSyncThresholds();

#endif // WIFI_COMMS_H
