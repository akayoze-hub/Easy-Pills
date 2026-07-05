// data/mock.js
// ─────────────────────────────────────────────────────────────
//  ALL fake data lives here.
//  When you add Firebase, only services/db.js changes.
//  The shape of every object here matches Firestore exactly.
// ─────────────────────────────────────────────────────────────

export const MOCK_USERS = [
  {
    id: 'user_001',
    name: 'Yousef Maher',
    email: 'yousef@example.com',
    password: '1234',
    role: 'patient',
    deviceId: 'device_4821',
    doctorId: 'user_002',
    initials: 'YM',
    avatarColor: '#C17F59',
  },
  {
    id: 'user_002',
    name: 'Dr. Salma Hassan',
    email: 'doctor@example.com',
    password: '1234',
    role: 'doctor',
    deviceId: null,
    doctorId: null,
    patientIds: ['user_001'],
    initials: 'SH',
    avatarColor: '#2E5A8A',
  },
];

export const MOCK_DEVICE = {
  id: 'device_4821',
  ownerId: 'user_001',
  online: true,
  batteryLevel: 86,
  powerSource: 'AC Mains',
  wifiSignal: -52,
  firmwareVersion: '1.2.4',
  uptimeDays: 14,
  mcuTemp: 38,
  lastSeen: new Date().toISOString(),
  compartments: {
    C1: { drug:'Lisinopril',   dose:'10mg',    form:'tablet',  count:36, capacity:50, expiry:'2026-08', color:'#C17F59' },
    C2: { drug:'Metformin',    dose:'500mg',   form:'tablet',  count:9,  capacity:50, expiry:'2026-04', color:'#2E5A8A' },
    C3: { drug:'Vitamin D3',   dose:'1000 IU', form:'capsule', count:22, capacity:50, expiry:'2026-12', color:'#4A7A52' },
    C4: { drug:'Atorvastatin', dose:'20mg',    form:'tablet',  count:42, capacity:50, expiry:'2026-11', color:'#B07820' },
    C5: null,
    C6: null,
  },
};

export const MOCK_SCHEDULES = [
  { id:'sched_001', deviceId:'device_4821', compartment:'C1', drug:'Lisinopril',   dose:'10mg',    quantity:1, time:'07:00', days:[], active:true, setBy:'user_002' },
  { id:'sched_002', deviceId:'device_4821', compartment:'C2', drug:'Metformin',    dose:'500mg',   quantity:1, time:'08:00', days:[], active:true, setBy:'user_002' },
  { id:'sched_003', deviceId:'device_4821', compartment:'C3', drug:'Vitamin D3',   dose:'1000 IU', quantity:1, time:'12:00', days:[], active:true, setBy:'user_001' },
  { id:'sched_004', deviceId:'device_4821', compartment:'C2', drug:'Metformin',    dose:'500mg',   quantity:1, time:'14:30', days:[], active:true, setBy:'user_002' },
  { id:'sched_005', deviceId:'device_4821', compartment:'C4', drug:'Atorvastatin', dose:'20mg',    quantity:1, time:'21:00', days:[], active:true, setBy:'user_002' },
];

function daysAgo(n, h, m) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

export const MOCK_LOGS = [
  { id:'log_001', deviceId:'device_4821', type:'dispensed', drug:'Vitamin D3',   dose:'1000 IU', compartment:'C3', fpUser:'Yousef M.',  timestamp:daysAgo(0,12,2),  scheduleId:'sched_003' },
  { id:'log_002', deviceId:'device_4821', type:'dispensed', drug:'Metformin',    dose:'500mg',   compartment:'C2', fpUser:'Yousef M.',  timestamp:daysAgo(0,8,1),   scheduleId:'sched_002' },
  { id:'log_003', deviceId:'device_4821', type:'dispensed', drug:'Lisinopril',   dose:'10mg',    compartment:'C1', fpUser:'Yousef M.',  timestamp:daysAgo(0,7,3),   scheduleId:'sched_001' },
  { id:'log_004', deviceId:'device_4821', type:'dispensed', drug:'Atorvastatin', dose:'20mg',    compartment:'C4', fpUser:'Yousef M.',  timestamp:daysAgo(1,21,2),  scheduleId:'sched_005' },
  { id:'log_005', deviceId:'device_4821', type:'dispensed', drug:'Metformin',    dose:'500mg',   compartment:'C2', fpUser:'Yousef M.',  timestamp:daysAgo(1,14,28), scheduleId:'sched_004' },
  { id:'log_006', deviceId:'device_4821', type:'missed',    drug:'Metformin',    dose:'500mg',   compartment:'C2', fpUser:null,         timestamp:daysAgo(2,8,0),   scheduleId:'sched_002' },
  { id:'log_007', deviceId:'device_4821', type:'dispensed', drug:'Lisinopril',   dose:'10mg',    compartment:'C1', fpUser:'Rayan J.',   timestamp:daysAgo(2,7,5),   scheduleId:'sched_001' },
  { id:'log_008', deviceId:'device_4821', type:'auth_fail', drug:null,           dose:null,       compartment:null, fpUser:null,        timestamp:daysAgo(3,7,0),   scheduleId:null },
];

export const MOCK_FP_USERS = [
  { id:'fp_001', deviceId:'device_4821', name:'Yousef Maher',       role:'owner',     templateId:1, active:true, initials:'YM', color:'#C17F59', lastAccess:daysAgo(0,12,2) },
  { id:'fp_002', deviceId:'device_4821', name:'Rayan Jalwan',        role:'family',    templateId:2, active:true, initials:'RJ', color:'#2E5A8A', lastAccess:daysAgo(2,7,5) },
  { id:'fp_003', deviceId:'device_4821', name:'Giorgi Berikashvili', role:'caregiver', templateId:3, active:true, initials:'GB', color:'#B07820', lastAccess:daysAgo(4,8,0) },
];

// ── Adherence History Data ─────────────────────────────────────
// This data is generated dynamically in services/db.js getAdherenceHistory()
// but here's the structure for reference:
/*
[
  { date: '2026-03-15', taken: 4, total: 5 },
  { date: '2026-03-16', taken: 5, total: 5 },
  { date: '2026-03-17', taken: 3, total: 5 },
  { date: '2026-03-18', taken: 5, total: 5 },
  { date: '2026-03-19', taken: 4, total: 5 },
  { date: '2026-03-20', taken: 5, total: 5 },
  { date: '2026-03-21', taken: 2, total: 5 }, // today
]
*/
