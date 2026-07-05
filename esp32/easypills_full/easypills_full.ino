/*
 * EasyPills — Full Firmware (motor + fingerprint + cloud)
 *
 * Combines:
 *   • WiFi + Firebase sign-in
 *   • Dispense: reads the app's command, turns the carousel (28BYJ-48)
 *   • Fingerprint enrolment: the app sends an "enroll" command, the device
 *     runs the AS608 two-scan enrol routine and saves the print to a slot
 *
 * ───────────────────────────────────────────────────────────────────────────
 * WIRING
 *   Motor (ULN2003):  IN1→D14  IN2→D27  IN3→D26  IN4→D25   (+)→5V  (–)→GND
 *   Fingerprint AS608: VCC→3.3V  GND→GND  TX→GPIO16  RX→GPIO17
 *   Servo SG90 (ejector): signal(orange)→GPIO13  V+(red)→5V  GND(brown)→GND
 *   TM1637 display:   CLK→GPIO19  DIO→GPIO18  VCC→3.3V  GND→GND
 *   ** The AS608 was MOVED to pins 16/17 because 25/26 are used by the motor. **
 *   ** Use an external 5V supply for the motor + servo; share ground with the ESP32. **
 * ───────────────────────────────────────────────────────────────────────────
 *
 * Libraries: Adafruit Fingerprint Sensor Library, TM1637Display (install via Library Manager).
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Adafruit_Fingerprint.h>
#include <ESP32Servo.h>
#include <TM1637Display.h>
#include <time.h>

// ===================== FILL THESE IN =====================
const char* WIFI_SSID     = "sdsu-instructor";
const char* WIFI_PASSWORD = "sdsu@teach@11";

const char* FIREBASE_API_KEY    = "AIzaSyAhCfj3OvR_w3YpjHcWYwWMA8zWyF2_Ses";
const char* FIREBASE_PROJECT_ID = "easy-pills-11bbb";

const char* PATIENT_EMAIL    = "yousefmaher846@gmail.com";
const char* PATIENT_PASSWORD = "123456";
const char* PATIENT_UID      = "XxIBeZKdVsazuPW3K8FXATBUU4h2";
// =========================================================

// ===================== TESTING FLAGS =====================
// 1 = require a fingerprint before dispensing (normal operation)
// 0 = SKIP the fingerprint and dispense directly (bench testing)
#define REQUIRE_FINGERPRINT 1
// =========================================================

#define LED_PIN 2

// ── Buzzer (active-low module: LOW = ON, HIGH = OFF) on GPIO21 ──
#define BUZZER_PIN 21
inline void buzzerOn()  { digitalWrite(BUZZER_PIN, LOW); }   // active-low: LOW = ON
inline void buzzerOff() { digitalWrite(BUZZER_PIN, HIGH); }  // HIGH = OFF
void beep(int onMs) { buzzerOn(); delay(onMs); buzzerOff(); }
// A gentle, non-annoying two-tone chirp to say "time for your dose".
void notifyDose() { beep(70); delay(110); beep(70); }

// ── Status LEDs (drive HIGH = on; GPIO -> 220Ω -> LED -> GND) ──
#define LED_RED    32
#define LED_YELLOW 33
#define LED_GREEN  23
void ledsOff()    { digitalWrite(LED_RED, LOW); digitalWrite(LED_YELLOW, LOW); digitalWrite(LED_GREEN, LOW); }
void ledScanning(){ ledsOff(); digitalWrite(LED_YELLOW, HIGH); }                 // yellow while scanning
void ledGreenOn() { ledsOff(); digitalWrite(LED_GREEN, HIGH); }                  // green, stays on (no auto-off)
void ledSuccess() { ledsOff(); digitalWrite(LED_GREEN, HIGH); delay(2000); ledsOff(); }  // green 2s
void ledFail()    { ledsOff(); digitalWrite(LED_RED, HIGH);   delay(2000); ledsOff(); }   // red 2s

// ── TM1637 countdown display (CLK→GPIO19, DIO→GPIO18) ──
#define TM_CLK 19
#define TM_DIO 18
TM1637Display tmDisplay(TM_CLK, TM_DIO);
const uint8_t SEG_DASH[4] = { SEG_G, SEG_G, SEG_G, SEG_G };
long           nextDoseUnix    = 0;   // Unix epoch seconds of the next scheduled dose
unsigned long  lastInfoFetch   = 0;
unsigned long  lastDisplayTick = 0;

// ── Autonomous scheduling (device tracks the next dose itself, no app needed) ──
// Local timezone offset for interpreting schedule "HH:MM" times.
// Tbilisi, Georgia = UTC+4 (no daylight saving).
const long     UTC_OFFSET_SEC  = 4L * 3600L;
const long     DOSE_GRACE_SEC  = 10L * 60L;   // window during which a due dose may still dispense
const int      MAX_DOSE_ATTEMPTS  = 3;                 // remind this many times, then give up
const unsigned long RETRY_COOLDOWN_MS = 2UL * 60UL * 1000UL;  // wait 2 min between reminders
String         lastDoneKey   = "";    // dose finished (or given up) today — never retry it
String         curDoseKey    = "";    // dose currently being reminded about
int            curAttempts   = 0;     // reminders sent for curDoseKey
unsigned long  lastAttemptMs = 0;
unsigned long  lastSchedFetch = 0;

// ── Motor (28BYJ-48 via ULN2003) ──
const int IN[4] = {14, 27, 26, 25};
const long STEPS_PER_REV = 4096;
const long STEPS_PER_90  = STEPS_PER_REV / 4;   // 1024
const int  STEP_DELAY_MS = 2;
const int HALFSTEP[8][4] = {
  {1,0,0,0},{1,1,0,0},{0,1,0,0},{0,1,1,0},
  {0,0,1,0},{0,0,1,1},{0,0,0,1},{1,0,0,1},
};

// ── Fingerprint (AS608 on Serial2, pins 16/17) ──
HardwareSerial fpSerial(2);
Adafruit_Fingerprint finger(&fpSerial);
bool fingerReady = false;

// ── Pill ejector servo (SG90 signal on GPIO13) ──
#define SERVO_PIN 13
Servo ejector;
const int SERVO_REST = 180;   // arm retracted (resting / base position)
const int SERVO_PUSH = 0;     // arm pushes the pill out — TUNE to your mechanism

String idToken = "";
String currentCompartment = "C1";
const char* SLOTS[4] = {"C1","C2","C3","C4"};
int slotIndex(const String& s){ for(int i=0;i<4;i++) if(s==SLOTS[i]) return i; return 0; }

// ── Motor low-level ──
void applyPhase(int phase){ for(int p=0;p<4;p++) digitalWrite(IN[p], HALFSTEP[phase][p]); }
void releaseMotor(){ for(int p=0;p<4;p++) digitalWrite(IN[p], LOW); }
void stepMotor(long steps){
  static int phase = 0;
  int dir = (steps >= 0) ? 1 : 7;
  long n  = (steps >= 0) ? steps : -steps;
  for (long s = 0; s < n; s++) { phase = (phase + dir) % 8; applyPhase(phase); delay(STEP_DELAY_MS); }
}

// Push one pill out with the servo arm, then retract (full speed).
void ejectPill() {
  Serial.println("[EJECT] Pushing pill out...");
  ejector.write(SERVO_PUSH);   // 180 -> 0 (push)
  delay(600);                  // hold at the pushed position
  ejector.write(SERVO_REST);   // 0 -> 180 (retract)
  delay(400);
  Serial.println("[EJECT] Pill ejected.");
}

// ── JSON helpers ──
String getStrField(const String& json, const String& key) {
  int idx = json.indexOf("\"" + key + "\"");
  if (idx < 0) return "";
  int sv = json.indexOf("\"stringValue\"", idx);
  if (sv < 0) return "";
  int q1 = json.indexOf('"', sv + 14);
  int q2 = json.indexOf('"', q1 + 1);
  if (q1 < 0 || q2 < 0) return "";
  return json.substring(q1 + 1, q2);
}
int getIntField(const String& json, const String& key) {
  int idx = json.indexOf("\"" + key + "\"");
  if (idx < 0) return -1;
  int sv = json.indexOf("\"integerValue\"", idx);
  if (sv < 0) return -1;
  int q1 = json.indexOf('"', sv + 15);
  int q2 = json.indexOf('"', q1 + 1);
  if (q1 < 0 || q2 < 0) return -1;
  return json.substring(q1 + 1, q2).toInt();
}
String extractJson(const String& json, const String& key) {  // for idToken
  String needle = "\"" + key + "\"";
  int k = json.indexOf(needle);
  if (k < 0) return "";
  int c  = json.indexOf(':', k);
  int q1 = json.indexOf('"', c);
  int q2 = json.indexOf('"', q1 + 1);
  if (q1 < 0 || q2 < 0) return "";
  return json.substring(q1 + 1, q2);
}

// ── Firebase ──
bool signIn() {
  WiFiClientSecure client; client.setInsecure(); HTTPClient http;
  String url = "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + String(FIREBASE_API_KEY);
  http.begin(client, url); http.addHeader("Content-Type", "application/json");
  String body = String("{\"email\":\"") + PATIENT_EMAIL + "\",\"password\":\"" + PATIENT_PASSWORD + "\",\"returnSecureToken\":true}";
  int code = http.POST(body); String resp = http.getString(); http.end();
  if (code != 200) { Serial.printf("[Firebase] Sign-in failed (HTTP %d)\n", code); return false; }
  idToken = extractJson(resp, "idToken");
  return idToken.length() > 10;
}
String docUrl(const String& path) {
  return "https://firestore.googleapis.com/v1/projects/" + String(FIREBASE_PROJECT_ID) +
         "/databases/(default)/documents/users/" + String(PATIENT_UID) + "/" + path;
}
void patch(const String& path, const String& mask, const String& body) {
  WiFiClientSecure client; client.setInsecure(); HTTPClient http;
  http.begin(client, docUrl(path) + "?" + mask);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", "Bearer " + idToken);
  http.sendRequest("PATCH", body); http.end();
}
String getDoc(const String& path) {
  WiFiClientSecure client; client.setInsecure(); HTTPClient http;
  http.begin(client, docUrl(path)); http.addHeader("Authorization", "Bearer " + idToken);
  int code = http.GET(); String resp = (code == 200) ? http.getString() : ""; http.end();
  return resp;
}

void loadDeviceInfo() {
  String resp = getDoc("device/info");
  String c = getStrField(resp, "currentCompartment");
  if (c.length() > 0) currentCompartment = c;
  int ndt = getIntField(resp, "nextDoseTime");   // app-written next dose (drives the display)
  if (ndt > 0) nextDoseUnix = ndt;
  Serial.println("[Carousel] Current position: " + currentCompartment);
}

// Reads nextDoseUnix (written by the app), computes countdown, refreshes display.
// Shows HH:MM when > 1 h remaining, MM:SS otherwise; blinks colon every second.
void updateDisplay() {
  time_t now = time(nullptr);
  long secs = (nextDoseUnix > 0 && now > 100000) ? (long)(nextDoseUnix - now) : -1;

  bool colonOn = (millis() % 2000) < 1000;
  uint8_t dots = colonOn ? 0b01000000 : 0;

  if (secs <= 0) {
    tmDisplay.setSegments(SEG_DASH);
    return;
  }
  if (secs > 3600) {
    int h = (int)(secs / 3600);
    int m = (int)((secs % 3600) / 60);
    if (h > 99) h = 99;
    tmDisplay.showNumberDecEx(h * 100 + m, dots, true);
  } else {
    int m = (int)(secs / 60);
    int s = (int)(secs % 60);
    tmDisplay.showNumberDecEx(m * 100 + s, dots, true);
  }
}
void writeCurrentCompartment(const String& slot) {
  patch("device/info", "updateMask.fieldPaths=currentCompartment",
        String("{\"fields\":{\"currentCompartment\":{\"stringValue\":\"") + slot + "\"}}}");
}

// ── Stage + log helpers (let the app show live progress) ──
String nowIso() {
  time_t now = time(nullptr);
  if (now < 100000) return "";              // time not synced yet
  struct tm t; gmtime_r(&now, &t);
  char buf[25]; strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &t);
  return String(buf);
}
// Tell the app the device is alive: set online=true and refresh lastSeen.
void heartbeat() {
  patch("device/info", "updateMask.fieldPaths=online&updateMask.fieldPaths=lastSeen",
        String("{\"fields\":{\"online\":{\"booleanValue\":true},\"lastSeen\":{\"stringValue\":\"") + nowIso() + "\"}}}");
}
void setEnrollStage(const String& stage) {
  patch("commands/enroll", "updateMask.fieldPaths=stage",
        String("{\"fields\":{\"stage\":{\"stringValue\":\"") + stage + "\"}}}");
}
void setDispenseStage(const String& stage) {
  patch("commands/dispense", "updateMask.fieldPaths=stage",
        String("{\"fields\":{\"stage\":{\"stringValue\":\"") + stage + "\"}}}");
}
void writeLog(const String& type, const String& note, const String& fpUser) {
  WiFiClientSecure client; client.setInsecure(); HTTPClient http;
  http.begin(client, docUrl("logs"));
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", "Bearer " + idToken);
  String body = String("{\"fields\":{")
    + "\"type\":{\"stringValue\":\"" + type + "\"},"
    + "\"fpUser\":{\"stringValue\":\"" + fpUser + "\"},"
    + "\"note\":{\"stringValue\":\"" + note + "\"},"
    + "\"timestamp\":{\"stringValue\":\"" + nowIso() + "\"}}}";
  http.POST(body); http.end();
}
// Wait for a finger and match it against enrolled prints.
// Returns: >=0 matched slot id | -1 timeout (no finger presented) | -2 scanned but no match.
int authenticateUser(unsigned long timeoutMs) {
  unsigned long t0 = millis();
  int p;
  while ((p = finger.getImage()) != FINGERPRINT_OK) {
    if (millis() - t0 > timeoutMs) return -1;     // nobody put a finger on → not a failure
    delay(80);
  }
  if (finger.image2Tz() != FINGERPRINT_OK) return -2;     // a finger was scanned but unreadable
  if (finger.fingerSearch() != FINGERPRINT_OK) return -2; // a finger was scanned but didn't match
  return finger.fingerID;
}

// ── Dispense (motor) ──
String getCompartment(const String& json) {
  int idx = json.indexOf("\"compartment\"");
  if (idx < 0) return "C1";
  int sv = json.indexOf("\"stringValue\"", idx);
  if (sv < 0) return "C1";
  int q1 = json.indexOf('"', sv + 14);
  int q2 = json.indexOf('"', q1 + 1);
  if (q1 < 0 || q2 < 0) return "C1";
  return json.substring(q1 + 1, q2);
}
void rotateTo(const String& target) {
  int from = slotIndex(currentCompartment), to = slotIndex(target);
  int diff = to - from;
  if (diff >  2) diff -= 4;
  if (diff < -2) diff += 4;
  long steps = (long)diff * STEPS_PER_90;
  Serial.printf("[Carousel] %s -> %s : %d deg (%ld steps)\n", currentCompartment.c_str(), target.c_str(), diff * 90, steps);
  digitalWrite(LED_PIN, HIGH);
  if (steps != 0) stepMotor(steps);
  releaseMotor();
  digitalWrite(LED_PIN, LOW);
  currentCompartment = target;
  writeCurrentCompartment(target);
  Serial.println("[Carousel] Aligned at " + target);
}
void checkDispense() {
  String resp = getDoc("commands/dispense");
  if (resp.length() == 0) return;
  if (resp.indexOf("\"pending\"") == -1) return;
  String target = getCompartment(resp);
  Serial.println("[DISPENSE] Command received -> " + target);

  String who = "Test mode";
#if REQUIRE_FINGERPRINT
  // ── Require a fingerprint before dispensing ──
  if (!finger.verifyPassword()) {
    Serial.println("[DISPENSE] Sensor not responding — denied.");
    patch("commands/dispense", "updateMask.fieldPaths=status&updateMask.fieldPaths=result",
          "{\"fields\":{\"status\":{\"stringValue\":\"done\"},\"result\":{\"stringValue\":\"denied\"}}}");
    return;
  }
  setDispenseStage("place_finger");           // app shows "place your finger"
  notifyDose();                               // gentle chirp: place your finger
  ledScanning();                              // yellow while scanning
  Serial.println("[DISPENSE] Waiting for fingerprint...");
  int id = authenticateUser(15000);
  if (id < 0) {
    Serial.println("[DISPENSE] Denied (no match / timeout).");
    writeLog("auth_fail", "Dispense denied", "");
    if (id == -2) ledFail();                  // scanned but no match → red
    else          ledsOff();                  // no finger presented → just go dark
    patch("commands/dispense", "updateMask.fieldPaths=status&updateMask.fieldPaths=result",
          "{\"fields\":{\"status\":{\"stringValue\":\"done\"},\"result\":{\"stringValue\":\"denied\"}}}");
    return;
  }
  who = "User #" + String(id);
  Serial.printf("[DISPENSE] Authorized (slot %d)\n", id);
#else
  Serial.println("[DISPENSE] Fingerprint SKIPPED (test mode) -> dispensing.");
  notifyDose();
#endif

  // Authorised (or test mode) → claim, log, rotate.
  ledGreenOn();          // green
  writeLog("auth_success", "Dispense authorized", who);
  patch("commands/dispense", "updateMask.fieldPaths=status&updateMask.fieldPaths=result",
        "{\"fields\":{\"status\":{\"stringValue\":\"done\"},\"result\":{\"stringValue\":\"dispensed\"}}}");
  rotateTo(target);      // 1. turn the carousel to the compartment
  ejectPill();           // 2. push the pill out of the tube
  writeLog("dispensed", target, who);
  delay(800); ledsOff(); // hold green through the dispense, then clear
  Serial.println("[DISPENSE] Done.");
}

// ── Autonomous dispense (triggered by the on-device schedule, no app needed) ──
// One reminder attempt: chirp, wait up to 30 s for a finger, dispense if it matches.
// Returns true only if a pill was actually dispensed.
bool autoDispense(const String& compartment) {
  Serial.println("[AUTO] Dose due -> " + compartment);

  String who = "Test mode";
#if REQUIRE_FINGERPRINT
  if (!finger.verifyPassword()) {
    Serial.println("[AUTO] Sensor not responding — skipping this attempt.");
    return false;
  }

  // Two gentle chirps to get the user's attention.
  for (int i = 0; i < 2; i++) { notifyDose(); delay(400); }
  ledScanning();                            // yellow while waiting for a finger

  Serial.println("[AUTO] Waiting for fingerprint...");
  int id = authenticateUser(30000);         // 30s to present a finger
  if (id < 0) {
    if (id == -2) { Serial.println("[AUTO] Finger not recognized."); ledFail(); }   // red
    else          { Serial.println("[AUTO] No finger presented.");   ledsOff(); }   // just go dark
    return false;
  }
  who = "User #" + String(id);
  Serial.printf("[AUTO] Authorized (slot %d)\n", id);
#else
  Serial.println("[AUTO] Fingerprint SKIPPED (test mode) -> dispensing.");
  for (int i = 0; i < 2; i++) { notifyDose(); delay(400); }
#endif
  ledGreenOn();                             // green
  writeLog("auth_success", "Auto-dispense authorized", who);
  rotateTo(compartment);
  ejectPill();
  writeLog("dispensed", compartment, who);
  beep(120);                                // short beep = done
  delay(800); ledsOff();                    // hold green through the dispense, then clear
  Serial.println("[AUTO] Done.");
  return true;
}

// Read the schedules collection, update the countdown target, and fire an
// autonomous dispense if a dose is due now. Runs entirely on-device.
void refreshSchedule() {
  String resp = getDoc("schedules");
  if (resp.length() == 0) return;

  time_t now = time(nullptr);
  if (now < 100000) { Serial.println("[SCHED] Clock NOT synced yet (NTP) — skipping."); return; }
  time_t localNow = now + UTC_OFFSET_SEC;
  struct tm lt; gmtime_r(&localNow, &lt);
  long   secsToday = lt.tm_hour * 3600L + lt.tm_min * 60L + lt.tm_sec;
  time_t midnight  = now - secsToday;                    // UTC epoch of local midnight
  char dateBuf[11]; strftime(dateBuf, sizeof(dateBuf), "%Y-%m-%d", &lt);
  String dateStr = String(dateBuf);
  Serial.printf("[SCHED] Local time %02d:%02d:%02d (%s), resp %d bytes\n",
                lt.tm_hour, lt.tm_min, lt.tm_sec, dateStr.c_str(), resp.length());

  long   bestUntil = -1;                                 // soonest upcoming (for display)
  String dueComp = "", dueKey = "";                      // a dose due right now
  int    activeCount = 0;

  int pos = 0;
  while (true) {
    int nameIdx = resp.indexOf("\"name\":", pos);
    if (nameIdx < 0) break;
    int nextDoc = resp.indexOf("\"name\":", nameIdx + 7);
    String chunk = (nextDoc > 0) ? resp.substring(nameIdx, nextDoc) : resp.substring(nameIdx);
    pos = (nextDoc > 0) ? nextDoc : resp.length();

    if (chunk.indexOf("\"booleanValue\":true") < 0) continue;   // skip inactive schedules
    String t    = getStrField(chunk, "time");
    String comp = getStrField(chunk, "compartment");
    if (t.length() < 4) continue;
    int colon = t.indexOf(':');
    int h = t.substring(0, colon).toInt();
    int m = t.substring(colon + 1).toInt();
    time_t doseEpoch = midnight + h * 3600L + m * 60L;
    activeCount++;
    Serial.printf("[SCHED]   %s at %s\n", comp.c_str(), t.c_str());

    // Due now? (within the grace window and not already handled today)
    String key = comp + "@" + t + "@" + dateStr;
    if (now >= doseEpoch && now <= doseEpoch + DOSE_GRACE_SEC && key != lastDoneKey) {
      dueComp = comp; dueKey = key;
    }

    // Soonest upcoming for the countdown (today if still ahead, else tomorrow)
    long until = (doseEpoch > now) ? (long)(doseEpoch - now)
                                   : (long)(doseEpoch + 86400L - now);
    if (bestUntil < 0 || until < bestUntil) bestUntil = until;
  }

  // Drive the countdown display from the device's own schedule so it works without the app.
  // (Only overwrite when we actually found an upcoming dose; otherwise keep the app-written value.)
  if (bestUntil >= 0) nextDoseUnix = now + bestUntil;
  Serial.printf("[SCHED] %d active dose(s); next in %ld s; due now: %s\n",
                activeCount, bestUntil, dueComp.length() ? dueComp.c_str() : "none");

  // Report the schedule check to Firebase so it can be watched remotely (device/info.schedDebug).
  char tstr[6]; snprintf(tstr, sizeof(tstr), "%02d:%02d", lt.tm_hour, lt.tm_min);
  String dbg = String(tstr) + " | " + String(activeCount) + " active | next " +
               String(bestUntil) + "s | due: " + (dueComp.length() ? dueComp : String("none"));
  patch("device/info", "updateMask.fieldPaths=schedDebug",
        String("{\"fields\":{\"schedDebug\":{\"stringValue\":\"") + dbg + "\"}}}");

  // Remind the user up to MAX_DOSE_ATTEMPTS times (2 min apart), then give up for the day.
  if (dueComp.length() > 0) {
    if (dueKey != curDoseKey) {                 // a new dose came due — reset the counter
      curDoseKey = dueKey; curAttempts = 0; lastAttemptMs = 0;
    }
    bool ready = (curAttempts == 0) || (millis() - lastAttemptMs >= RETRY_COOLDOWN_MS);
    if (curAttempts < MAX_DOSE_ATTEMPTS && ready) {
      curAttempts++;
      lastAttemptMs = millis();
      Serial.printf("[AUTO] Reminder %d/%d\n", curAttempts, MAX_DOSE_ATTEMPTS);
      if (autoDispense(dueComp)) {
        lastDoneKey = dueKey;                   // dispensed — done for today
      } else if (curAttempts >= MAX_DOSE_ATTEMPTS) {
        lastDoneKey = dueKey;                   // gave up — stop reminding for the rest of the day
        Serial.println("[AUTO] No response after max reminders — dose skipped for today.");
      }
    }
  }
}

// ── Fingerprint enrolment (two-scan, from the app's command) ──
// Adapted from the team's working test sketch.
uint8_t enrollFinger(int id) {
  int p;
  unsigned long t0 = millis();
  setEnrollStage("place1");                    // app: "Place your finger"
  Serial.println("[ENROLL] Place finger on sensor...");
  while ((p = finger.getImage()) != FINGERPRINT_OK) {
    if (p == FINGERPRINT_NOFINGER) { Serial.print("."); if (millis() - t0 > 20000) { Serial.println("\n[ENROLL] timeout"); return 0xFF; } }
    else { Serial.printf("\n[ENROLL] image error (code %d)\n", p); return p; }
    delay(80);
  }
  Serial.println("\n[ENROLL] Image 1 taken");
  if (finger.image2Tz(1) != FINGERPRINT_OK) { Serial.println("[ENROLL] convert error 1"); return 0xFE; }

  setEnrollStage("remove");                     // app: "Remove your finger"
  Serial.println("[ENROLL] Remove finger...");
  delay(2000);
  while (finger.getImage() != FINGERPRINT_NOFINGER) delay(50);

  setEnrollStage("place2");                      // app: "Place the same finger again"
  Serial.println("[ENROLL] Place same finger again...");
  t0 = millis();
  while ((p = finger.getImage()) != FINGERPRINT_OK) {
    if (p == FINGERPRINT_NOFINGER) { Serial.print("."); if (millis() - t0 > 20000) { Serial.println("\n[ENROLL] timeout"); return 0xFF; } }
    else { Serial.printf("\n[ENROLL] image error (code %d)\n", p); return p; }
    delay(80);
  }
  Serial.println("\n[ENROLL] Image 2 taken");
  if (finger.image2Tz(2) != FINGERPRINT_OK) { Serial.println("[ENROLL] convert error 2"); return 0xFE; }
  if (finger.createModel() != FINGERPRINT_OK) { Serial.println("[ENROLL] prints did not match"); return 0xFD; }
  if (finger.storeModel(id) != FINGERPRINT_OK) { Serial.println("[ENROLL] store error"); return 0xFC; }

  Serial.printf("[ENROLL] Saved fingerprint to slot %d\n", id);
  return FINGERPRINT_OK;
}

void checkEnroll() {
  String resp = getDoc("commands/enroll");
  if (resp.length() == 0) return;
  if (resp.indexOf("\"pending\"") == -1) return;   // only act on a pending enroll

  int slot = getIntField(resp, "slot");
  String name = getStrField(resp, "name");
  if (slot < 1) slot = 1;
  Serial.printf("[ENROLL] Command received -> slot %d (%s)\n", slot, name.c_str());

  // Make sure the sensor is actually talking before we try to enrol.
  if (!finger.verifyPassword()) {
    Serial.println("[ENROLL] Sensor not responding — check wiring: AS608 TX->GPIO16, RX->GPIO17, power on, 57600 baud.");
    patch("commands/enroll", "updateMask.fieldPaths=status&updateMask.fieldPaths=result",
          "{\"fields\":{\"status\":{\"stringValue\":\"done\"},\"result\":{\"stringValue\":\"fail\"}}}");
    return;
  }

  patch("commands/enroll", "updateMask.fieldPaths=status",
        "{\"fields\":{\"status\":{\"stringValue\":\"scanning\"}}}");

  ledScanning();                            // yellow during enrollment
  uint8_t r = enrollFinger(slot);
  String result = (r == FINGERPRINT_OK) ? "success" : "fail";
  if (r == FINGERPRINT_OK) ledSuccess();    // green
  else                     ledFail();       // red
  patch("commands/enroll", "updateMask.fieldPaths=status&updateMask.fieldPaths=result",
        String("{\"fields\":{\"status\":{\"stringValue\":\"done\"},\"result\":{\"stringValue\":\"") + result + "\"}}}");
  Serial.println("[ENROLL] Result: " + result);
}

void setup() {
  pinMode(BUZZER_PIN, OUTPUT); buzzerOff();   // FIRST thing: hold the buzzer off ASAP after boot
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT); digitalWrite(LED_PIN, LOW);
  pinMode(LED_RED, OUTPUT); pinMode(LED_YELLOW, OUTPUT); pinMode(LED_GREEN, OUTPUT); ledsOff();
  for (int p = 0; p < 4; p++) pinMode(IN[p], OUTPUT);
  releaseMotor();

  // TM1637 display init
  tmDisplay.setBrightness(5);
  tmDisplay.setSegments(SEG_DASH);  // show "----" while connecting

  // Pill ejector servo (SG90 on GPIO13)
  ejector.setPeriodHertz(50);
  ejector.attach(SERVO_PIN, 500, 2400);
  ejector.write(SERVO_REST);

  // Fingerprint sensor on Serial2 (RX=16, TX=17)
  fpSerial.begin(57600, SERIAL_8N1, 16, 17);
  delay(100);
  finger.begin(57600);
  fingerReady = finger.verifyPassword();
  Serial.println(fingerReady ? "[Fingerprint] Sensor ready" : "[Fingerprint] Sensor NOT found");

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("[WiFi] Connecting");
  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); }
  Serial.println("\n[WiFi] Connected! IP: " + WiFi.localIP().toString());

  // Real time for log timestamps (UTC).
  configTime(0, 0, "pool.ntp.org", "time.nist.gov");

  Serial.println("[Firebase] Signing in...");
  if (signIn()) Serial.println("[Firebase] Connected!");
  else          Serial.println("[Firebase] Sign-in FAILED");

  loadDeviceInfo();
  refreshSchedule();   // work out the next dose from the schedule
  heartbeat();         // announce we're online right away
  for (int i = 0; i < 3; i++) { digitalWrite(LED_PIN, HIGH); delay(120); digitalWrite(LED_PIN, LOW); delay(120); }
  Serial.println("[Ready] Waiting for commands...");
}

unsigned long lastCheck     = 0;
unsigned long lastSignIn    = 0;
unsigned long lastHeartbeat = 0;
void loop() {
  unsigned long now = millis();

  // Re-sign-in every 50 min so the Firebase ID token never expires (tokens die after 1 h).
  if (lastSignIn == 0 || now - lastSignIn > 50UL * 60UL * 1000UL) {
    lastSignIn = now;
    if (signIn()) Serial.println("[Firebase] Token refreshed");
    else          Serial.println("[Firebase] Token refresh FAILED");
  }

  // Heartbeat every 30 s so the app shows the device as online.
  if (idToken.length() > 10 && (lastHeartbeat == 0 || now - lastHeartbeat > 30000)) {
    lastHeartbeat = now;
    heartbeat();
  }

  // Poll Firebase commands every 500 ms
  if (now - lastCheck > 500) {
    lastCheck = now;
    if (idToken.length() > 10) {
      checkDispense();
      checkEnroll();
    }
  }

  // Re-read device/info every 60 s (current carousel position)
  if (idToken.length() > 10 && (lastInfoFetch == 0 || now - lastInfoFetch > 60000)) {
    lastInfoFetch = now;
    loadDeviceInfo();
  }

  // Re-check the schedule every 30 s: updates the countdown and fires auto-dispense when due
  if (idToken.length() > 10 && (lastSchedFetch == 0 || now - lastSchedFetch > 15000)) {
    lastSchedFetch = now;
    refreshSchedule();
  }

  // Refresh display every second
  if (now - lastDisplayTick >= 1000) {
    lastDisplayTick = now;
    updateDisplay();
  }
}
