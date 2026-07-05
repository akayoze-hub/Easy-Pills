// services/db.js
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
} from 'firebase/auth';
import {
  doc, setDoc, getDoc, updateDoc, deleteDoc,
  collection, addDoc, getDocs, query, orderBy, where, onSnapshot,
} from 'firebase/firestore';
import { auth, db as firestore } from './firebase';

// ── Auth ──────────────────────────────────────────────────────
export async function signIn(email, password) {
  const credential = await signInWithEmailAndPassword(auth, email, password);
  const snap = await getDoc(doc(firestore, 'users', credential.user.uid));
  if (!snap.exists()) throw new Error('User profile not found.');
  return { id: credential.user.uid, ...snap.data() };
}

export async function createUser(email, password, name, role) {
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  const uid = credential.user.uid;
  const profile = {
    email,
    name,
    role,
    deviceId: null,
    doctorId: null,
    initials: name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2),
    avatarColor: role === 'doctor' ? '#2E5A8A' : '#C17F59',
  };
  await setDoc(doc(firestore, 'users', uid), profile);
  return { id: uid, ...profile };
}

export async function sendPasswordReset(email) {
  await sendPasswordResetEmail(auth, email);
  return { success: true };
}

export async function signOut() {
  await firebaseSignOut(auth);
}

export async function changePassword(currentPassword, newPassword) {
  const user = auth.currentUser;
  if (!user) throw new Error('Not logged in.');
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
}

// ── Device ────────────────────────────────────────────────────
// The device sends a heartbeat (online:true + lastSeen) every 30s. If it loses
// power it can't write online:false, so we don't trust that flag literally —
// instead we treat the device as offline if its last heartbeat is stale.
const DEVICE_ONLINE_TIMEOUT_MS = 90 * 1000;

export async function getDevice(userId) {
  try {
    const snap = await getDoc(doc(firestore, 'users', userId, 'device', 'info'));
    if (!snap.exists()) return null;
    const data = snap.data();
    // Derive online from heartbeat freshness rather than the raw flag.
    const lastSeenMs = data.lastSeen ? Date.parse(data.lastSeen) : NaN;
    const fresh = !Number.isNaN(lastSeenMs) && (Date.now() - lastSeenMs) < DEVICE_ONLINE_TIMEOUT_MS;
    return { ...data, online: fresh };
  } catch (e) {
    return null;
  }
}

export async function linkDevice(userId, deviceId) {
  await updateDoc(doc(firestore, 'users', userId), { deviceId });
  return { success: true };
}

// Write the next scheduled dose time (Unix epoch seconds) to device/info so the
// TM1637 on the ESP32 can count down without parsing the whole schedules collection.
export async function setNextDoseTime(userId, unixSecs) {
  await updateDoc(doc(firestore, 'users', userId, 'device', 'info'), {
    nextDoseTime: unixSecs,
  });
}

// Send a dispense command to the ESP32.
export async function sendDispenseCommand(userId, compartment) {
  await setDoc(doc(firestore, 'users', userId, 'commands', 'dispense'), {
    compartment,
    status: 'pending',
    requestedAt: new Date().toISOString(),
    executedAt: null,
  });
  return { success: true };
}

// Listen for real-time updates to the dispense command status.
export function listenDispenseStatus(userId, callback) {
  return onSnapshot(
    doc(firestore, 'users', userId, 'commands', 'dispense'),
    (snap) => { if (snap.exists()) callback(snap.data()); }
  );
}

// ── Fingerprint enrollment commands ───────────────────────────
// The actual fingerprint template is captured and stored ON the sensor
// hardware (indexed by `slot`). The app only coordinates: it asks the device
// to enter enroll mode for a given slot, then waits for the device to report
// success/failure. Once successful, the app writes the slot→person record via
// addFingerprintUser().
export async function sendEnrollCommand(userId, { slot, name, role }) {
  await setDoc(doc(firestore, 'users', userId, 'commands', 'enroll'), {
    slot,
    name,
    role,
    status: 'pending',     // pending → scanning → done | failed
    result: null,          // 'success' | 'fail' | null
    requestedAt: new Date().toISOString(),
    completedAt: null,
  });
  return { success: true };
}

// Listen for real-time updates to the enroll command status.
export function listenEnrollStatus(userId, callback) {
  return onSnapshot(
    doc(firestore, 'users', userId, 'commands', 'enroll'),
    (snap) => { if (snap.exists()) callback(snap.data()); }
  );
}

// Clear a pending/finished enroll command (on cancel or after handling).
export async function cancelEnrollCommand(userId) {
  await deleteDoc(doc(firestore, 'users', userId, 'commands', 'enroll'));
}

