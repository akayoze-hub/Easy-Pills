/*
 * EasyPills Device Simulator — a virtual ESP32.
 *
 * Stands in for the physical pill dispenser while hardware is unavailable.
 * It signs into Firebase as the patient (exactly as the ESP32 firmware does)
 * and speaks the same Firestore "contract" documented in esp32/PROTOCOL.md:
 *
 *   • Marks the device online (device/info) with a heartbeat
 *   • Watches commands/dispense  → rotates, decrements inventory, logs, done
 *   • Watches commands/enroll    → fakes a finger scan, reports success
 *   • Keyboard controls fake fingerprint auth / battery for live demos
 *
 * When the real board arrives, it implements this same contract and you simply
 * stop running this script — nothing in the app changes.
 *
 * Run:  npm run sim
 * Env (optional, defaults to the test patient from esp32/easypills/config.h):
 *   SIM_EMAIL, SIM_PASSWORD
 */

const { initializeApp } = require('firebase/app');
const { getAuth, signInWithEmailAndPassword } = require('firebase/auth');
const {
  initializeFirestore,
  doc, getDoc, setDoc, updateDoc, addDoc, collection, getDocs, onSnapshot,
} = require('firebase/firestore');

// Same project config as services/firebase.js
const firebaseConfig = {
  apiKey: 'AIzaSyAhCfj3OvR_w3YpjHcWYwWMA8zWyF2_Ses',
  authDomain: 'easy-pills-11bbb.firebaseapp.com',
  projectId: 'easy-pills-11bbb',
  storageBucket: 'easy-pills-11bbb.firebasestorage.app',
  messagingSenderId: '50236591117',
  appId: '1:50236591117:web:900d78b2b3882176b19944',
};

const EMAIL    = process.env.SIM_EMAIL    || 'yousefmaher846@gmail.com';
const PASSWORD = process.env.SIM_PASSWORD || '123456';

const SLOTS = ['C1', 'C2', 'C3', 'C4'];

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// Headless Node works most reliably with long-polling instead of WebChannel.
const db = initializeFirestore(app, { experimentalForceLongPolling: true });

let uid = null;
let battery = 100;
let lastDispenseKey = null;   // dedupe by requestedAt
let lastEnrollKey = null;

