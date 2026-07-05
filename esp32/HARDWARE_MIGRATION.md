# EasyPills — Demo → Hardware Migration Guide

**Purpose.** This document is the complete context for switching the project
from the current software-only demo (app + Firebase + a Node simulator) to a
fully functioning device (app + Firebase + a real ESP32 driving a motor,
fingerprint sensor, and battery monitor).

It is written so a future session (or a teammate) can pick it up cold. It covers:
1. What exists today and how the demo works
2. The architecture and why nothing on the app side has to change
3. Exactly what the simulator does — because **the simulator is the reference
   implementation the firmware must replicate**
4. The hardware bill of materials and wiring (pin map)
5. A function-by-function firmware build-out plan
6. The cutover procedure and a test checklist
7. Known pitfalls

> **Related files**
> - `esp32/PROTOCOL.md` — the Firestore document contract (the API between app and device)
> - `scripts/device-sim.js` — the virtual device (reference behavior)
> - `esp32/easypills/easypills.ino` — current firmware skeleton (REST-based)
> - `esp32/easypills/config.h` — WiFi + Firebase + patient credentials
> - `services/carousel.js` — rotation math the firmware must mirror
> - `services/db.js` — app-side Firestore helpers (what the app writes/reads)

---

## 1. Current state (what we have right now)

### Software, all working and verified
- **Mobile app** (Expo / React Native) — patient + doctor flows. Patient screens:
  Home, Inventory, Schedule, Access (fingerprint), Profile. Pushed to EAS
  preview so it runs on a phone.
- **Firebase** — Auth (email/password) + Firestore. Project `easy-pills-11bbb`.
- **Node simulator** (`scripts/device-sim.js`) — a stand-in for the ESP32 that
  speaks the real Firestore contract. Run with `npm run sim`.
- **Firmware skeleton** (`esp32/easypills/easypills.ino`) — connects to WiFi,
  authenticates to Firebase over REST, marks the device online, polls for
  dispense commands, and blinks the onboard LED as a placeholder for the motor.
  It does **not** yet decrement inventory, track carousel position, handle
  fingerprint enrollment/auth, or drive real hardware.

### Hardware
- One USB-C ESP32-WROOM-32 dev board was bought but is **dead on arrival**
  (CP2102 USB-serial enumerates, but the ESP32 chip produces zero serial output
  on any cable/port/reset — confirmed via 7 independent tests). A replacement is
  needed. A teammate is building the mechanical side (motor + carousel) on a
  separate ESP32.

### The key idea
The app and device never talk directly. **Firestore is a shared mailbox.** The
app writes "command" documents and reads "status/log" documents; the device does
the opposite. Because of this, **the device is completely swappable** — a Node
script today, a real ESP32 tomorrow — as long as both honor `PROTOCOL.md`.

```
        ┌──────────┐   writes commands    ┌────────────┐   reads commands   ┌─────────────────┐
        │   App     │ ───────────────────▶ │  Firestore  │ ◀───────────────── │  Device          │
        │ (phone)   │ ◀─────────────────── │  (cloud)    │ ───────────────────▶│ sim today /      │
        └──────────┘   reads status/logs   └────────────┘   writes status     │ ESP32 tomorrow   │
                                                                               └─────────────────┘
```

---

## 2. How the demo works today (end-to-end)

1. `npm run sim` starts the virtual device. It signs into Firebase **as the
   patient** (same credentials the ESP32 uses, from `config.h`) and writes
   `users/{uid}/device/info` with `online: true`, battery, and `currentCompartment`.
2. The app shows the device as online (green chip on Home, battery stat,
   "Aligned: Cx").
3. User taps **Dispense** (Home) or **Dispense** on a compartment (Inventory).
   The app writes `users/{uid}/commands/dispense = { compartment, status:"pending", … }`.
4. The simulator's Firestore listener fires, sees `pending`, and:
   - computes the carousel rotation (shortest path),
   - waits (fake motor travel),
   - decrements `inventory/{compartment}.count`,
   - updates `device/info.currentCompartment`,
   - appends a `logs` entry `{ type:"dispensed", … }`,
   - patches the command to `status:"done"`.
5. The app re-reads on pull-to-refresh and shows the updated count + a new
   "dispensed" entry in Recent Activity.
6. **Fingerprint enrollment**: the app writes `commands/enroll`, shows a "Place
   finger…" screen, and listens. The simulator fakes a 3-second scan and patches
   `result:"success"`; the app then writes the person record to `fingerprintUsers`.
