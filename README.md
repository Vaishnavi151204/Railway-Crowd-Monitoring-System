# RailPulse — ESP32 Railway Station Crowd Measurement System

An end-to-end embedded hardware + real-time telemetry system for monitoring crowd density in railway station choke points (platform footbridges, concourse gates, and waiting zones) using an **ESP32-WROOM-32** microcontroller, **dual HC-SR04 ultrasonic ranging sensors**, an **HC-SR501 PIR motion sensor**, local audio/visual alert indicators, and a full-stack **Node.js + React** monitoring dashboard.

---

## 1. Project Folder Structure

```text
.
├── README.md
├── package.json
├── server.ts                              # Express API, SSE real-time stream & file-backed telemetry store
├── index.html
├── src/
│   ├── App.tsx                            # Main monitoring console & engineering workspace
│   ├── types.ts                           # Shared TypeScript data contracts
│   └── components/
│       ├── LiveMonitorView.tsx            # Real-time telemetry, alerts, chart & history log
│       ├── ThresholdsTestView.tsx         # Configurable thresholds & endpoint verification tool
│       ├── HardwareWiringView.tsx         # Verified BOM, wiring schematic & architecture diagram
│       └── FirmwareDocsView.tsx           # Firmware source viewer & documentation browser
├── firmware/
│   └── esp32_crowd_monitor/
│       ├── esp32_crowd_monitor.ino        # Main Arduino IDE sketch & scheduling loop
│       ├── config.h                       # Verified GPIO pin map, Wi-Fi & calibration constants
│       ├── sensors.h / sensors.cpp        # Dual HC-SR04 + HC-SR501 driver & fault detection
│       ├── crowd_logic.h / crowd_logic.cpp# Directional passage tracking, index & threshold classifier
│       └── wifi_comms.h / wifi_comms.cpp  # Non-blocking Wi-Fi reconnect & JSON HTTP client
└── docs/
    ├── HARDWARE_WIRING.md                 # Confirmed components, voltage divider math & pin connections
    ├── SYSTEM_ARCHITECTURE.md             # End-to-end architecture & JSON schema specification
    ├── TESTING_AND_DEBUGGING.md           # Physical bench test procedures & observation log template
    └── FUTURE_ENHANCEMENTS.md             # Scalability, thermal/ToF upgrades & transit integration
```

---

## 2. Verified Hardware Components

| Qty | Component | Role | Logic / Power |
|-----|-----------|------|---------------|
| 1 | **ESP32-WROOM-32 DevKit V1** | Main microcontroller & Wi-Fi telemetry | 3.3V GPIO, 5V USB input |
| 2 | **HC-SR04 Ultrasonic Sensor** | Dual-gate corridor passage & beam obstruction | 5V VCC, **3.3V level-shifted ECHO** |
| 1 | **HC-SR501 PIR Motion Sensor** | Waiting zone infrared motion duty cycle | 5V VCC, 3.3V native digital OUT |
| 3 | **LEDs (Green, Amber, Red)** | Local crowd status & fault indicators | 3.3V GPIO via 220 Ω resistors |
| 1 | **Active Piezo Buzzer (3.3V)** | Local audible warning/critical alarm | 3.3V GPIO (or 2N2222 driver for 5V) |
| 2 | **1 kΩ + 2 kΩ Resistors (pair)** | Voltage divider for each HC-SR04 ECHO pin | Steps 5V ECHO down to 3.33V |
| 3 | **220 Ω Resistors** | Current-limiting resistors for status LEDs | ~6–8 mA per LED |
| 1 | **5V / 2A Regulated USB PSU** | System power via DevKit USB port | Supplies 5V on `VIN` + 3.3V LDO |

> **Important Measurement Caveat:** Dual single-beam HC-SR04 ultrasonic sensors + a PIR sensor cannot directly identify individual passengers walking abreast. Instead, this system computes a **calibrated Crowd Density Index (0–100%)** from directional gate triggers, beam obstruction duty cycle, and zone PIR motion activity, scaled against your site-specific `baselineDistanceCm` and `maxZoneCapacityEst`.

---

## 3. Arduino IDE Firmware Setup & Flashing

1. **Install Arduino IDE** (v2.x recommended) and add the ESP32 Board Package:
   - Open **File → Preferences → Additional Boards Manager URLs** and add:
     `https://espressif.github.io/arduino-esp32/package_esp32_index.json`
   - Open **Tools → Board → Boards Manager**, search for `esp32` by **Espressif Systems**, and install it.
   - Select **Board:** `ESP32 Dev Module` (or `DOIT ESP32 DEVKIT V1`).
2. **Zero External Library Dependencies:**
   - The firmware uses only built-in ESP32 core libraries (`WiFi.h`, `HTTPClient.h`, `Arduino.h`) and fixed-buffer `snprintf` JSON formatting.
3. **Configure Wi-Fi & Server Endpoint:**
   - Open `firmware/esp32_crowd_monitor/config.h`.
   - Set `WIFI_SSID`, `WIFI_PASSWORD`, and `SERVER_BASE_URL` (e.g., `http://<YOUR_PC_LAN_IP>:3000` for local testing or your deployed App URL).
   - Calibrate `DEFAULT_BASELINE_DISTANCE_CM` to match the unobstructed width of the corridor/gate where Gate A and Gate B are mounted.
4. **Verify & Upload:**
   - Connect the ESP32 via USB data cable, select the active COM/ttyUSB port under **Tools → Port**, and click **Upload**.
   - Open **Tools → Serial Monitor** at **`115200` baud** to inspect sensor readings, Wi-Fi connection status, and JSON HTTP status codes.

---

## 4. Running the Monitoring Dashboard Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the full-stack Express + Vite monitoring server on port `3000`:
   ```bash
   npm run dev
   ```
3. Open `http://localhost:3000` in your browser.
4. Once your ESP32 connects to Wi-Fi and sends its first `POST /api/telemetry` packet, the dashboard switches automatically from **Awaiting Hardware** to live real-time monitoring via Server-Sent Events (`/api/stream`).

---

## 5. Crowd Classification & Fault Safety

- **LOW (`0` to `< moderateThreshold`)**: Normal passenger flow. Green LED steady.
- **MODERATE (`moderateThreshold` to `< highThreshold`)**: Increasing crowd density. Amber LED steady.
- **HIGH (`highThreshold` to `< criticalThreshold`)**: Warning threshold exceeded. Amber LED + intermittent buzzer chirp + Dashboard Warning Alert.
- **CRITICAL (`>= criticalThreshold`)**: Overcrowding threshold reached. Red LED + pulsing buzzer + Dashboard Critical Alert.
- **SENSOR_FAULT / CONFIG_ERROR**: Ultrasonic timeouts (`0` or outside `2–400 cm`) or invalid threshold bounds (`moderate >= high` or `high >= critical`) immediately place the system in fault state. **Failed sensor readings are never classified as `LOW`.**
