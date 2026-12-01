# Hardware Testing, Calibration & Debugging Guide

> **Integrity Notice:** This document defines the verification test suite and provides an **unfilled observation template** for recording real physical bench measurements. Do not mark tests as passed until observed on actual ESP32 hardware.

---

## 1. Pre-Power Electrical Safety Checklist

1. Verify `1 kΩ + 2 kΩ` voltage dividers are wired on **both** `ECHO` lines (`GPIO 18` and `GPIO 21`) before powering the HC-SR04 modules at `5V`.
2. Measure divider output with a multimeter or check resistor color bands (`Brown-Black-Red` = 1 kΩ, `Red-Black-Red` = 2 kΩ).
3. Verify `GND` continuity across ESP32, both HC-SR04 modules, HC-SR501, LEDs, and buzzer.
4. Confirm LED polarity (long leg / Anode toward `220 Ω` resistor → GPIO; short leg / flat side Cathode → `GND`).

---

## 2. Physical Bench Verification Protocol

| Test ID | Verification Area | Procedure | Expected Result | Observed Result |
|---------|-------------------|-----------|-----------------|-----------------|
| **T-01** | ESP32 Initialization | Flash firmware, open Serial Monitor at `115200` baud | Boot banner prints `Device ID`, `Zone`, `[INIT]` GPIO & thresholds | *[Pending Physical Run]* |
| **T-02** | Ultrasonic Calibration | Leave corridor unobstructed (e.g. 200 cm wall) for 10 cycles | `[DATA]` shows stable `A` & `B` readings within ±3 cm of tape-measured wall | *[Pending Physical Run]* |
| **T-03** | Directional Entry (`A→B`) | Walk/pass hand across Gate A first, then Gate B within 2.5 s | `Net` occupancy increments by `+1`; `entriesCount` increases | *[Pending Physical Run]* |
| **T-04** | Directional Exit (`B→A`) | Walk/pass hand across Gate B first, then Gate A within 2.5 s | `Net` occupancy decrements by `1` (clamped at `0`); `exitsCount` increases | *[Pending Physical Run]* |
| **T-05** | Threshold & LED/Buzzer | Trigger repeated entries or adjust thresholds to hit `HIGH` / `CRITICAL` | Amber LED + chirp at `HIGH`; Red LED + pulsing buzzer at `CRITICAL` | *[Pending Physical Run]* |
| **T-06** | Sensor Fault Safety | Unplug Gate A `ECHO` wire for 3 seconds (5+ sample cycles) | Serial logs `SENSOR_FAULT`; Red+Amber blink; Dashboard shows fault alert (NOT `LOW`) | *[Pending Physical Run]* |
| **T-07** | Wi-Fi & JSON POST | Configure valid 2.4 GHz SSID & server URL | Serial prints `[HTTP] POST ... -> 200 OK`; Dashboard updates in real time | *[Pending Physical Run]* |
| **T-08** | Wi-Fi Drop Recovery | Disable router/hotspot for 20s, then re-enable | Sensor sampling & local LEDs keep running; Wi-Fi auto-reconnects and resumes POSTs | *[Pending Physical Run]* |

---

## 3. Common Troubleshooting Matrix

### Issue 1: Ultrasonic Reading Always `-1.0 cm` / `ERR`
- **Cause:** Missing common `GND`, `ECHO` and `TRIG` swapped, voltage divider wired backwards (2 kΩ series + 1 kΩ shunt drops voltage too low for ESP32 `2.0V` HIGH threshold), or target beyond `400 cm`.
- **Fix:** Verify `1 kΩ` connects `ECHO → GPIO` and `2 kΩ` connects `GPIO → GND`. Confirm `VCC` measures `~4.7V–5.0V` at the HC-SR04 header.

### Issue 2: Crosstalk Between Gate A and Gate B
- **Cause:** Sensors mounted too close facing the same wall with insufficient delay.
- **Fix:** Increase physical spacing between sensors to `>= 40 cm` or increase `INTER_SENSOR_DELAY_MS` in `config.h` from `35` to `60`.

### Issue 3: Wi-Fi Fails to Connect (`WL_CONNECT_FAILED`)
- **Cause:** ESP32-WROOM-32 supports **2.4 GHz Wi-Fi only** (5 GHz SSIDs are invisible).
- **Fix:** Ensure the station router/hotspot broadcasts a 2.4 GHz 802.11 b/g/n SSID and credentials in `config.h` have no trailing whitespace.

### Issue 4: HTTP POST Returns `-1` (`Connection Refused`)
- **Cause:** Firewall blocking port `3000` on local machine, or `SERVER_BASE_URL` uses `localhost` instead of LAN IP / deployed HTTPS URL.
- **Fix:** Use the host computer's LAN IPv4 address (e.g., `http://192.168.1.50:3000`) or the public Cloud Run URL, and confirm `curl -X GET <SERVER_BASE_URL>/api/health` responds `200 OK`.

---

## 4. Engineer Bench Observation Log (Fill During Hardware Testing)

```text
Date / Tester        : ___________________________
Hardware Board Rev   : ___________________________
Measured Corridor Cm : ___________________________
Issues Encountered   : ___________________________
Fixes Applied        : ___________________________
Final Sign-Off       : ___________________________
```