7. **Fingerprint auth** (demo): pressing `f` in the simulator terminal writes an
   `auth_success` log, which appears in the app's Access log.

**This entire flow has been verified.** The migration task is to make a real
ESP32 do steps 4, 6, and 7 with physical hardware instead of `console.log` and
timers.

---

## 3. The simulator is the firmware spec

`scripts/device-sim.js` is intentionally written to mirror exactly what the
firmware must do. For each simulated action there is a real-hardware equivalent:

| Simulator (`device-sim.js`)                          | Real ESP32 firmware must do instead                          |
|------------------------------------------------------|--------------------------------------------------------------|
| `ensureDeviceInfo()` writes online/battery/aligned   | Same Firestore write on boot (already in `.ino`, add `currentCompartment` + real battery) |
| `heartbeat()` every 10s                              | Same (already in `.ino`)                                     |
| `rotationDelta(from,to)`                             | Same formula → convert degrees to **stepper steps**, drive motor |
| `await sleep(1500)` (fake motor)                     | Actually rotate the stepper and wait for it to finish        |
| decrement `inventory/{c}.count`                      | Same Firestore write after a successful eject                |
| set `device/info.currentCompartment`                 | Same Firestore write after rotation                          |
| add `logs` dispensed entry                           | Same Firestore write (use **real NTP timestamp**)            |
| patch `commands/dispense.status="done"`              | Same                                                         |
| `handleEnroll()` fakes a 3s scan → success           | Put fingerprint sensor in enroll mode, capture template, report result |
| key `f` → `auth_success` log                         | Continuous match loop: finger on sensor → match → write log  |
| `battery = 100` constant                             | Read battery voltage via ADC → percentage                    |

**Rule of thumb:** if you want to know what the firmware should write to
Firestore in any situation, read the corresponding function in `device-sim.js`.
The document shapes are authoritative in `PROTOCOL.md`.

---

## 4. Hardware bill of materials & wiring

> **Circuit diagram needed here.** The pin map below is a *recommended default*
> using safe ESP32 GPIOs. If you provide the actual circuit diagram / the
> teammate's wiring, replace this section with the real pin assignments — the
> firmware `#define`s must match the physical wiring exactly.

### Components (typical build)
| Part | Purpose | Interface |
|------|---------|-----------|
| ESP32-WROOM-32 dev board (USB-C) | Brains + WiFi | — |
| 28BYJ-48 stepper + ULN2003 driver | Rotate the 4-slot carousel | 4 digital GPIO |
| SG90 / MG90S micro servo | Eject one pill at the chute | 1 PWM GPIO |
| AS608 or R503 fingerprint sensor | Enroll + authenticate | UART (Serial2) |
| Microswitch or Hall sensor (optional) | Home the carousel to C1 on boot | 1 input GPIO |
| Resistor divider (2× 100kΩ) to a battery node | Battery % via ADC | 1 ADC GPIO |
| External 5V supply (≥1A) | Power motor + servo | — |
| Onboard LED (GPIO2) | Status / debug blink | — |

### Recommended pin map (edit to match the real diagram)
| ESP32 pin | Connects to | Notes |
|-----------|-------------|-------|
| GPIO14, 27, 26, 25 | ULN2003 IN1–IN4 | Stepper coil sequence |
| GPIO13 | Servo signal (orange) | PWM via `ESP32Servo` |
| GPIO16 (RX2) | Fingerprint TX | `Serial2` |
| GPIO17 (TX2) | Fingerprint RX | `Serial2` |
| GPIO34 | Limit/home switch | **Input-only**, add external 10kΩ pull-up |
| GPIO35 | Battery divider midpoint | **Input-only ADC** |
| GPIO2 | Onboard LED | Status |
| 5V / VIN | ULN2003 V+, servo V+ | From the **external** 5V supply, not USB |
| 3V3 | Fingerprint VCC | 50mA, fine on 3V3 |
| GND | **ALL** grounds (ESP32, driver, servo, supply, sensor) | Common ground is mandatory |

### Power rule (the #1 cause of flaky behavior)
Do **not** run the stepper and servo off the ESP32's 3V3/5V pin. Use a separate
5V supply for the motors, and tie every ground together (ESP32 GND + supply GND
+ motor/servo/sensor GND). Otherwise the board browns out and resets randomly.

### Avoid these pins
GPIO6–11 (flash, will brick), GPIO0/2/12/15 (strapping — don't hold them at the
wrong level on boot), GPIO1/3 (USB serial). GPIO34/35/36/39 are input-only and
have no internal pull-ups.

