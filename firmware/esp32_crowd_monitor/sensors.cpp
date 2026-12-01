/**
 * sensors.cpp
 * Implementation of dual HC-SR04 ultrasonic ranging and HC-SR501 PIR sampling.
 * Uses 3-sample median filtering and strict bounds checking so hardware faults
 * are never mistaken for low crowd levels.
 */

#include "sensors.h"
#include "config.h"

static uint8_t s_failStreakA = 0;
static uint8_t s_failStreakB = 0;

/**
 * Triggers a single HC-SR04 measurement and returns distance in cm,
 * or -1.0f if timeout or out-of-datasheet range.
 */
static float measureSingleUltrasonicCm(uint8_t trigPin, uint8_t echoPin) {
  // Ensure clean LOW pulse before triggering
  digitalWrite(trigPin, LOW);
  delayMicroseconds(3);

  // Send 10 us HIGH trigger pulse
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);

  // Measure echo pulse width with timeout to avoid blocking firmware
  unsigned long durationUs = pulseIn(echoPin, HIGH, ULTRASONIC_TIMEOUT_US);
  if (durationUs == 0) {
    return -1.0f; // Timeout: sensor disconnected, obstructed flush, or out of acoustic range
  }

  // Speed of sound ~343 m/s -> 0.0343 cm/us (round-trip divided by 2)
  float distanceCm = (static_cast<float>(durationUs) * 0.0343f) * 0.5f;

  if (distanceCm < ULTRASONIC_MIN_CM || distanceCm > ULTRASONIC_MAX_CM) {
    return -1.0f;
  }

  return distanceCm;
}

/**
 * Acquires up to 3 samples and returns the median valid sample to suppress transient
 * acoustic reflections. Returns -1.0f if all samples fail.
 */
static float readFilteredUltrasonicCm(uint8_t trigPin, uint8_t echoPin) {
  float samples[3];
  uint8_t validCount = 0;

  for (uint8_t i = 0; i < 3; i++) {
    float val = measureSingleUltrasonicCm(trigPin, echoPin);
    if (val > 0.0f) {
      samples[validCount++] = val;
    }
    delay(12); // Brief acoustic settle between bursts
  }

  if (validCount == 0) {
    return -1.0f;
  }
  if (validCount == 1) {
    return samples[0];
  }
  if (validCount == 2) {
    return (samples[0] + samples[1]) * 0.5f;
  }

  // Sort 3 elements and return median
  if (samples[0] > samples[1]) { float t = samples[0]; samples[0] = samples[1]; samples[1] = t; }
  if (samples[1] > samples[2]) { float t = samples[1]; samples[1] = samples[2]; samples[2] = t; }
  if (samples[0] > samples[1]) { float t = samples[0]; samples[0] = samples[1]; samples[1] = t; }

  return samples[1];
}

void sensorsInit() {
  pinMode(PIN_TRIG_A, OUTPUT);
  pinMode(PIN_ECHO_A, INPUT);
  digitalWrite(PIN_TRIG_A, LOW);

  pinMode(PIN_TRIG_B, OUTPUT);
  pinMode(PIN_ECHO_B, INPUT);
  digitalWrite(PIN_TRIG_B, LOW);

  pinMode(PIN_PIR_MOTION, INPUT);

  s_failStreakA = 0;
  s_failStreakB = 0;
}

RawSensorReading sensorsRead() {
  RawSensorReading reading;
  reading.timestampMs = millis();

  // Read Gate A
  reading.distanceACm = readFilteredUltrasonicCm(PIN_TRIG_A, PIN_ECHO_A);
  reading.gateAValid = (reading.distanceACm > 0.0f);
  if (reading.gateAValid) {
    s_failStreakA = 0;
  } else if (s_failStreakA < 255) {
    s_failStreakA++;
  }

  // Wait before pinging Gate B to prevent ultrasonic echo crosstalk
  delay(INTER_SENSOR_DELAY_MS);

  // Read Gate B
  reading.distanceBCm = readFilteredUltrasonicCm(PIN_TRIG_B, PIN_ECHO_B);
  reading.gateBValid = (reading.distanceBCm > 0.0f);
  if (reading.gateBValid) {
    s_failStreakB = 0;
  } else if (s_failStreakB < 255) {
    s_failStreakB++;
  }

  // Read PIR motion sensor (3.3V digital HIGH when infrared motion is active)
  reading.pirMotionDetected = (digitalRead(PIN_PIR_MOTION) == HIGH);

  reading.gateAFailStreak = s_failStreakA;
  reading.gateBFailStreak = s_failStreakB;

  if (s_failStreakA >= MAX_CONSECUTIVE_FAILURES || s_failStreakB >= MAX_CONSECUTIVE_FAILURES) {
    reading.health = SENSOR_FAULT;
  } else if (!reading.gateAValid || !reading.gateBValid) {
    reading.health = SENSOR_DEGRADED;
  } else {
    reading.health = SENSOR_OK;
  }

  return reading;
}

const char* sensorHealthToString(SensorHealth health) {
  switch (health) {
    case SENSOR_OK:       return "OK";
    case SENSOR_DEGRADED: return "DEGRADED";
    case SENSOR_FAULT:    return "FAULT";
    default:              return "FAULT";
  }
}
