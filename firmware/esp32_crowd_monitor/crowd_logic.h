/**
 * crowd_logic.h
 * Crowd measurement computation, directional gate passage tracking,
 * threshold validation, classification, and local hardware alert control.
 */

#ifndef CROWD_LOGIC_H
#define CROWD_LOGIC_H

#include <Arduino.h>
#include "sensors.h"

enum CrowdLevel {
  CROWD_LOW = 0,
  CROWD_MODERATE = 1,
  CROWD_HIGH = 2,
  CROWD_CRITICAL = 3,
  CROWD_SENSOR_FAULT = 4,
  CROWD_CONFIG_ERROR = 5
};

struct ThresholdConfig {
  float moderateThreshold;     // Index >= moderateThreshold -> MODERATE
  float highThreshold;         // Index >= highThreshold     -> HIGH (Warning)
  float criticalThreshold;     // Index >= criticalThreshold -> CRITICAL
  float baselineDistanceCm;    // Calibrated unobstructed gate width (cm)
  float detectionMarginCm;     // Distance drop threshold to detect body/object
  uint16_t maxZoneCapacityEst; // Reference capacity scale for density index (0-100)
};

struct CrowdAssessment {
  float crowdIndex;            // Calibrated Crowd Density Index (0.0 - 100.0)
  float beamOccupiedPct;       // Rolling % of samples where gate beam was obstructed
  float motionDutyPct;         // Rolling % of samples where PIR detected motion
  uint32_t entriesCount;       // Cumulative A -> B passage events detected
  uint32_t exitsCount;         // Cumulative B -> A passage events detected
  int32_t netEstimatedOccupancy; // max(0, entriesCount - exitsCount)
  bool gateAObstructed;        // Instantaneous obstruction state on Gate A
  bool gateBObstructed;        // Instantaneous obstruction state on Gate B
  CrowdLevel level;            // Evaluated classification (or fault/config error)
  bool alertActive;            // True for HIGH, CRITICAL, SENSOR_FAULT, or CONFIG_ERROR
  char diagnosticMessage[96];  // Human-readable diagnostic note
};

/**
 * Initializes local alert LEDs, buzzer, rolling windows, and default thresholds.
 */
void crowdLogicInit();

/**
 * Validates and applies updated threshold configuration.
 * Returns true if valid, false if ordering/bounds are invalid.
 */
bool crowdLogicSetThresholds(const ThresholdConfig& cfg);

/**
 * Returns the currently active threshold configuration.
 */
ThresholdConfig crowdLogicGetThresholds();

/**
 * Processes a raw sensor sample, updates directional passage counters & rolling
 * occupancy duty cycles, classifies crowd density, and drives LEDs / buzzer.
 */
CrowdAssessment crowdLogicEvaluate(const RawSensorReading& raw);

/**
 * Resets directional passage counters (entries/exits) if manual recalibration is needed.
 */
void crowdLogicResetCounters();

/**
 * Converts CrowdLevel enum to canonical API string.
 */
const char* crowdLevelToString(CrowdLevel level);

#endif // CROWD_LOGIC_H
