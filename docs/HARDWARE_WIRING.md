# Hardware Connection & Circuit Wiring Specification

## 1. Confirmed Bill of Materials (BOM)

| Ref | Component | Specification | Purpose |
|-----|-----------|---------------|---------|
| U1 | **ESP32-WROOM-32 DevKit V1** | 30-pin/38-pin, 3.3V GPIO, 2.4 GHz Wi-Fi | Main MCU, threshold logic, HTTP JSON client |
| S1 | **HC-SR04 Ultrasonic Sensor (Gate A)** | 5V supply, 2–400 cm range, 40 kHz | Entry-side beam ranging |
| S2 | **HC-SR04 Ultrasonic Sensor (Gate B)** | 5V supply, 2–400 cm range, 40 kHz | Exit-side beam ranging (35–50 cm downstream of S1) |
| S3 | **HC-SR501 PIR Motion Sensor** | 5V supply, 3.3V digital OUT, 7m cone | Waiting zone motion duty cycle |
| D1 | **Green 5mm LED** | 2.0V Vf, 20mA max (driven at ~6mA) | Local `LOW` normal status indicator |
| D2 | **Amber/Yellow 5mm LED** | 2.0V Vf, 20mA max | Local `MODERATE` / `HIGH` warning indicator |
| D3 | **Red 5mm LED** | 2.0V Vf, 20mA max | Local `CRITICAL` / `SENSOR_FAULT` indicator |
| BZ1 | **Active Piezo Buzzer** | 3.3V direct (or 5V via 2N2222 NPN stage) | Audible `HIGH` chirp / `CRITICAL` alarm |
| R1, R3 | **1 kΩ Resistor (1/4W)** | Series leg of ECHO voltage divider | Protects ESP32 GPIO 18 & 21 from 5V |
| R2, R4 | **2 kΩ Resistor (1/4W)** | Shunt-to-GND leg of ECHO voltage divider | Scales 5V ECHO signal to 3.33V |
| R5–R7 | **220 Ω Resistor (1/4W)** | Series current limiters for D1, D2, D3 | Limits GPIO sink/source current safely |
| PSU | **5V / 2A USB Power Supply** | Regulated DC adapter | Powers ESP32 USB + 5V rail on `VIN` |

---

## 2. Critical Voltage Safety: Why `1 kΩ + 2 kΩ` Dividers Are Required

The **HC-SR04** operates at **5V** and drives its `ECHO` pin to **5V HIGH**. ESP32 GPIO pins are **3.3V logic only** (absolute maximum ~3.6V); connecting a 5V `ECHO` directly to an ESP32 pin risks permanent silicon damage.

Using a resistive voltage divider on each `ECHO` line:

$$V_{\text{GPIO}} = V_{\text{ECHO}} \times \frac{R_{\text{shunt}}}{R_{\text{series}} + R_{\text{shunt}}} = 5.0\text{V} \times \frac{2\text{ k}\Omega}{1\text{ k}\Omega + 2\text{ k}\Omega} = 3.33\text{V}$$

- `TRIG` pins (`GPIO 5`, `GPIO 19`) are **outputs** from the ESP32 at `3.3V`. The HC-SR04 trigger input accepts TTL HIGH ($\ge 2.5\text{V}$), so `3.3V` drives `TRIG` directly without level shifting.
- The **HC-SR501 PIR** sensor includes an onboard 3.3V regulator (`HT7133`), so its `OUT` pin is natively **3.3V** and connects directly to `GPIO 27`.

---

## 3. Complete GPIO Pinout Table

| ESP32 Pin | Direction | Connected Component Pin | Supporting Circuit |
|-----------|-----------|-------------------------|--------------------|
| `VIN` (5V) | Power Out | S1 `VCC`, S2 `VCC`, S3 `VCC` | Fed from 5V/2A USB supply |
| `GND` | Common Ground | S1 `GND`, S2 `GND`, S3 `GND`, LED Cathodes, BZ1 `-`, R2, R4 | Common star ground rail |
| `GPIO 5` | Digital Output | S1 (Gate A) `TRIG` | Direct wire |
| `GPIO 18` | Digital Input | S1 (Gate A) `ECHO` | `1 kΩ` (ECHO → GPIO 18) + `2 kΩ` (GPIO 18 → GND) |
| `GPIO 19` | Digital Output | S2 (Gate B) `TRIG` | Direct wire |
| `GPIO 21` | Digital Input | S2 (Gate B) `ECHO` | `1 kΩ` (ECHO → GPIO 21) + `2 kΩ` (GPIO 21 → GND) |
| `GPIO 27` | Digital Input | S3 (HC-SR501) `OUT` | Direct wire (3.3V native) |
| `GPIO 25` | Digital Output | D1 Green LED Anode (+) | `220 Ω` series resistor; Cathode (-) to GND |
| `GPIO 26` | Digital Output | D2 Amber LED Anode (+) | `220 Ω` series resistor; Cathode (-) to GND |
| `GPIO 32` | Digital Output | D3 Red LED Anode (+) | `220 Ω` series resistor; Cathode (-) to GND |
| `GPIO 33` | Digital Output | BZ1 Active Buzzer (+) | Direct for 3.3V buzzer (<15mA), or via `1 kΩ` → 2N2222 base for 5V buzzer |

---

## 4. Physical Sensor Placement Guidelines

1. **Dual-Gate Mounting (S1 & S2):** Mount Gate A (`S1`) and Gate B (`S2`) horizontally at chest height (~1.1 m–1.3 m) along the footbridge or platform entry corridor, spaced **35–50 cm apart** in the direction of passenger travel.
2. **Acoustic Crosstalk Prevention:** Keep at least 35 cm between `S1` and `S2` and maintain `INTER_SENSOR_DELAY_MS = 35` in `config.h` so echoes from Gate A dissipate before Gate B fires.
3. **Baseline Calibration:** Measure the unobstructed opposite wall distance (`baselineDistanceCm`) while the corridor is empty and enter that value in `config.h` or the dashboard calibration panel.
4. **PIR Zone Coverage (S3):** Angle the HC-SR501 Fresnel dome toward the waiting/queuing zone, keeping it away from direct HVAC vents or sunbeams to minimize false infrared triggers.
