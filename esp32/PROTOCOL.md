# EasyPills — Firestore Protocol Contract

This is the **single source of truth** for how the mobile app and the ESP32
device communicate. They never talk to each other directly — everything goes
through Firestore documents, which act as a shared mailbox:

```
App   ──writes──▶  Firestore  ◀──reads──   ESP32      (commands: app → device)
App   ◀──reads──   Firestore  ◀──writes──  ESP32      (status + logs: device → app)
```

All documents live under a single patient: **`users/{uid}/…`** where `uid` is
the patient's Firebase Auth UID. The device authenticates with the patient's
email/password (see `esp32/easypills/config.h`) and uses its own UID.

> While hardware is unavailable, `scripts/device-sim.js` implements this exact
> contract as a stand-in. Run it with `npm run sim`. When the real board is
> ready, it implements the same documents and the simulator is retired — the
> app does not change.

---

## 1. `device/info`  (single document)

Device → App. The device owns this doc and keeps it fresh with a heartbeat.

| Field                | Type    | Written by | Meaning |
|----------------------|---------|------------|---------|
| `online`             | bool    | device     | `true` while running; set `false` on shutdown |
| `batteryLevel`       | int     | device     | 0–100 |
| `lastSeen`           | string  | device     | ISO 8601 timestamp, refreshed every ~10s |
| `currentCompartment` | string  | device     | `"C1".."C4"` — which compartment is aligned to the chute |

The device should refresh `online` + `lastSeen` on a ~10s heartbeat so the app
can show a live status. The app treats a stale `lastSeen` as offline if needed.

---

## 2. `commands/dispense`  (single document)

App → Device (the app writes the command); Device → App (the device updates the
status). The app overwrites this doc each time the user requests a dose.

| Field         | Type   | Written by | Meaning |
|---------------|--------|------------|---------|
| `compartment` | string | app        | `"C1".."C4"` to dispense from |
| `status`      | string | app/device | `"pending"` (app) → `"done"` (device) |
| `requestedAt` | string | app        | ISO timestamp; also used as a dedupe key |
| `executedAt`  | string | device     | ISO timestamp when the dose was dispensed |

**Device flow on `status == "pending"`:**
1. Read `device/info.currentCompartment` (where the carousel is now).
2. Rotate to `compartment` using the shortest path (see §6).
3. Eject one pill.
4. Decrement `inventory/{compartment}.count` by 1 (floor at 0).
5. Set `device/info.currentCompartment = compartment`.
6. Add a `logs` entry: `{ type: "dispensed", compartment, drug, timestamp }`.
7. Patch this doc: `{ status: "done", executedAt: <now> }`.

App helper: `sendDispenseCommand(userId, compartment)` in `services/db.js`.
Used by both the Home "Dispense" button and the Inventory "Dispense Now" button.

---

## 3. `commands/enroll`  (single document)  — fingerprint enrollment

App → Device → App. The fingerprint **template itself never leaves the sensor** —
it is captured and stored in the sensor's own flash at slot number `slot`.
Firestore only carries the coordination + the slot→person mapping (§5).

| Field         | Type   | Written by | Meaning |
|---------------|--------|------------|---------|
| `slot`        | int    | app        | Sensor template slot to enroll into (= `templateId`) |
| `name`        | string | app        | Person being enrolled (for display) |
| `role`        | string | app        | `"owner" \| "family" \| "caregiver"` |
| `status`      | string | app/device | `"pending"` → `"scanning"` → `"done" \| "failed"` |
| `result`      | string | device     | `"success" \| "fail" \| null` |
| `requestedAt` | string | app        | ISO timestamp; dedupe key |
| `completedAt` | string | device     | ISO timestamp when enrollment finished |

