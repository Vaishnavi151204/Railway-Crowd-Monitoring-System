import React, { useState } from 'react';

const PIN_ROWS = [
  { espPin: 'VIN (5V)', dir: 'Power Out', target: 'HC-SR04 A & B VCC, HC-SR501 VCC', note: 'Supplied via regulated 5V / 2A USB adapter' },
  { espPin: 'GND', dir: 'Ground', target: 'All Sensor GNDs, LED Cathodes, Buzzer -, R2/R4', note: 'Common star ground rail' },
  { espPin: 'GPIO 5', dir: 'Output', target: 'HC-SR04 Gate A TRIG', note: 'Direct 3.3V 10us trigger pulse' },
  { espPin: 'GPIO 18', dir: 'Input', target: 'HC-SR04 Gate A ECHO (via divider)', note: '1kΩ series (ECHO->GPIO18) + 2kΩ shunt (GPIO18->GND) = 3.33V' },
  { espPin: 'GPIO 19', dir: 'Output', target: 'HC-SR04 Gate B TRIG', note: 'Direct 3.3V 10us trigger pulse (35ms after A)' },
  { espPin: 'GPIO 21', dir: 'Input', target: 'HC-SR04 Gate B ECHO (via divider)', note: '1kΩ series (ECHO->GPIO21) + 2kΩ shunt (GPIO21->GND) = 3.33V' },
  { espPin: 'GPIO 27', dir: 'Input', target: 'HC-SR501 PIR OUT', note: 'Onboard 3.3V regulator makes OUT natively 3.3V safe' },
  { espPin: 'GPIO 25', dir: 'Output', target: 'Green Status LED (LOW)', note: '220Ω series resistor to LED anode' },
  { espPin: 'GPIO 26', dir: 'Output', target: 'Amber Warning LED (MODERATE / HIGH)', note: '220Ω series resistor to LED anode' },
  { espPin: 'GPIO 32', dir: 'Output', target: 'Red Alert LED (CRITICAL / FAULT)', note: '220Ω series resistor to LED anode' },
  { espPin: 'GPIO 33', dir: 'Output', target: 'Active Piezo Buzzer (+)', note: 'Direct for 3.3V buzzer (<15mA), or 1kΩ -> 2N2222 base for 5V buzzer' },
];

