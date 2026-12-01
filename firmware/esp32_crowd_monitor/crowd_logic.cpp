/**
 * crowd_logic.cpp
 * Converts dual ultrasonic + PIR readings into a calibrated Crowd Density Index (0-100),
 * evaluates configurable thresholds, and drives local alert LEDs & piezo buzzer.
 *
 * Important Engineering Note:
 *   Dual ultrasonic beams + PIR detect corridor passage direction, beam occupancy, and
 *   zone motion activity. Because single-beam ultrasonic sensors can undercount side-by-side
 *   passengers, crowdIndex is reported as a calibrated density index (0-100%) rather than
 *   claiming optical-grade exact headcount accuracy.
 */

#include "crowd_logic.h"
#include "config.h"
#include <string.h>

static ThresholdConfig s_config;
static bool s_configValid = true;

// Rolling 30-second window (60 samples at 500 ms interval)
static const uint8_t WINDOW_SIZE = 60;
static uint8_t s_beamHistory[WINDOW_SIZE];
static uint8_t s_pirHistory[WINDOW_SIZE];
static uint8_t s_historyIndex = 0;
static uint8_t s_historyCount = 0;

// Directional passage state machine
enum PassageState {
  PASSAGE_IDLE = 0,
  PASSAGE_A_FIRST = 1,
  PASSAGE_B_FIRST = 2
};

static PassageState s_passageState = PASSAGE_IDLE;
static unsigned long s_passageStartMs = 0;
static bool s_prevObstructedA = false;
static bool s_prevObstructedB = false;
static uint32_t s_entriesCount = 0;
static uint32_t s_exitsCount = 0;

static bool validateThresholds(const ThresholdConfig& cfg) {
  if (cfg.moderateThreshold <= 0.0f ||
      cfg.moderateThreshold >= cfg.highThreshold ||
      cfg.highThreshold >= cfg.criticalThreshold ||
      cfg.criticalThreshold > 100.0f) {
    return false;
  }
  if (cfg.baselineDistanceCm < 40.0f || cfg.baselineDistanceCm > 400.0f) {
    return false;
  }
  if (cfg.detectionMarginCm < 10.0f || cfg.detectionMarginCm >= (cfg.baselineDistanceCm - 15.0f)) {
    return false;
  }
  if (cfg.maxZoneCapacityEst == 0) {
    return false;
  }
  return true;
}

static void driveLocalAlerts(CrowdLevel level) {
  // Turn all off first
  digitalWrite(PIN_LED_LOW, LOW);
  digitalWrite(PIN_LED_WARN, LOW);
  digitalWrite(PIN_LED_CRIT, LOW);
  digitalWrite(PIN_BUZZER, LOW);

  switch (level) {
    case CROWD_LOW:
      digitalWrite(PIN_LED_LOW, HIGH);
      break;

    case CROWD_MODERATE:
      // Amber LED steady for increasing activity
      digitalWrite(PIN_LED_WARN, HIGH);
      break;

    case CROWD_HIGH:
      // Warning: Amber LED + short intermittent buzzer chirp every 4th loop
      digitalWrite(PIN_LED_WARN, HIGH);
      if ((millis() / 500UL) % 4 == 0) {
        digitalWrite(PIN_BUZZER, HIGH);
      }
      break;

    case CROWD_CRITICAL:
      // Critical: Red LED + continuous pulsing buzzer
      digitalWrite(PIN_LED_CRIT, HIGH);
      if ((millis() / 250UL) % 2 == 0) {
        digitalWrite(PIN_BUZZER, HIGH);
      }
      break;

    case CROWD_SENSOR_FAULT:
    case CROWD_CONFIG_ERROR:
    default:
      // Fault/Config Error: Blink Red & Amber together; buzzer silent to distinguish from crowd emergency
      if ((millis() / 500UL) % 2 == 0) {
        digitalWrite(PIN_LED_CRIT, HIGH);
        digitalWrite(PIN_LED_WARN, HIGH);
      }
      break;
  }
}