---

## 5. Firmware build-out plan (function by function)

Start from the existing `esp32/easypills/easypills.ino`. It already has WiFi +
REST auth + online heartbeat + dispense polling + LED. Add the following. Each
item references the simulator function and the `PROTOCOL.md` section it implements.

### 5.1 Libraries to add (Arduino IDE → Manage Libraries)
- `AccelStepper` (or `Stepper`) — carousel motor
- `ESP32Servo` — pill ejector
- `Adafruit Fingerprint Sensor Library` — AS608/R503 over `Serial2`
- (built-in) `time.h` — NTP timestamps

### 5.2 Real time via NTP — replaces the hardcoded `getTimestamp()`
In `setup()` after WiFi connects:
```c
configTime(0, 0, "pool.ntp.org", "time.nist.gov");   // UTC
```
Then implement `getTimestamp()` with `time(nullptr)` + `gmtime` formatted as
ISO 8601 (`YYYY-MM-DDThh:mm:ssZ`). Every `logs` write should use this.
Mirrors: `now()` in the simulator. Protocol: all timestamp fields.

### 5.3 Carousel rotation — new `rotateTo(targetSlot)`
**The carousel turns ONE direction only — it cannot reverse.** Always rotate
forward and wrap around (C1→C4 is 270° forward, not −90° back).
- Read current position from `device/info.currentCompartment` (cache it in a
  global after the first read; update it after every rotation).
- Use the **same** forward-only math as `services/carousel.js`:
  ```c
  int rotationDelta(int fromIdx, int toIdx) {     // C1=0..C4=3
    return ((toIdx - fromIdx + 4) % 4) * 90;      // always forward, 0..270
  }
  ```
- Convert degrees → steps. 28BYJ-48 half-step = 2048 steps/rev → `90° = 512 steps`.
  `steps = (degrees / 90) * 512`, always in the single forward direction.
- Drive the stepper, block until done.
Mirrors: `rotationDelta` + the `sleep(1500)` motor stand-in. Protocol §2 step 2, §7.

### 5.4 Pill ejection — new `ejectPill()`
Sweep the servo to push one tablet out, then return. Tune angles to the mechanism.
Mirrors: the "Ejecting pill" log line. Protocol §2 step 3.

### 5.5 Upgrade `checkDispenseCommand()` to the full flow
The current version blinks the LED and logs. Replace the body so that on a
`pending` command it does, in order (matching `handleDispense()` in the sim):
1. `rotateTo(compartment)`
2. `ejectPill()`
3. Read `inventory/{compartment}`, `count = max(0, count-1)`, PATCH it.
4. PATCH `device/info.currentCompartment = compartment`.
5. POST a `logs` doc `{ type:"dispensed", compartment, drug, timestamp }`.
6. PATCH `commands/dispense { status:"done", executedAt }`.
Protocol §2.

### 5.6 Fingerprint enrollment — new `checkEnrollCommand()` (poll `commands/enroll`)
Add a second polled document. On `status=="pending"` (mirrors `handleEnroll()`):
1. PATCH `{ status:"scanning" }`.
2. Run the Adafruit enroll routine into slot `slot` (two finger placements).
3. On success → PATCH `{ status:"done", result:"success", completedAt }`.
   On failure → PATCH `{ status:"done", result:"fail" }`.
The app writes the `fingerprintUsers` record itself on success — the device does
**not** need to. Protocol §3.

### 5.7 Fingerprint authentication loop — new, runs every loop iteration
This has no command; it's continuous (mirrors the `f` key, but real):
1. If a finger is present, run `finger.fingerFastSearch()`.
2. On match → you get a template `id`. Look up the person: GET
   `fingerprintUsers` where `templateId == id` (or cache the mapping in memory,
   refreshed periodically) to resolve the name.
3. POST `logs { type:"auth_success", fpUser:name, templateId:id, timestamp }`
   and PATCH that person's `lastAccess`.
4. On no-match → POST `logs { type:"auth_fail", timestamp }`.
5. (Optional product behavior) On a successful owner/caregiver auth, auto-dispense
   the next due dose.
Protocol §5, §6.

### 5.8 Battery monitor — replace the constant `100`
Read `analogRead(35)`, convert through the divider ratio to a voltage, map to a
percentage for your battery chemistry, and use it in the online heartbeat.
Mirrors: `battery` in the sim. Protocol §1.

