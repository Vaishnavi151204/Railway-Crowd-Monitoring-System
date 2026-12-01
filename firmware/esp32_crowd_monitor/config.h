/**
 * config.h
 * Hardware pin definitions, Wi-Fi / server settings, and default calibration parameters
 * for the ESP32 Railway Station Crowd Measurement System.
 *
 * Verified Hardware Setup:
 *   - MCU: ESP32-WROOM-32 DevKit V1 (3.3V logic)
 *   - Gate Sensors: 2x HC-SR04 Ultrasonic Ranging Modules (5V VCC, 1k/2k divider on ECHO)
 *   - Zone Sensor: 1x HC-SR501 PIR Motion Sensor (5V VCC, 3.3V native digital OUT)
 *   - Local Alerts: 3x LEDs (220 Ohm resistors) + 1x Active Piezo Buzzer
 */

#ifndef CONFIG_H
#define CONFIG_H

// ---------------------------------------------------------------------------
// 1. Device Identity & Zone Metadata
// ---------------------------------------------------------------------------
#define DEVICE_ID           "ESP32-PF1-NORTH"
#define STATION_ZONE        "Platform 1 Footbridge North"
#define FIRMWARE_VERSION    "1.0.0"

// ---------------------------------------------------------------------------
// 2. Wi-Fi & Monitoring Server Configuration
//    Replace WIFI_SSID, WIFI_PASSWORD, and SERVER_BASE_URL before flashing.
// ---------------------------------------------------------------------------
#define WIFI_SSID           "YOUR_RAILWAY_WIFI_SSID"
#define WIFI_PASSWORD       "YOUR_WIFI_PASSWORD"

// Example: "https://your-app-url.run.app" or local LAN server "http://192.168.1.50:3000"
#define SERVER_BASE_URL     "http://192.168.1.50:3000"
#define TELEMETRY_PATH      "/api/telemetry"
#define THRESHOLDS_PATH     "/api/thresholds"

// Optional shared ingestion key if TELEMETRY_INGEST_KEY is configured on the server.
// Leave empty "" if the server does not require an ingestion key.
#define INGEST_API_KEY      ""

// ---------------------------------------------------------------------------
// 3. Verified GPIO Pin Assignments (ESP32-WROOM-32 DevKit V1)
//    All chosen pins avoid flash SPI pins (6-11) and input-only pins (34-39) for outputs.
// ---------------------------------------------------------------------------
// Ultrasonic Sensor A (Entry Side of Choke Point)
#define PIN_TRIG_A          5
#define PIN_ECHO_A          18   // Requires 1k Ohm + 2k Ohm voltage divider (5V -> 3.33V)

// Ultrasonic Sensor B (Exit Side of Choke Point, mounted 35-50 cm downstream of A)
#define PIN_TRIG_B          19
#define PIN_ECHO_B          21   // Requires 1k Ohm + 2k Ohm voltage divider (5V -> 3.33V)

// PIR Motion Sensor (Platform / Concourse Waiting Zone)
#define PIN_PIR_MOTION      27   // HC-SR501 digital OUT (3.3V safe)

// Local Status LEDs (connect via 220 Ohm current-limiting resistors to GND)
#define PIN_LED_LOW         25   // Green LED: LOW crowd / normal
#define PIN_LED_WARN        26   // Amber LED: MODERATE or HIGH warning
#define PIN_LED_CRIT        32   // Red LED: CRITICAL overcrowding or SENSOR_FAULT

// Local Audible Alert
#define PIN_BUZZER          33   // Active 3.3V piezo buzzer (or NPN 2N2222 base via 1k Ohm for 5V buzzer)

// ---------------------------------------------------------------------------
// 4. Sensor Timing & Validation Constants
// ---------------------------------------------------------------------------
#define SAMPLE_INTERVAL_MS          500UL    // Sensor sampling cadence (2 Hz)
#define TELEMETRY_INTERVAL_MS       5000UL   // JSON HTTP POST cadence (every 5 seconds)
#define THRESHOLD_SYNC_INTERVAL_MS  30000UL  // Poll server thresholds every 30 seconds
#define WIFI_RETRY_INTERVAL_MS      10000UL  // Reconnect attempt interval when Wi-Fi drops

#define ULTRASONIC_TIMEOUT_US       30000UL  // 30 ms pulseIn timeout (~510 cm max acoustic wait)
#define ULTRASONIC_MIN_CM           2.0f     // HC-SR04 datasheet minimum reliable distance
#define ULTRASONIC_MAX_CM           400.0f   // HC-SR04 datasheet maximum reliable distance
#define INTER_SENSOR_DELAY_MS       35       // Delay between Sensor A and B pings to avoid echo crosstalk
#define MAX_CONSECUTIVE_FAILURES    5        // Consecutive invalid readings before declaring SENSOR_FAULT

// ---------------------------------------------------------------------------
// 5. Default Calibration & Threshold Parameters
//    Calibrate baselineDistanceCm to match the physical corridor/gate width.
// ---------------------------------------------------------------------------
#define DEFAULT_BASELINE_DISTANCE_CM    200.0f  // Unobstructed corridor width in cm
#define DEFAULT_DETECTION_MARGIN_CM     35.0f   // Distance drop required to count a beam interruption
#define DEFAULT_MAX_ZONE_CAPACITY_EST   25      // Site-specific capacity reference for index scaling (0-100)
#define PASSAGE_WINDOW_MS               2500UL  // Max time between Gate A and Gate B triggers for directional count

#define DEFAULT_THRESHOLD_MODERATE      35.0f   // Crowd Density Index >= 35 -> MODERATE
#define DEFAULT_THRESHOLD_HIGH          65.0f   // Crowd Density Index >= 65 -> HIGH (Warning)
#define DEFAULT_THRESHOLD_CRITICAL      85.0f   // Crowd Density Index >= 85 -> CRITICAL

#endif // CONFIG_H