void crowdLogicInit() {
  pinMode(PIN_LED_LOW, OUTPUT);
  pinMode(PIN_LED_WARN, OUTPUT);
  pinMode(PIN_LED_CRIT, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);

  memset(s_beamHistory, 0, sizeof(s_beamHistory));
  memset(s_pirHistory, 0, sizeof(s_pirHistory));
  s_historyIndex = 0;
  s_historyCount = 0;

  ThresholdConfig defaults;
  defaults.moderateThreshold = DEFAULT_THRESHOLD_MODERATE;
  defaults.highThreshold = DEFAULT_THRESHOLD_HIGH;
  defaults.criticalThreshold = DEFAULT_THRESHOLD_CRITICAL;
  defaults.baselineDistanceCm = DEFAULT_BASELINE_DISTANCE_CM;
  defaults.detectionMarginCm = DEFAULT_DETECTION_MARGIN_CM;
  defaults.maxZoneCapacityEst = DEFAULT_MAX_ZONE_CAPACITY_EST;

  s_configValid = validateThresholds(defaults);
  s_config = defaults;

  driveLocalAlerts(s_configValid ? CROWD_LOW : CROWD_CONFIG_ERROR);
}

bool crowdLogicSetThresholds(const ThresholdConfig& cfg) {
  if (!validateThresholds(cfg)) {
    s_configValid = false;
    return false;
  }
  s_config = cfg;
  s_configValid = true;
  return true;
}

ThresholdConfig crowdLogicGetThresholds() {
  return s_config;
}

void crowdLogicResetCounters() {
  s_entriesCount = 0;
  s_exitsCount = 0;
  s_passageState = PASSAGE_IDLE;
}