const now = () => new Date().toISOString();
const ts  = () => new Date().toLocaleTimeString();
const log = (...a) => console.log(`[${ts()}]`, ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function userDoc(...segs) { return doc(db, 'users', uid, ...segs); }
function userCol(...segs) { return collection(db, 'users', uid, ...segs); }

// ── Rotation math (mirrors services/carousel.js) ──────────────────────────────
// Shortest path — turns either direction, never more than 180°.
function rotationDelta(from, to) {
  const f = SLOTS.indexOf(from), t = SLOTS.indexOf(to);
  if (f < 0 || t < 0) return 0;
  let diff = t - f;
  if (diff > 2) diff -= 4;
  if (diff < -2) diff += 4;
  return diff * 90;   // -180 .. 180
}

// ── Startup: mark device online ───────────────────────────────────────────────
async function ensureDeviceInfo() {
  const ref = userDoc('device', 'info');
  const snap = await getDoc(ref);
  const existing = snap.exists() ? snap.data() : {};
  await setDoc(ref, {
    online: true,
    batteryLevel: battery,
    lastSeen: now(),
    // Only initialise position if it was never set.
    currentCompartment: existing.currentCompartment || 'C1',
  }, { merge: true });
  log(`Device online. Aligned at ${existing.currentCompartment || 'C1'}, battery ${battery}%`);
}

async function heartbeat() {
  try {
    await updateDoc(userDoc('device', 'info'), { online: true, lastSeen: now() });
  } catch (e) { /* transient, ignore */ }
}

// ── Handle a dispense command ─────────────────────────────────────────────────
async function handleDispense(cmd) {
  const compartment = cmd.compartment || 'C1';
  log('==========================================');
  log(`[DISPENSE] Command received → ${compartment}`);

  // Where are we now? Compute the rotation for nice logging.
  const info = (await getDoc(userDoc('device', 'info'))).data() || {};
  const from = info.currentCompartment || 'C1';
  const deg = rotationDelta(from, compartment);
  log(`[DISPENSE] Rotating ${Math.abs(deg)}° ${deg > 0 ? 'CW' : deg < 0 ? 'CCW' : '(none)'} (${from}→${compartment})`);
  await sleep(1500); // fake motor travel

  // Decrement the compartment's pill count and grab its drug name for the log.
  let drug = '';
  try {
    const invRef = userDoc('inventory', compartment);
    const invSnap = await getDoc(invRef);
    if (invSnap.exists()) {
      const inv = invSnap.data();
      drug = inv.drug || '';
      const newCount = Math.max(0, (inv.count || 0) - 1);
      await updateDoc(invRef, { count: newCount });
      log(`[DISPENSE] ${drug} count: ${inv.count} → ${newCount}`);
    } else {
      log(`[DISPENSE] (compartment ${compartment} is empty in inventory)`);
    }
  } catch (e) { log('[DISPENSE] inventory update failed:', e.message); }

  // Update alignment, write a log, and clear the command.
  await updateDoc(userDoc('device', 'info'), { currentCompartment: compartment });
  await addDoc(userCol('logs'), {
    type: 'dispensed',
    compartment,
    drug,
    note: 'Dispensed by device',
    timestamp: now(),
  });
  await updateDoc(userDoc('commands', 'dispense'), { status: 'done', executedAt: now() });
  log('[DISPENSE] Done.');
  log('==========================================');
}

// ── Handle an enroll command ──────────────────────────────────────────────────
async function handleEnroll(cmd) {
  log(`[ENROLL] Command received → slot ${cmd.slot} for "${cmd.name}" (${cmd.role})`);
  await updateDoc(userDoc('commands', 'enroll'), { status: 'scanning' });
  log('[ENROLL] Place finger on sensor… (simulating)');
  await sleep(3000); // fake the two finger placements
  await updateDoc(userDoc('commands', 'enroll'), {
    status: 'done',
    result: 'success',
    completedAt: now(),
  });
  log(`[ENROLL] Success — template stored at slot ${cmd.slot}.`);
}

// ── Keyboard demo controls ────────────────────────────────────────────────────
async function fakeAuthSuccess() {
  const snap = await getDocs(userCol('fingerprintUsers'));
  const users = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  if (users.length === 0) { log('[AUTH] No enrolled users to authenticate.'); return; }
  const u = users[Math.floor(Math.random() * users.length)];
  await addDoc(userCol('logs'), {
    type: 'auth_success',
    fpUser: u.name,
    templateId: u.templateId,
    note: 'Fingerprint matched',
    timestamp: now(),
  });
  await updateDoc(userDoc('fingerprintUsers', u.id), { lastAccess: now() }).catch(() => {});
  log(`[AUTH] ✓ ${u.name} authenticated`);
}

async function fakeAuthFail() {
  await addDoc(userCol('logs'), { type: 'auth_fail', note: 'No match', timestamp: now() });
  log('[AUTH] ✗ Authentication failed');
}

async function dropBattery() {
  battery = Math.max(0, battery - 10);
  await updateDoc(userDoc('device', 'info'), { batteryLevel: battery });
  log(`[BATTERY] now ${battery}%`);
}

async function goOffline() {
  try { await updateDoc(userDoc('device', 'info'), { online: false, lastSeen: now() }); } catch (e) {}
  log('Device offline. Bye.');
}

function setupKeyboard() {
  if (!process.stdin.isTTY) return;
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', async (key) => {
    if (key === 'f') return fakeAuthSuccess();
    if (key === 'x') return fakeAuthFail();
    if (key === 'b') return dropBattery();
    if (key === 'q' || key === '') { // q or Ctrl-C
      await goOffline();
      process.exit(0);
    }
  });
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  log('Signing in…');
  const cred = await signInWithEmailAndPassword(auth, EMAIL, PASSWORD);
  uid = cred.user.uid;
  log(`Signed in as ${EMAIL} (uid ${uid})`);

  await ensureDeviceInfo();
  setInterval(heartbeat, 10000);

  // Watch dispense commands
  onSnapshot(userDoc('commands', 'dispense'), (snap) => {
    if (!snap.exists()) return;
    const cmd = snap.data();
    if (cmd.status === 'pending' && cmd.requestedAt !== lastDispenseKey) {
      lastDispenseKey = cmd.requestedAt;
      handleDispense(cmd).catch((e) => log('[DISPENSE] error:', e.message));
    }
  });

  // Watch enroll commands
  onSnapshot(userDoc('commands', 'enroll'), (snap) => {
    if (!snap.exists()) return;
    const cmd = snap.data();
    if (cmd.status === 'pending' && cmd.requestedAt !== lastEnrollKey) {
      lastEnrollKey = cmd.requestedAt;
      handleEnroll(cmd).catch((e) => log('[ENROLL] error:', e.message));
    }
  });

  setupKeyboard();
  log('Listening for commands. Keys: [f] auth ok  [x] auth fail  [b] battery -10%  [q] quit');
}

process.on('SIGINT', async () => { await goOffline(); process.exit(0); });

main().catch((e) => { console.error('Fatal:', e); process.exit(1); });
