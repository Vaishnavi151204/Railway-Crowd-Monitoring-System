/**
 * sensors.h
 * Hardware abstraction layer for dual HC-SR04 ultrasonic sensors and HC-SR501 PIR sensor.
 * Handles low-level pulse acquisition, median filtering, and sensor fault detection.
 */

#ifndef SENSORS_H
#define SENSORS_H

#include <Arduino.h>

enum SensorHealth {
  SENSOR_OK = 0,
  SENSOR_DEGRADED = 1,
  SENSOR_FAULT = 2
};

struct RawSensorReading {
  float distanceACm;         // Median-filtered distance from Gate A (-1.0f if invalid)
  float distanceBCm;         // Median-filtered distance from Gate B (-1.0f if invalid)
  bool gateAValid;           // True if Gate A returned a valid reading in [2, 400] cm
  bool gateBValid;           // True if Gate B returned a valid reading in [2, 400] cm
  bool pirMotionDetected;    // True if HC-SR501 PIR output is HIGH
  uint8_t gateAFailStreak;   // Consecutive failures on Gate A
  uint8_t gateBFailStreak;   // Consecutive failures on Gate B
  SensorHealth health;       // Overall hardware sensor health
  unsigned long timestampMs; // millis() at acquisition time
};

/**
 * Configures GPIO pin modes for ultrasonic TRIG/ECHO pins and PIR input.
 */
void sensorsInit();

/**
 * Samples Gate A, Gate B (with anti-crosstalk delay), and PIR motion sensor.
 * Updates consecutive failure counters and computes SensorHealth.
 */
RawSensorReading sensorsRead();

/**
 * Returns human-readable string for SensorHealth ("OK", "DEGRADED", "FAULT").
 */
const char* sensorHealthToString(SensorHealth health);

#endif // SENSORS_H
