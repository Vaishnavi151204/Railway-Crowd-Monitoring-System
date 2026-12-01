# Future Enhancement Roadmap

1. **Multi-Zone Station Mesh & MQTT Broker**
   - Upgrade HTTP polling/POST to **MQTT over TLS** (e.g., `PubSubClient` or `esp-mqtt`) with Last-Will-and-Testament (LWT) packets for instant <1s offline detection across 10+ platform zones.
2. **8x8 / 32x24 Infrared Thermal Array Upgrade (AMG8833 / MLX90640)**
   - Replace single-beam ultrasonic gates with low-resolution thermal arrays mounted overhead to resolve side-by-side passengers while preserving passenger privacy (no RGB camera video).
3. **Time-of-Flight (VL53L1X) Multi-Zone Ranging**
   - Use multi-zone ToF laser sensors with programmable Regions of Interest (ROIs) for higher directional accuracy in wide concourses (> 4 m) where ultrasonic beams diverge.
4. **NTP Synchronized Edge Buffering (SPIFFS / LittleFS)**
   - Sync ESP32 RTC via SNTP (`configTime`) and ring-buffer unsent JSON readings in LittleFS flash during prolonged Wi-Fi outages, flushing historical backlogs once connectivity returns.
5. **Station PA & Digital Signage Integration**
   - Trigger automated platform LED matrix advisories ("Platform 1 Overcrowded — Use Footbridge B") and transit dispatch webhooks when `CRITICAL` persists for > 30 seconds.
6. **Hardware Watchdog & Brownout Telemetry**
   - Enable ESP32 Task Watchdog Timer (`esp_task_wdt`) and report reset reasons (`esp_reset_reason()`) in telemetry payloads for preventive field maintenance.