**Device flow on `status == "pending"`:**
1. Patch `{ status: "scanning" }` and put the sensor into enroll mode for `slot`.
2. Prompt the user to place their finger (twice, per the sensor's protocol).
3. On success → patch `{ status: "done", result: "success", completedAt }`.
   On failure/timeout → patch `{ status: "done", result: "fail" }` (or `status: "failed"`).

**App flow:** after sending the command it shows a "Place finger…" screen and
listens (`listenEnrollStatus`). On `result == "success"` it writes the person
record via `addFingerprintUser` (§5), then clears this doc (`cancelEnrollCommand`).

App helpers in `services/db.js`: `sendEnrollCommand`, `listenEnrollStatus`,
`cancelEnrollCommand`.

---

## 4. `inventory/{C1..C4}`  (one document per compartment)

Shared. The app creates/edits these (Inventory tab); the **device decrements
`count`** on each dispense.

| Field      | Type   | Written by | Meaning |
|------------|--------|------------|---------|
| `drug`     | string | app        | Medication name |
| `dose`     | string | app        | e.g. `"500mg"` |
| `count`    | int    | app/device | Tablets remaining; device subtracts 1 per dispense |
| `capacity` | int    | app        | Full count (for the progress bar) |
| `expiry`   | string | app        | `"YYYY-MM"` |
| `form`     | string | app        | e.g. `"tablet"` |
| `color`    | string | app        | UI accent color |

Doc IDs are exactly `C1`, `C2`, `C3`, `C4`. Missing doc = empty compartment.

---

## 5. `fingerprintUsers/{autoId}`  (collection)

App writes the person record after a successful enrollment. The device reads
this collection to map a matched template `slot` back to a person's name for
the access log.

| Field        | Type   | Written by | Meaning |
|--------------|--------|------------|---------|
| `name`       | string | app        | Person's name |
| `role`       | string | app        | `"owner" \| "family" \| "caregiver"` |
| `initials`   | string | app        | Avatar initials |
| `templateId` | int    | app        | Sensor slot this person occupies (matches §3 `slot`) |
| `color`      | string | app        | Avatar color |
| `lastAccess` | string | device     | ISO timestamp of this person's last successful auth |
| `active`     | bool   | app        | Enrollment active |

---

## 6. `logs/{autoId}`  (collection)

Device → App. Append-only event history shown on Home (Recent Activity) and
Access (Access Log).

| Field         | Type   | Meaning |
|---------------|--------|---------|
| `type`        | string | `"dispensed" \| "auth_success" \| "auth_fail" \| "missed" \| "device_online"` |
| `timestamp`   | string | ISO 8601 |
| `compartment` | string | (dispensed) `"C1".."C4"` |
| `drug`        | string | (dispensed) medication name |
| `fpUser`      | string | (auth_success) person's name |
| `templateId`  | int    | (auth_success) matched sensor slot |
| `note`        | string | free-text detail |

---

## 7. Carousel rotation math (4 slots × 90°, one direction only)

The compartments are 90° apart: `C1 = 0°, C2 = 90°, C3 = 180°, C4 = 270°`.
**The carousel motor turns in ONE direction only — it cannot reverse.** So to
reach a target slot the device always rotates FORWARD, wrapping past C4 back to
C1. The app shows a rotation preview; the device drives the motor. **Both must
use the same forward-only formula** — the app's copy lives in
`services/carousel.js` and the device must mirror it:

```c
// always forward; returns 0, 90, 180, or 270
int rotationDelta(int fromIdx, int toIdx) {   // C1=0, C2=1, C3=2, C4=3
  return ((toIdx - fromIdx + 4) % 4) * 90;
}
```

Examples: C1→C3 = 180°, C1→C4 = **270°** (wraps forward, NOT −90°),
C3→C1 = 180°, C4→C1 = 90°, C2→C2 = 0°.

Stepper steps = `degrees * STEPS_PER_DEGREE`, always in the single forward
direction. For a 28BYJ-48 in half-step mode (2048 steps/rev): 90° = 512 steps.

**Homing:** on boot the device only knows the last `currentCompartment` value
from Firestore. If the carousel may have been moved while powered off, add a
limit switch / Hall sensor at C1 and re-home on startup; otherwise trust the
stored value and expose a "Re-home to C1" action. (Future work.)

---

## Firmware follow-ups (not yet implemented — need a working board to test)

The current `esp32/easypills/easypills.ino` implements §1, §2, and §6 partially
(LED stand-in for the motor). Still to add when hardware is available:

- **`commands/enroll` handling** (§3) — sensor enroll mode + status write-back.
- **Inventory decrement** (§2 step 4) and **`currentCompartment` write** (§2 step 5).
- **Fingerprint auth loop** — match finger → look up person in `fingerprintUsers`
  → write `auth_success`/`auth_fail` log (§6).
- **Real timestamps** via NTP (`configTime`) instead of the hardcoded string.
- **Schedule-triggered dispensing** — read `schedules`, compare to NTP time.
- **WiFi provisioning** via the app's device-setup screen (BLE or SoftAP).
