/*
 * EasyPills — Motor Rotation Firmware (28BYJ-48 stepper via ULN2003)
 *
 * What it does:
 *   Tap "Dispense" in the app  →  command lands in Firebase  →  this ESP32
 *   reads which compartment the carousel is currently on, reads the target
 *   compartment from the command, rotates the stepper FORWARD to it, then
 *   saves the new position back to Firebase and marks the command done.
 *
 * This is the next step up from blink_test.ino: instead of blinking an LED,
 * it actually turns the motor. Same cloud pipeline, real hardware action.
 *
 * ───────────────────────────────────────────────────────────────────────────
 * WIRING — 28BYJ-48 stepper + ULN2003 driver board
 *   ULN2003 IN1 → ESP32 D14 (GPIO14)
 *   ULN2003 IN2 → ESP32 D27 (GPIO27)
 *   ULN2003 IN3 → ESP32 D26 (GPIO26)
 *   ULN2003 IN4 → ESP32 D25 (GPIO25)
 *   ULN2003 (+) → 5V / VIN   (for reliability use an EXTERNAL 5V supply —
 *                             the motor can pull ~240mA)
 *   ULN2003 (–) → GND        (MUST share ground with the ESP32)
 *   The motor's white 5-pin plug goes into the ULN2003 socket.
 *
 *   If the carousel turns the WRONG way, see  [DIRECTION]  below.
 * ───────────────────────────────────────────────────────────────────────────
 *
 * No external libraries needed — only the ESP32 core (WiFi/HTTPClient).
 * The stepper is driven manually with a half-step sequence.
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>

// ===================== FILL THESE IN =====================
const char* WIFI_SSID     = "Redmi_Note_13";
const char* WIFI_PASSWORD = "12345678";

const char* FIREBASE_API_KEY    = "AIzaSyAhCfj3OvR_w3YpjHcWYwWMA8zWyF2_Ses";
const char* FIREBASE_PROJECT_ID = "easy-pills-11bbb";

const char* PATIENT_EMAIL    = "yousefmaher846@gmail.com";
const char* PATIENT_PASSWORD = "123456";
const char* PATIENT_UID      = "XxIBeZKdVsazuPW3K8FXATBUU4h2";
// =========================================================

// ── Motor pins (ULN2003 IN1..IN4) ──────────────────────────────────────────────
const int IN[4] = {14, 27, 26, 25};   // IN1=D14, IN2=D27, IN3=D26, IN4=D25
#define LED_PIN 2

// 28BYJ-48 half-step: 4096 steps per full revolution.
// 4 compartments are 90° apart → 4096 / 4 = 1024 steps per compartment.
const long STEPS_PER_REV = 4096;
const long STEPS_PER_90  = STEPS_PER_REV / 4;   // 1024
const int  STEP_DELAY_MS = 2;                   // per half-step (~2s for 90°)

// Half-step drive sequence for the 28BYJ-48 (IN1, IN2, IN3, IN4).
const int HALFSTEP[8][4] = {
  {1,0,0,0},
  {1,1,0,0},
  {0,1,0,0},
  {0,1,1,0},
  {0,0,1,0},
  {0,0,1,1},
  {0,0,0,1},
  {1,0,0,1},
};

// ── State ───────────────────────────────────────────────────────────────────
String idToken = "";
String currentCompartment = "C1";   // where the carousel is; loaded from Firebase

const char* SLOTS[4] = {"C1", "C2", "C3", "C4"};
int slotIndex(const String& s) {
  for (int i = 0; i < 4; i++) if (s == SLOTS[i]) return i;
  return 0;
}

// ── Low-level stepper control ──────────────────────────────────────────────────
void applyPhase(int phase) {
  for (int p = 0; p < 4; p++) digitalWrite(IN[p], HALFSTEP[phase][p]);
}

// Cut power to all coils — stops the motor from buzzing/heating when idle.
void releaseMotor() {
  for (int p = 0; p < 4; p++) digitalWrite(IN[p], LOW);
}

// Step the motor by `steps` half-steps. Positive = forward, negative = backward.
// [DIRECTION] If a move turns the wrong physical way, swap the 1 and 7 below.
void stepMotor(long steps) {
  static int phase = 0;
  int dir = (steps >= 0) ? 1 : 7;          // 7 == -1 mod 8 (reverse)
  long n  = (steps >= 0) ? steps : -steps;
  for (long s = 0; s < n; s++) {
    phase = (phase + dir) % 8;
    applyPhase(phase);
    delay(STEP_DELAY_MS);
  }
}

// ── Tiny JSON helper ──────────────────────────────────────────────────────────
String extractStringValueAfter(const String& json, const String& key) {
  int idx = json.indexOf("\"" + key + "\"");
  if (idx < 0) return "";
  int sv = json.indexOf("\"stringValue\"", idx);
  if (sv < 0) return "";
  int q1 = json.indexOf('"', sv + 14);
  int q2 = json.indexOf('"', q1 + 1);
  if (q1 < 0 || q2 < 0) return "";
  return json.substring(q1 + 1, q2);
}

// ── Firebase auth ──────────────────────────────────────────────────────────────
bool signIn() {
  WiFiClientSecure client; client.setInsecure();
  HTTPClient http;
  String url = "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + String(FIREBASE_API_KEY);
  http.begin(client, url);
  http.addHeader("Content-Type", "application/json");
  String body = String("{\"email\":\"") + PATIENT_EMAIL +
                "\",\"password\":\"" + PATIENT_PASSWORD + "\",\"returnSecureToken\":true}";
  int code = http.POST(body);
  String resp = http.getString();
  http.end();
  if (code != 200) { Serial.printf("[Firebase] Sign-in failed (HTTP %d)\n", code); return false; }
  // Space-tolerant parse: Firebase returns  "idToken": "..."  (note the space).
  int k = resp.indexOf("\"idToken\"");
  if (k < 0) return false;
  int c  = resp.indexOf(':', k);
  int q1 = resp.indexOf('"', c);
  int q2 = resp.indexOf('"', q1 + 1);
  if (q1 < 0 || q2 < 0) return false;
  idToken = resp.substring(q1 + 1, q2);
  return idToken.length() > 10;
}

String docUrl(const String& path) {
  return "https://firestore.googleapis.com/v1/projects/" + String(FIREBASE_PROJECT_ID) +
         "/databases/(default)/documents/users/" + String(PATIENT_UID) + "/" + path;
}

// Read device/info.currentCompartment so we know where we're starting from.
void loadCurrentCompartment() {
  WiFiClientSecure client; client.setInsecure();
  HTTPClient http;
  http.begin(client, docUrl("device/info"));
  http.addHeader("Authorization", "Bearer " + idToken);
  int code = http.GET();
  String resp = (code == 200) ? http.getString() : "";
  http.end();
  String c = extractStringValueAfter(resp, "currentCompartment");
  if (c.length() > 0) currentCompartment = c;
  Serial.println("[Carousel] Current position from server: " + currentCompartment);
}

// Save the new position back to Firebase.
void writeCurrentCompartment(const String& slot) {
  WiFiClientSecure client; client.setInsecure();
  HTTPClient http;
  http.begin(client, docUrl("device/info") + "?updateMask.fieldPaths=currentCompartment");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", "Bearer " + idToken);
  String body = String("{\"fields\":{\"currentCompartment\":{\"stringValue\":\"") + slot + "\"}}}";
  http.sendRequest("PATCH", body);
  http.end();
}

void markDispenseDone() {
  WiFiClientSecure client; client.setInsecure();
  HTTPClient http;
  http.begin(client, docUrl("commands/dispense") + "?updateMask.fieldPaths=status");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", "Bearer " + idToken);
  http.sendRequest("PATCH", String("{\"fields\":{\"status\":{\"stringValue\":\"done\"}}}"));
  http.end();
}

// ── Rotate FORWARD to a target compartment (one direction only) ────────────────
void rotateTo(const String& target) {
  int from = slotIndex(currentCompartment);
  int to   = slotIndex(target);
  int diff = to - from;            // -3..3
  if (diff >  2) diff -= 4;         // shortest path
  if (diff < -2) diff += 4;
  long steps = (long)diff * STEPS_PER_90;   // signed: sign = direction

  Serial.printf("[Carousel] %s -> %s : rotating %d deg (%ld steps)\n",
                currentCompartment.c_str(), target.c_str(), diff * 90, steps);

  digitalWrite(LED_PIN, HIGH);
  if (steps != 0) stepMotor(steps);
  releaseMotor();
  digitalWrite(LED_PIN, LOW);

  currentCompartment = target;
  writeCurrentCompartment(target);
  Serial.println("[Carousel] Now aligned at " + target);
}

// ── Poll for a pending dispense command ────────────────────────────────────────
void checkDispense() {
  WiFiClientSecure client; client.setInsecure();
  HTTPClient http;
  http.begin(client, docUrl("commands/dispense"));
  http.addHeader("Authorization", "Bearer " + idToken);
  int code = http.GET();
  String resp = (code == 200) ? http.getString() : "";
  http.end();

  if (code != 200) return;
  if (resp.indexOf("\"pending\"") == -1) return;

  String target = extractStringValueAfter(resp, "compartment");
  if (target.length() == 0) target = "C1";

  Serial.println("==========================================");
  Serial.println("[DISPENSE] Command received -> " + target);
  // Claim the command IMMEDIATELY (before the slow rotation) so a second tap
  // during the rotation isn't clobbered/lost.
  markDispenseDone();
  rotateTo(target);
  // (Pill ejection would go here later — for now we just rotate.)
  Serial.println("[DISPENSE] Done.");
  Serial.println("==========================================");
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  for (int p = 0; p < 4; p++) pinMode(IN[p], OUTPUT);
  releaseMotor();

  // WiFi
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("[WiFi] Connecting");
  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); }
  Serial.println("\n[WiFi] Connected! IP: " + WiFi.localIP().toString());

  // Firebase
  Serial.println("[Firebase] Signing in...");
  if (signIn()) Serial.println("[Firebase] Connected!");
  else { Serial.println("[Firebase] Sign-in FAILED — check credentials."); }

  // Where is the carousel right now?
  loadCurrentCompartment();

  // Ready blink
  for (int i = 0; i < 3; i++) { digitalWrite(LED_PIN, HIGH); delay(120); digitalWrite(LED_PIN, LOW); delay(120); }
  Serial.println("[Ready] Waiting for dispense commands...");
}

unsigned long lastCheck = 0;
void loop() {
  if (millis() - lastCheck > 1000) {
    lastCheck = millis();
    if (idToken.length() > 10) checkDispense();
  }
}