### 5.9 Homing on boot (optional but recommended)
The device only knows the last `currentCompartment` from Firestore. If the
carousel can be turned while powered off, add the limit switch (GPIO34): on boot,
rotate slowly until it triggers, declare that position C1, and write
`currentCompartment:"C1"`. Otherwise trust the stored value and add a "Re-home"
command later. Protocol §7 (Homing).

---

## 6. Cutover procedure (demo → real device)

1. **Get a working ESP32** (replace the DOA board). Confirm it flashes: it should
   print boot logs on the serial monitor at 115200. (The DOA board never did.)
2. **Wire the hardware** per the real circuit diagram; update the `#define` pins
   in the firmware to match.
3. **Fill `config.h`**: WiFi SSID/password, and the patient account
   (email/password/UID) this device belongs to. For testing use the same test
   patient the simulator uses; for the real demo, use a dedicated demo patient.
4. **Build up the firmware** per section 5, ideally one block at a time:
   first NTP, then rotation, then full dispense, then enroll, then auth, then
   battery. Bench-test each before adding the next.
5. **Flash and watch the serial monitor.** Confirm: WiFi connected → Firebase
   signed in → "Device online" → `device/info` shows online/battery/aligned.
6. **Stop the simulator.** Just close `npm run sim`. **Do not run both at once**
   against the same patient UID — they will race on the command documents. (Use
   different patient accounts if you need both running.)
7. **Run the app** against that patient and repeat the section-2 flow with real
   hardware: tap Dispense → carousel rotates → pill ejects → count drops → log
   appears. Enroll a finger → place it on the sensor → confirmed. Authenticate →
   access log updates.

### What changes vs. what does NOT
- **Does NOT change:** the app, `services/db.js`, `services/carousel.js`,
  `PROTOCOL.md`, the Firestore data shapes. The phone build already on EAS
  preview will work with the real device with zero changes.
- **Changes:** only `esp32/easypills/*` (firmware) and the physical wiring.
  The simulator is simply retired (kept in the repo for future testing/CI).

---

## 7. Test checklist (parity with the verified demo)

Run each against the real device and confirm it matches the simulator's results:

- [ ] Boot: `device/info.online == true`, battery is a real %, `currentCompartment` set
- [ ] Home shows green "Online", correct battery, "Aligned: Cx"
- [ ] Dispense C1→C3: carousel rotates 180° CW, ejects one pill
- [ ] `inventory/C3.count` decremented by exactly 1
- [ ] `device/info.currentCompartment == "C3"` after
- [ ] A `dispensed` log appears with a **real** timestamp
- [ ] `commands/dispense.status == "done"`
- [ ] Enroll: app shows "Place finger…", sensor captures, app shows the new user
- [ ] Auth with an enrolled finger: `auth_success` log with the right name
- [ ] Auth with an unknown finger: `auth_fail` log
- [ ] Unplug device → app shows Offline (heartbeat stops / `online:false`)

---

## 8. Known pitfalls

- **Power/grounding.** Motor + servo need an external 5V supply with a common
  ground. Powering them from the ESP32 causes random resets. (#1 issue.)
- **Running sim + real device together** on the same patient UID → they race on
  `commands/*`. Use separate accounts or only one at a time.
- **Captive-portal / eduroam WiFi** won't work for the ESP32 (no browser, no
  enterprise auth out of the box). For a campus demo, use a phone hotspot and put
  that SSID/password in `config.h`.
- **Firestore security rules.** The device authenticates as the patient, so rules
  that allow a user to read/write their own `users/{uid}/**` already cover it.
  If rules are tightened later, make sure the device's writes (device/info,
  inventory, logs, commands status) are still permitted for that user.
- **Token expiry.** Firebase ID tokens last ~1 hour. The current firmware
  re-signs in before expiry (`tokenExpiry`); keep that when extending.
- **Clock for timestamps.** Without NTP, logs sort wrong and adherence stats
  break. Do section 5.2 early.
- **Strapping pins.** Don't wire the motor/servo to GPIO0/2/12/15 in a way that
  holds them at the wrong level during boot, or the board won't start.

---

## 9. If you provide the circuit diagram

Hand it over and a future session should:
1. Replace the pin map in §4 with the actual wiring.
2. Update the `#define` pin constants in `easypills.ino` to match.
3. Sanity-check the power topology (external 5V, common ground) against §8.
4. Adjust stepper steps/rev and servo eject angles to the real mechanism.

Everything else in this document stays the same.
