/*
 * EasyPills — LED Blink Test (Firebase / cloud)
 *
 * The simplest possible proof of the whole system:
 *   Tap "Dispense" in the app  →  command lands in Firebase  →
 *   this ESP32 sees it and blinks the onboard LED.
 *
 * It uses the SAME cloud path the real device will use. Once this blinks,
 * the app ↔ Firebase ↔ ESP32 pipeline is proven on real hardware, and the
 * only thing left is to replace "blink LED" with "spin the motor".
 *
 * No extra libraries needed — only WiFi/WiFiClientSecure/HTTPClient, which
 * ship with the ESP32 board package.
 *
 * HOW TO USE:
 *   1. Open this file in Arduino IDE (Board: "ESP32 Dev Module", Port: COMx)
 *   2. Make sure the WiFi name/password below match the network you're on
 *   3. Upload (hold BOOT if it sticks at "Connecting...")
 *   4. Open Serial Monitor at 115200 baud — watch it connect
 *   5. In the app (logged into the SAME account below), tap Dispense
 *   6. The blue onboard LED blinks. 🎉
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>

// ===================== FILL THESE IN =====================
const char* WIFI_SSID     = "sdsu-instructor";
const char* WIFI_PASSWORD = "sdsu@teach@11";

// Firebase project (already correct — leave as is)
const char* FIREBASE_API_KEY    = "AIzaSyAhCfj3OvR_w3YpjHcWYwWMA8zWyF2_Ses";
const char* FIREBASE_PROJECT_ID = "easy-pills-11bbb";

// The account the device logs into — MUST match the account you use on the phone
const char* PATIENT_EMAIL    = "yousefmaher846@gmail.com";
const char* PATIENT_PASSWORD = "123456";
const char* PATIENT_UID      = "XxIBeZKdVsazuPW3K8FXATBUU4h2";
// =========================================================

#define LED_PIN 2          // onboard blue LED on most ESP32 dev boards

String idToken = "";

// Tiny helper: pull "key":"value" out of a JSON string.
String extractJson(const String& json, const String& key) {
  String needle = "\"" + key + "\"";
  int k = json.indexOf(needle);
  if (k < 0) return "";
  int c  = json.indexOf(':', k);
  int q1 = json.indexOf('"', c);
  int q2 = json.indexOf('"', q1 + 1);
  if (q1 < 0 || q2 < 0) return "";
  return json.substring(q1 + 1, q2);
}

// Log into Firebase with email + password → get an access token.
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
  idToken = extractJson(resp, "idToken");
  return idToken.length() > 10;
}

// The address of the dispense command document in Firestore.
String dispenseUrl() {
  return "https://firestore.googleapis.com/v1/projects/" + String(FIREBASE_PROJECT_ID) +
         "/databases/(default)/documents/users/" + String(PATIENT_UID) + "/commands/dispense";
}

// Mark the command as handled so it doesn't blink again.
void markDone() {
  WiFiClientSecure client; client.setInsecure();
  HTTPClient http;
  http.begin(client, dispenseUrl() + "?updateMask.fieldPaths=status");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", "Bearer " + idToken);
  http.sendRequest("PATCH", String("{\"fields\":{\"status\":{\"stringValue\":\"done\"}}}"));
  http.end();
}

// Check Firebase for a pending dispense command; blink if found.
void checkDispense() {
  WiFiClientSecure client; client.setInsecure();
  HTTPClient http;
  http.begin(client, dispenseUrl());
  http.addHeader("Authorization", "Bearer " + idToken);
  int code = http.GET();
  String resp = (code == 200) ? http.getString() : "";
  http.end();

  if (code != 200) return;                       // no command doc yet
  if (resp.indexOf("\"pending\"") == -1) return; // nothing pending

  Serial.println("[DISPENSE] Command received — blinking LED!");
  for (int i = 0; i < 6; i++) {
    digitalWrite(LED_PIN, HIGH); delay(150);
    digitalWrite(LED_PIN, LOW);  delay(150);
  }
  markDone();
  Serial.println("[DISPENSE] Done.");
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  // 1. WiFi
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("[WiFi] Connecting");
  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); }
  Serial.println("\n[WiFi] Connected! IP: " + WiFi.localIP().toString());

  // 2. Firebase
  Serial.println("[Firebase] Signing in...");
  if (signIn()) Serial.println("[Firebase] Connected!");
  else          Serial.println("[Firebase] Sign-in FAILED — check the email/password above.");

  // Ready signal: 3 quick blinks
  for (int i = 0; i < 3; i++) {
    digitalWrite(LED_PIN, HIGH); delay(120);
    digitalWrite(LED_PIN, LOW);  delay(120);
  }
}

unsigned long lastCheck = 0;
void loop() {
  // Check every 2 seconds (Firebase tokens last ~1 hour — fine for a test).
  if (millis() - lastCheck > 2000) {
    lastCheck = millis();
    if (idToken.length() > 10) checkDispense();
  }
}