// ── Schedules ─────────────────────────────────────────────────
export async function getSchedules(userId) {
  const snap = await getDocs(
    query(collection(firestore, 'users', userId, 'schedules'), orderBy('time'))
  );
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function addSchedule(userId, data) {
  const ref = await addDoc(collection(firestore, 'users', userId, 'schedules'), {
    ...data,
    active: true,
  });
  return { id: ref.id, ...data, active: true };
}

export async function updateSchedule(userId, scheduleId, updates) {
  await updateDoc(doc(firestore, 'users', userId, 'schedules', scheduleId), updates);
}

export async function deleteSchedule(userId, scheduleId) {
  await deleteDoc(doc(firestore, 'users', userId, 'schedules', scheduleId));
}

// ── Logs ──────────────────────────────────────────────────────
export async function getLogs(userId) {
  const snap = await getDocs(
    query(collection(firestore, 'users', userId, 'logs'), orderBy('timestamp', 'desc'))
  );
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function addLog(userId, data) {
  const ref = await addDoc(collection(firestore, 'users', userId, 'logs'), data);
  return { id: ref.id, ...data };
}

// ── Inventory ─────────────────────────────────────────────────
// Each compartment is a separate doc: users/{uid}/inventory/C1, C2, ...
export async function getInventory(userId) {
  const snap = await getDocs(collection(firestore, 'users', userId, 'inventory'));
  const result = {};
  snap.docs.forEach(d => { result[d.id] = d.data(); });
  return result;
}

export async function updateCompartment(userId, slot, data) {
  const ref = doc(firestore, 'users', userId, 'inventory', slot);
  if (data === null) {
    await deleteDoc(ref);
  } else {
    await setDoc(ref, data);
  }
  return data;
}

// Decrement a compartment's tablet count by one (floored at 0) after a dispense.
export async function decrementCompartmentCount(userId, slot) {
  const ref = doc(firestore, 'users', userId, 'inventory', slot);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const current = snap.data().count ?? 0;
  await updateDoc(ref, { count: Math.max(0, current - 1) });
}

// ── Fingerprint users ─────────────────────────────────────────
export async function getFingerprintUsers(userId) {
  const snap = await getDocs(collection(firestore, 'users', userId, 'fingerprintUsers'));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function addFingerprintUser(userId, data) {
  const ref = await addDoc(
    collection(firestore, 'users', userId, 'fingerprintUsers'),
    { active: true, ...data }
  );
  return { id: ref.id, active: true, ...data };
}

export async function removeFingerprintUser(userId, fpUserId) {
  await deleteDoc(doc(firestore, 'users', userId, 'fingerprintUsers', fpUserId));
}

// ── Doctor ────────────────────────────────────────────────────
export async function getDoctorPatients(doctorId) {
  const snap = await getDocs(
    query(collection(firestore, 'users'), where('doctorId', '==', doctorId))
  );
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function linkDoctor(patientId, doctorId) {
  const [patientSnap, doctorSnap] = await Promise.all([
    getDoc(doc(firestore, 'users', patientId)),
    getDoc(doc(firestore, 'users', doctorId)),
  ]);
  if (!patientSnap.exists() || patientSnap.data().role !== 'patient') {
    throw new Error('Patient not found. Check the ID and try again.');
  }
  if (!doctorSnap.exists() || doctorSnap.data().role !== 'doctor') {
    throw new Error('Doctor not found.');
  }
  await updateDoc(doc(firestore, 'users', patientId), { doctorId });
  return { success: true };
}

export async function unlinkDoctor(patientId) {
  await updateDoc(doc(firestore, 'users', patientId), { doctorId: null });
  return { success: true };
}

export async function updateUserPreference(userId, key, value) {
  await updateDoc(doc(firestore, 'users', userId), { [key]: value });
}

export async function getUserById(userId) {
  const snap = await getDoc(doc(firestore, 'users', userId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

// ── Adherence history ─────────────────────────────────────────
export async function getAdherenceHistory(userId, days = 7) {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - (days - 1));
  const startStr = startDate.toISOString().split('T')[0];

  const snap = await getDocs(
    query(
      collection(firestore, 'users', userId, 'logs'),
      where('timestamp', '>=', startStr)
    )
  );
  const allLogs = snap.docs.map(d => d.data()).filter(l => l.type !== 'auth_fail');

  const history = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    const dateStr = date.toISOString().split('T')[0];
    const dayLogs = allLogs.filter(l => l.timestamp?.startsWith(dateStr));
    history.push({
      date: dateStr,
      taken: dayLogs.filter(l => l.type === 'dispensed').length,
      total: dayLogs.length,
    });
  }
  return history;
}