export const HardwareWiringView: React.FC = () => {
  const [diagramMode, setDiagramMode] = useState<'wiring' | 'architecture'>('wiring');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Hardware Circuit &amp; System Architecture
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Verified component specifications, 5V-to-3.3V ECHO protection dividers, and embedded
            data flow.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start">
          <button
            type="button"
            onClick={() => setDiagramMode('wiring')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              diagramMode === 'wiring'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Circuit Wiring Diagram
          </button>
          <button
            type="button"
            onClick={() => setDiagramMode('architecture')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              diagramMode === 'architecture'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            System Architecture
          </button>
        </div>
      </div>

      {/* Interactive Technical Schematic Canvas */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 overflow-x-auto">
        {diagramMode === 'wiring' ? (
          <div className="min-w-[820px]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900">
                ESP32-WROOM-32 Pin-Verified Wiring Schematic
              </h2>
              <span className="text-xs font-mono text-slate-500">
                5V ECHO Divider: 5.0V × 2kΩ / (1kΩ + 2kΩ) = 3.33V GPIO Safe
              </span>
            </div>

            <svg
              viewBox="0 0 920 440"
              className="w-full h-auto bg-slate-50 border border-slate-200 rounded"
              role="img"
              aria-label="ESP32 hardware wiring schematic with voltage dividers"
            >
              {/* Power Rail Banners */}
              <line x1="30" y1="28" x2="890" y2="28" stroke="#dc2626" strokeWidth="2.5" />
              <text x="34" y="20" className="fill-rose-700 font-mono text-[11px] font-semibold">
                +5V RAIL (ESP32 VIN / USB 2A Supply)
              </text>

              <line x1="30" y1="414" x2="890" y2="414" stroke="#0f172a" strokeWidth="2.5" />
              <text x="34" y="432" className="fill-slate-800 font-mono text-[11px] font-semibold">
                COMMON GND RAIL
              </text>

              {/* Sensor A: HC-SR04 */}
              <rect x="40" y="64" width="185" height="106" rx="6" fill="#ffffff" stroke="#94a3b8" strokeWidth="1.5" />
              <text x="54" y="86" className="fill-slate-900 font-sans text-xs font-semibold">
                HC-SR04 Gate A (Entry)
              </text>
              <text x="54" y="102" className="fill-slate-500 font-mono text-[10px]">
                Range: 2–400 cm · 5V Logic
              </text>
              <text x="54" y="124" className="fill-rose-700 font-mono text-[10px]">VCC → +5V</text>
              <text x="54" y="139" className="fill-blue-700 font-mono text-[10px]">TRIG → GPIO 5</text>
              <text x="54" y="154" className="fill-amber-700 font-mono text-[10px]">ECHO → 1k/2k → GPIO 18</text>

              {/* Sensor B: HC-SR04 */}
              <rect x="40" y="190" width="185" height="106" rx="6" fill="#ffffff" stroke="#94a3b8" strokeWidth="1.5" />
              <text x="54" y="212" className="fill-slate-900 font-sans text-xs font-semibold">
                HC-SR04 Gate B (Exit)
              </text>
              <text x="54" y="228" className="fill-slate-500 font-mono text-[10px]">
                Mounted 35–50 cm downstream
              </text>
              <text x="54" y="250" className="fill-rose-700 font-mono text-[10px]">VCC → +5V</text>
              <text x="54" y="265" className="fill-blue-700 font-mono text-[10px]">TRIG → GPIO 19</text>
              <text x="54" y="280" className="fill-amber-700 font-mono text-[10px]">ECHO → 1k/2k → GPIO 21</text>

              {/* Sensor C: HC-SR501 PIR */}
              <rect x="40" y="314" width="185" height="78" rx="6" fill="#ffffff" stroke="#94a3b8" strokeWidth="1.5" />
              <text x="54" y="336" className="fill-slate-900 font-sans text-xs font-semibold">
                HC-SR501 PIR Motion
              </text>
              <text x="54" y="352" className="fill-slate-500 font-mono text-[10px]">
                Zone Occupancy Activity
              </text>
              <text x="54" y="370" className="fill-emerald-700 font-mono text-[10px]">
                OUT (3.3V native) → GPIO 27
              </text>

              {/* Voltage Divider A Block */}
              <rect x="262" y="128" width="94" height="44" rx="4" fill="#fffbeb" stroke="#d97706" strokeWidth="1.2" />
              <text x="270" y="146" className="fill-amber-900 font-mono text-[10px] font-semibold">
                Divider A
              </text>
              <text x="270" y="162" className="fill-amber-800 font-mono text-[9.5px]">
                1kΩ + 2kΩ→GND
              </text>

              {/* Voltage Divider B Block */}
              <rect x="262" y="254" width="94" height="44" rx="4" fill="#fffbeb" stroke="#d97706" strokeWidth="1.2" />
              <text x="270" y="272" className="fill-amber-900 font-mono text-[10px] font-semibold">
                Divider B
              </text>
              <text x="270" y="288" className="fill-amber-800 font-mono text-[9.5px]">
                1kΩ + 2kΩ→GND
              </text>

              {/* Wires from Sensors to ESP32 */}
              {/* Power lines */}
              <line x1="132" y1="64" x2="132" y2="28" stroke="#dc2626" strokeWidth="1.5" />
              <line x1="225" y1="120" x2="390" y2="120" stroke="#2563eb" strokeWidth="1.5" />
              <line x1="225" y1="150" x2="262" y2="150" stroke="#d97706" strokeWidth="1.5" />
              <line x1="356" y1="150" x2="390" y2="150" stroke="#d97706" strokeWidth="1.5" />
              <line x1="309" y1="172" x2="309" y2="414" stroke="#0f172a" strokeWidth="1.2" strokeDasharray="3 3" />

              <line x1="225" y1="246" x2="390" y2="246" stroke="#2563eb" strokeWidth="1.5" />
              <line x1="225" y1="276" x2="262" y2="276" stroke="#d97706" strokeWidth="1.5" />
              <line x1="356" y1="276" x2="390" y2="276" stroke="#d97706" strokeWidth="1.5" />
              <line x1="309" y1="298" x2="309" y2="414" stroke="#0f172a" strokeWidth="1.2" strokeDasharray="3 3" />

              <line x1="225" y1="356" x2="390" y2="356" stroke="#16a34a" strokeWidth="1.5" />

              {/* Center MCU: ESP32-WROOM-32 */}
              <rect x="390" y="64" width="210" height="328" rx="8" fill="#0f172a" stroke="#334155" strokeWidth="2" />
              <text x="495" y="92" textAnchor="middle" className="fill-white font-sans text-sm font-semibold">
                ESP32-WROOM-32
              </text>
              <text x="495" y="109" textAnchor="middle" className="fill-slate-400 font-mono text-[10px]">
                DevKit V1 (3.3V Logic · Wi-Fi 2.4GHz)
              </text>

              {/* Left Pin Labels */}
              <text x="404" y="124" className="fill-sky-300 font-mono text-[10.5px]">GPIO 5  (TRIG A)</text>
              <text x="404" y="154" className="fill-amber-300 font-mono text-[10.5px]">GPIO 18 (ECHO A)</text>
              <text x="404" y="250" className="fill-sky-300 font-mono text-[10.5px]">GPIO 19 (TRIG B)</text>
              <text x="404" y="280" className="fill-amber-300 font-mono text-[10.5px]">GPIO 21 (ECHO B)</text>
              <text x="404" y="360" className="fill-emerald-300 font-mono text-[10.5px]">GPIO 27 (PIR OUT)</text>

              {/* Right Pin Labels */}
              <text x="586" y="132" textAnchor="end" className="fill-emerald-300 font-mono text-[10.5px]">GPIO 25 (LED LOW)</text>
              <text x="586" y="202" textAnchor="end" className="fill-amber-300 font-mono text-[10.5px]">GPIO 26 (LED WARN)</text>
              <text x="586" y="272" textAnchor="end" className="fill-rose-300 font-mono text-[10.5px]">GPIO 32 (LED CRIT)</text>
              <text x="586" y="344" textAnchor="end" className="fill-slate-200 font-mono text-[10.5px]">GPIO 33 (BUZZER)</text>

              {/* MCU Power connections */}
              <line x1="495" y1="64" x2="495" y2="28" stroke="#dc2626" strokeWidth="2" />
              <text x="502" y="50" className="fill-rose-700 font-mono text-[10px]">VIN (5V)</text>
              <line x1="495" y1="392" x2="495" y2="414" stroke="#0f172a" strokeWidth="2" />
              <text x="502" y="407" className="fill-slate-800 font-mono text-[10px]">GND</text>

              {/* Output Actuators */}
              {/* Green LED */}
              <line x1="600" y1="128" x2="670" y2="128" stroke="#16a34a" strokeWidth="1.5" />
              <rect x="670" y="106" width="210" height="44" rx="6" fill="#ffffff" stroke="#86efac" strokeWidth="1.5" />
              <text x="684" y="125" className="fill-emerald-800 font-sans text-xs font-semibold">
                Green LED (LOW)
              </text>
              <text x="684" y="140" className="fill-slate-500 font-mono text-[10px]">
                220Ω series → Anode (+) → GND
              </text>

              {/* Amber LED */}
              <line x1="600" y1="198" x2="670" y2="198" stroke="#d97706" strokeWidth="1.5" />
              <rect x="670" y="176" width="210" height="44" rx="6" fill="#ffffff" stroke="#fcd34d" strokeWidth="1.5" />
              <text x="684" y="195" className="fill-amber-800 font-sans text-xs font-semibold">
                Amber LED (MODERATE / HIGH)
              </text>
              <text x="684" y="210" className="fill-slate-500 font-mono text-[10px]">
                220Ω series → Anode (+) → GND
              </text>

              {/* Red LED */}
              <line x1="600" y1="268" x2="670" y2="268" stroke="#dc2626" strokeWidth="1.5" />
              <rect x="670" y="246" width="210" height="44" rx="6" fill="#ffffff" stroke="#fca5a5" strokeWidth="1.5" />
              <text x="684" y="265" className="fill-rose-800 font-sans text-xs font-semibold">
                Red LED (CRITICAL / FAULT)
              </text>
              <text x="684" y="280" className="fill-slate-500 font-mono text-[10px]">
                220Ω series → Anode (+) → GND
              </text>

              {/* Active Piezo Buzzer */}
              <line x1="600" y1="340" x2="670" y2="340" stroke="#475569" strokeWidth="1.5" />
              <rect x="670" y="316" width="210" height="50" rx="6" fill="#ffffff" stroke="#94a3b8" strokeWidth="1.5" />
              <text x="684" y="336" className="fill-slate-900 font-sans text-xs font-semibold">
                Active Piezo Buzzer
              </text>
              <text x="684" y="352" className="fill-slate-500 font-mono text-[10px]">
                HIGH chirp · CRITICAL alarm
              </text>
            </svg>
          </div>
        ) : (
          <div className="min-w-[820px]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900">
                End-to-End Crowd Measurement &amp; Alert Architecture
              </h2>
              <span className="text-xs font-mono text-slate-500">
                2 Hz Local Edge Loop · 5s HTTP JSON Telemetry · SSE Dashboard Stream
              </span>
            </div>

            <svg
              viewBox="0 0 920 300"
              className="w-full h-auto bg-slate-50 border border-slate-200 rounded"
              role="img"
              aria-label="System architecture diagram"
            >
              {/* Stage 1: Sensing */}
              <rect x="24" y="38" width="185" height="224" rx="6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
              <text x="40" y="64" className="fill-slate-900 font-sans text-xs font-semibold">
                1. Physical Sensing
              </text>
              <text x="40" y="84" className="fill-slate-600 font-mono text-[10.5px]">
                • Gate A HC-SR04 (5/18)
              </text>
              <text x="40" y="104" className="fill-slate-600 font-mono text-[10.5px]">
                • Gate B HC-SR04 (19/21)
              </text>
              <text x="40" y="124" className="fill-slate-600 font-mono text-[10.5px]">
                • Zone HC-SR501 PIR (27)
              </text>
              <line x1="40" y1="146" x2="192" y2="146" stroke="#e2e8f0" strokeWidth="1" />
              <text x="40" y="168" className="fill-slate-700 font-sans text-[11px]">
                3-sample median filter
              </text>
              <text x="40" y="186" className="fill-slate-700 font-sans text-[11px]">
                35ms anti-crosstalk gap
              </text>
              <text x="40" y="204" className="fill-rose-700 font-sans text-[11px]">
                Bounds [2..400 cm] check
              </text>

              {/* Arrow 1->2 */}
              <line x1="209" y1="150" x2="245" y2="150" stroke="#2563eb" strokeWidth="2" />
              <polygon points="245,145 255,150 245,155" fill="#2563eb" />

              {/* Stage 2: ESP32 Processing */}
              <rect x="256" y="38" width="210" height="224" rx="6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
              <text x="272" y="64" className="fill-slate-900 font-sans text-xs font-semibold">
                2. ESP32 Edge Logic
              </text>
              <text x="272" y="86" className="fill-slate-600 font-sans text-[11px]">
                • A ↔ B directional counter
              </text>
              <text x="272" y="106" className="fill-slate-600 font-sans text-[11px]">
                • 30s beam &amp; PIR duty cycle
              </text>
              <text x="272" y="126" className="fill-slate-600 font-sans text-[11px]">
                • Calibrated Crowd Index (0–100)
              </text>
              <text x="272" y="146" className="fill-slate-600 font-sans text-[11px]">
                • Fault-safe classification
              </text>
              <line x1="272" y1="166" x2="448" y2="166" stroke="#e2e8f0" strokeWidth="1" />
              <text x="272" y="188" className="fill-emerald-700 font-mono text-[10.5px]">
                Local: LEDs (25/26/32)
              </text>
              <text x="272" y="206" className="fill-rose-700 font-mono text-[10.5px]">
                Local: Buzzer (33)
              </text>
              <text x="272" y="226" className="fill-slate-500 font-mono text-[10px]">
                Operates even offline
              </text>

              {/* Arrow 2->3 */}
              <line x1="466" y1="150" x2="502" y2="150" stroke="#2563eb" strokeWidth="2" />
              <polygon points="502,145 512,150 502,155" fill="#2563eb" />

              {/* Stage 3: Wi-Fi + Express API */}
              <rect x="513" y="38" width="195" height="224" rx="6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
              <text x="529" y="64" className="fill-slate-900 font-sans text-xs font-semibold">
                3. Wi-Fi &amp; Express API
              </text>
              <text x="529" y="86" className="fill-blue-700 font-mono text-[10.5px]">
                POST /api/telemetry (JSON)
              </text>
              <text x="529" y="106" className="fill-blue-700 font-mono text-[10.5px]">
                GET /api/thresholds (Sync)
              </text>
              <line x1="529" y1="126" x2="690" y2="126" stroke="#e2e8f0" strokeWidth="1" />
              <text x="529" y="148" className="fill-slate-600 font-sans text-[11px]">
                • Non-blocking reconnect
              </text>
              <text x="529" y="168" className="fill-slate-600 font-sans text-[11px]">
                • Schema &amp; bounds check
              </text>
              <text x="529" y="188" className="fill-slate-600 font-sans text-[11px]">
                • Persistent JSON history
              </text>
              <text x="529" y="208" className="fill-slate-600 font-sans text-[11px]">
                • 15s offline watchdog
              </text>

              {/* Arrow 3->4 */}
              <line x1="708" y1="150" x2="744" y2="150" stroke="#2563eb" strokeWidth="2" />
              <polygon points="744,145 754,150 744,155" fill="#2563eb" />

              {/* Stage 4: Monitoring Dashboard */}
              <rect x="755" y="38" width="142" height="224" rx="6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
              <text x="770" y="64" className="fill-slate-900 font-sans text-xs font-semibold">
                4. Station UI
              </text>
              <text x="770" y="88" className="fill-slate-600 font-sans text-[11px]">
                SSE /api/stream
              </text>
              <text x="770" y="114" className="fill-slate-600 font-sans text-[11px]">
                • Live Density KPI
              </text>
              <text x="770" y="134" className="fill-slate-600 font-sans text-[11px]">
                • Alert Banners
              </text>
              <text x="770" y="154" className="fill-slate-600 font-sans text-[11px]">
                • Time-Series Plot
              </text>
              <text x="770" y="174" className="fill-slate-600 font-sans text-[11px]">
                • Threshold Editor
              </text>
              <text x="770" y="194" className="fill-slate-600 font-sans text-[11px]">
                • CSV Export
              </text>
            </svg>
          </div>
        )}
      </section>

      {/* Complete GPIO Pinout Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Confirmed GPIO Pin Allocation Table
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Avoids ESP32 SPI flash pins (GPIO 6–11) and input-only pins (GPIO 34–39) for outputs.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                <th className="py-2.5 px-4">ESP32 Pin</th>
                <th className="py-2.5 px-4">Direction</th>
                <th className="py-2.5 px-4">Connected Module</th>
                <th className="py-2.5 px-4">Electrical / Circuit Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {PIN_ROWS.map((row) => (
                <tr key={row.espPin} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {row.espPin}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">{row.dir}</td>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{row.target}</td>
                  <td className="py-2.5 px-4 text-slate-600">{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