CrowdAssessment crowdLogicEvaluate(const RawSensorReading& raw) {
  CrowdAssessment out;
  memset(&out, 0, sizeof(out));

  // 1. Validate threshold configuration first
  if (!s_configValid) {
    out.level = CROWD_CONFIG_ERROR;
    out.alertActive = true;
    snprintf(out.diagnosticMessage, sizeof(out.diagnosticMessage),
             "Invalid threshold config: ensure 0 < moderate < high < critical <= 100");
    driveLocalAlerts(out.level);
    return out;
  }

  // 2. Never classify failed sensor readings as normal crowd conditions
  if (raw.health == SENSOR_FAULT || !raw.gateAValid || !raw.gateBValid) {
    if (raw.health == SENSOR_FAULT) {
      out.level = CROWD_SENSOR_FAULT;
      out.alertActive = true;
      snprintf(out.diagnosticMessage, sizeof(out.diagnosticMessage),
               "Sensor fault: GateA failStreak=%u, GateB failStreak=%u",
               raw.gateAFailStreak, raw.gateBFailStreak);
      driveLocalAlerts(out.level);
      return out;
    }
    // Single transient invalid sample (SENSOR_DEGRADED): hold safe warning diagnostic without resetting counters
    out.level = CROWD_SENSOR_FAULT;
    out.alertActive = true;
    snprintf(out.diagnosticMessage, sizeof(out.diagnosticMessage),
             "Transient invalid ultrasonic reading (A valid=%d, B valid=%d)",
             raw.gateAValid ? 1 : 0, raw.gateBValid ? 1 : 0);
    driveLocalAlerts(out.level);
    return out;
  }

  // 3. Determine instantaneous beam obstruction against calibrated corridor width
  float triggerThresholdCm = s_config.baselineDistanceCm - s_config.detectionMarginCm;
  bool obstructedA = (raw.distanceACm < triggerThresholdCm);
  bool obstructedB = (raw.distanceBCm < triggerThresholdCm);

  out.gateAObstructed = obstructedA;
  out.gateBObstructed = obstructedB;

  // 4. Directional passage state machine on rising edges
  bool risingA = obstructedA && !s_prevObstructedA;
  bool risingB = obstructedB && !s_prevObstructedB;
  unsigned long now = raw.timestampMs;

  if (s_passageState != PASSAGE_IDLE && (now - s_passageStartMs > PASSAGE_WINDOW_MS)) {
    s_passageState = PASSAGE_IDLE;
  }

  if (s_passageState == PASSAGE_IDLE) {
    if (risingA && !risingB) {
      s_passageState = PASSAGE_A_FIRST;
      s_passageStartMs = now;
    } else if (risingB && !risingA) {
      s_passageState = PASSAGE_B_FIRST;
      s_passageStartMs = now;
    }
  } else if (s_passageState == PASSAGE_A_FIRST && risingB) {
    s_entriesCount++;
    s_passageState = PASSAGE_IDLE;
  } else if (s_passageState == PASSAGE_B_FIRST && risingA) {
    s_exitsCount++;
    s_passageState = PASSAGE_IDLE;
  }

  s_prevObstructedA = obstructedA;
  s_prevObstructedB = obstructedB;

  // 5. Update rolling 30-second beam obstruction and PIR motion duty cycles
  s_beamHistory[s_historyIndex] = (obstructedA || obstructedB) ? 1 : 0;
  s_pirHistory[s_historyIndex] = raw.pirMotionDetected ? 1 : 0;
  s_historyIndex = (s_historyIndex + 1) % WINDOW_SIZE;
  if (s_historyCount < WINDOW_SIZE) {
    s_historyCount++;
  }

  uint16_t beamHits = 0;
  uint16_t pirHits = 0;
  for (uint8_t i = 0; i < s_historyCount; i++) {
    beamHits += s_beamHistory[i];
    pirHits += s_pirHistory[i];
  }

  out.beamOccupiedPct = (static_cast<float>(beamHits) / static_cast<float>(s_historyCount)) * 100.0f;
  out.motionDutyPct = (static_cast<float>(pirHits) / static_cast<float>(s_historyCount)) * 100.0f;
  out.entriesCount = s_entriesCount;
  out.exitsCount = s_exitsCount;

  int32_t net = static_cast<int32_t>(s_entriesCount) - static_cast<int32_t>(s_exitsCount);
  out.netEstimatedOccupancy = (net > 0) ? net : 0;

  // 6. Compute calibrated Crowd Density Index (0 - 100%)
  //    Weights: 50% normalized net passage occupancy, 30% beam obstruction duty, 20% PIR motion duty
  float occupancyScore = (static_cast<float>(out.netEstimatedOccupancy) /
                          static_cast<float>(s_config.maxZoneCapacityEst)) * 100.0f;
  if (occupancyScore > 100.0f) occupancyScore = 100.0f;

  float index = (occupancyScore * 0.50f) + (out.beamOccupiedPct * 0.30f) + (out.motionDutyPct * 0.20f);
  if (index < 0.0f) index = 0.0f;
  if (index > 100.0f) index = 100.0f;
  out.crowdIndex = index;

  // 7. Threshold classification
  if (index >= s_config.criticalThreshold) {
    out.level = CROWD_CRITICAL;
    out.alertActive = true;
    snprintf(out.diagnosticMessage, sizeof(out.diagnosticMessage),
             "CRITICAL overcrowding threshold reached (%.1f >= %.1f)",
             index, s_config.criticalThreshold);
  } else if (index >= s_config.highThreshold) {
    out.level = CROWD_HIGH;
    out.alertActive = true;
    snprintf(out.diagnosticMessage, sizeof(out.diagnosticMessage),
             "HIGH warning threshold exceeded (%.1f >= %.1f)",
             index, s_config.highThreshold);
  } else if (index >= s_config.moderateThreshold) {
    out.level = CROWD_MODERATE;
    out.alertActive = false;
    snprintf(out.diagnosticMessage, sizeof(out.diagnosticMessage),
             "MODERATE crowd activity detected (%.1f >= %.1f)",
             index, s_config.moderateThreshold);
  } else {
    out.level = CROWD_LOW;
    out.alertActive = false;
    snprintf(out.diagnosticMessage, sizeof(out.diagnosticMessage),
             "LOW normal crowd conditions (%.1f < %.1f)",
             index, s_config.moderateThreshold);
  }

  driveLocalAlerts(out.level);
  return out;
}

const char* crowdLevelToString(CrowdLevel level) {
  switch (level) {
    case CROWD_LOW:          return "LOW";
    case CROWD_MODERATE:     return "MODERATE";
    case CROWD_HIGH:         return "HIGH";
    case CROWD_CRITICAL:     return "CRITICAL";
    case CROWD_SENSOR_FAULT: return "SENSOR_FAULT";
    case CROWD_CONFIG_ERROR: return "CONFIG_ERROR";
    default:                 return "SENSOR_FAULT";
  }
}
