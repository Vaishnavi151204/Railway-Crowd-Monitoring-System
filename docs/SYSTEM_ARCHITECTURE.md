# System Architecture & Telemetry Data Flow

## 1. End-to-End Pipeline Diagram

```text
+-----------------------------------------------------------------------------------+
|                        RAILWAY STATION CHOKE POINT (PHYSICAL)                     |
|                                                                                   |
|   [HC-SR04 Gate A]        [HC-SR04 Gate B]        [HC-SR501 PIR Zone]             |
|    GPIO 5 / 18             GPIO 19 / 21             GPIO 27                       |
+---------+-----------------------+-----------------------+-------------------------+
          | 3-sample median       | 35ms anti-crosstalk   | 3.3V motion pulse
          v                       v                       v
+-----------------------------------------------------------------------------------+
|                      ESP32-WROOM-32 FIRMWARE (Embedded C/C++)                     |
|                                                                                   |
|  1. sensors.cpp      : Bounds check [2..400 cm], timeout & fail-streak detection  |
|  2. crowd_logic.cpp  : Directional A<->B state machine, 30s beam & PIR duty cycle |
|                        Calibrated Crowd Density Index (0..100%) + Thresholds      |
|                        Fault-safe guard (never maps SENSOR_FAULT to LOW)          |
|  3. Local Actuators  : GPIO 25 (Green), GPIO 26 (Amber), GPIO 32 (Red), GPIO 33   |
|  4. wifi_comms.cpp   : Non-blocking STA reconnect + snprintf JSON HTTP POST       |
+-----------------------------------------+-----------------------------------------+
                                          | Wi-Fi 2.4 GHz (HTTP POST /api/telemetry)
                                          | + Threshold Sync (HTTP GET /api/thresholds)
                                          v
+-----------------------------------------------------------------------------------+
|                      NODE.JS / EXPRESS BACKEND (server.ts)                        |
|                                                                                   |
|  - Schema & type validation for incoming telemetry & threshold configurations     |
|  - Persistent JSON store (data/telemetry.json & data/thresholds.json)             |
|  - Real-time Server-Sent Events (SSE) broadcaster (GET /api/stream)               |
|  - Device heartbeat tracking (detects OFFLINE when >15s since last hardware packet)|
+-----------------------------------------+-----------------------------------------+
                                          | EventSource (/api/stream) + REST API
                                          v
+-----------------------------------------------------------------------------------+
|                   MONITORING DASHBOARD (React + Tailwind CSS)                     |
|                                                                                   |
|  - Live Crowd Density Index & Classification (LOW / MODERATE / HIGH / CRITICAL)   |
|  - Explicit SENSOR_FAULT & CONFIG_ERROR alert banners                             |
|  - Real-time time-series chart, sensor channel diagnostics & CSV history export   |
|  - Remote threshold calibration & endpoint verification console                   |
+-----------------------------------------------------------------------------------+
```

---

## 2. Crowd Density Index Formula

Because dual ultrasonic beams + PIR cannot reliably count dense side-by-side crowds to exact integer precision, the firmware computes a **Calibrated Crowd Density Index (`0.0 – 100.0`)**:

$$\text{OccupancyScore} = \min\left(100,\; \frac{\max(0,\; \text{Entries} - \text{Exits})}{\text{maxZoneCapacityEst}} \times 100\right)$$

$$\text{CrowdIndex} = 0.50 \times \text{OccupancyScore} + 0.30 \times \text{BeamOccupiedPct}_{30\text{s}} + 0.20 \times \text{MotionDutyPct}_{30\text{s}}$$

- **50% Net Directional Flow**: Captures sustained buildup in the station zone.
- **30% Beam Obstruction Duty**: Captures slow-moving or standing congestion directly inside the gate corridor even when passage edges stall.
- **20% PIR Motion Duty**: Captures waiting-area passenger density activity.

---

## 3. JSON Telemetry Payload Contract (`POST /api/telemetry`)

```json
{
  "deviceId": "ESP32-PF1-NORTH",
  "stationZone": "Platform 1 Footbridge North",
  "firmwareVersion": "1.0.0",
  "source": "esp32_hardware",
  "uptimeMs": 142500,
  "wifiRssi": -58,
  "sensorStatus": "OK",
  "gateAValid": true,
  "gateBValid": true,
  "distanceACm": 196.40,
  "distanceBCm": 198.10,
  "pirMotionDetected": true,
  "beamOccupiedPct": 18.3,
  "motionDutyPct": 45.0,
  "entriesCount": 14,
  "exitsCount": 9,
  "netEstimatedOccupancy": 5,
  "crowdIndex": 24.5,
  "crowdLevel": "LOW",
  "alertActive": false,
  "diagnosticMessage": "LOW normal crowd conditions (24.5 < 35.0)"
}
```
