// app/(tabs)/patients.jsx
import { format, parseISO } from 'date-fns';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { ScreenEnter } from '../../components/screen-enter';
import { Avatar, Badge, Card, Divider, LoadingView, StatCard } from '../../components/UI';
import { Radii, Spacing } from '../../constants/theme';
import { useColors } from '../../hooks/useColors';
import { useFmtTime } from '../../hooks/useTimeFormat';
import { useAuth } from '../../services/AuthContext';
import { getDoctorPatients, getAdherenceHistory, getDevice, getInventory, getLogs, getSchedules, addSchedule, updateSchedule, linkDoctor } from '../../services/db';
import { TimePicker } from '../../components/TimePicker';

function isToday(ds) { const d=new Date(ds),n=new Date(); return d.getDate()===n.getDate()&&d.getMonth()===n.getMonth(); }

function AdherenceDot({ taken, date }) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const isToday = date === format(new Date(), 'yyyy-MM-dd');
  return (
    <View style={[styles.adherenceDot, taken ? styles.adherenceDotTaken : styles.adherenceDotMissed, isToday && styles.adherenceDotToday]}>
      <Text style={[styles.adherenceDotText, taken ? styles.adherenceDotTextTaken : styles.adherenceDotTextMissed]}>
        {taken ? '✓' : '✗'}
      </Text>
    </View>
  );
}

export default function PatientsScreen() {
  const { user } = useAuth();
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const fmtTime = useFmtTime();
  const [patients, setPatients]     = useState([]);
  const [selected, setSelected]     = useState(null);
  const [patientData, setPatData]   = useState({});
  const [loading, setLoading]       = useState(true);
  const [adherenceData, setAdherenceData] = useState({});
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [editForm, setEditForm] = useState({ drug: '', dose: '', time: '', compartment: '' });
  const [showAddPatient, setShowAddPatient] = useState(false);
  const [patientCode, setPatientCode] = useState('');
  const [addingPatient, setAddingPatient] = useState(false);
  const [showAddDose, setShowAddDose] = useState(false);
  const [patientInventory, setPatientInventory] = useState({});
  const [addDoseForm, setAddDoseForm] = useState({ drug: '', dose: '', compartment: '', time: '08:00' });
  const [addingDose, setAddingDose] = useState(false);

  const loadPatients = useCallback(async () => {
    if (!user?.id) { setLoading(false); return; }
    try {
      const pts = await getDoctorPatients(user.id);
      setPatients(pts);
      if (pts.length > 0) {
        await loadPatient(pts[0]);
      }
    } catch (error) {
      console.error('Error loading patients:', error);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  async function loadPatient(p) {
    setSelected(p);
    if (!patientData[p.id]) {
      try {
        const [logs, scheds, device, adherence] = await Promise.all([
          getLogs(p.id),
          getSchedules(p.id),
          getDevice(p.id),
          getAdherenceHistory(p.id, 7)
        ]);
        setPatData(prev => ({ ...prev, [p.id]: { logs, scheds, device } }));
        setAdherenceData(prev => ({ ...prev, [p.id]: adherence }));
      } catch (error) {
        console.error('Error loading patient data:', error);
      }
    }
  }

  async function handleEditSchedule(schedule) {
    setEditingSchedule(schedule);
    setEditForm({
      drug: schedule.drug,
      dose: schedule.dose,
      time: schedule.time,
      compartment: schedule.compartment
    });
    setShowEditModal(true);
  }

  async function handleSaveSchedule() {
    if (!editingSchedule) return;
    try {
      await updateSchedule(selected.id, editingSchedule.id, editForm);
      Alert.alert('Success', 'Schedule updated successfully!');
      setShowEditModal(false);
      const scheds = await getSchedules(selected.id);
      setPatData(prev => ({ ...prev, [selected.id]: { ...prev[selected.id], scheds } }));
    } catch (error) {
      Alert.alert('Error', 'Failed to update schedule');
    }
  }

  async function handleAddPatient() {
    if (!patientCode.trim()) {
      Alert.alert('Error', 'Please enter a Patient ID.');
      return;
    }
    setAddingPatient(true);
    try {
      await linkDoctor(patientCode.trim(), user.id);
      setPatientCode('');
      setShowAddPatient(false);
      Alert.alert('Success', 'Patient added successfully!');
      loadPatients();
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setAddingPatient(false);
    }
  }

  async function handleOpenAddDose() {
    setAddDoseForm({ drug: '', dose: '', compartment: '', time: '08:00' });
    const inv = await getInventory(selected.id).catch(() => ({}));
    setPatientInventory(inv);
    setShowAddDose(true);
  }

  async function handleAddDose() {
    const { drug, dose, compartment, time } = addDoseForm;
    if (!drug.trim() || !dose.trim() || !compartment.trim() || !time.trim()) {
      Alert.alert('Error', 'Please fill in all fields.');
      return;
    }
    setAddingDose(true);
    try {
      await addSchedule(selected.id, { drug: drug.trim(), dose: dose.trim(), compartment: compartment.trim(), time: time.trim(), setBy: user.id });
      setShowAddDose(false);
      const scheds = await getSchedules(selected.id);
      setPatData(prev => ({ ...prev, [selected.id]: { ...prev[selected.id], scheds } }));
      Alert.alert('Success', 'Dose added to schedule.');
    } catch (e) {
      Alert.alert('Error', 'Failed to add dose.');
    } finally {
      setAddingDose(false);
    }
  }

  function calculateAdherencePercentage(adherence) {
    if (!adherence || adherence.length === 0) return 0;
    const total = adherence.reduce((sum, day) => sum + day.total, 0);
    const taken = adherence.reduce((sum, day) => sum + day.taken, 0);
    return total > 0 ? Math.round((taken / total) * 100) : 0;
  }

  if (!user || loading) return <LoadingView />;

  const data   = selected ? patientData[selected.id] : null;
  const logs   = data?.logs || [];
  const scheds = data?.scheds || [];
  const adherence = selected ? (adherenceData[selected.id] || []) : [];
  const adherencePercentage = calculateAdherencePercentage(adherence);
  const takenToday = logs.filter(l => l.type==='dispensed' && isToday(l.timestamp)).length;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <ScreenEnter>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>My Patients</Text>
          <Text style={styles.sub}>{patients.length} patient{patients.length!==1?'s':''} under care</Text>
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={() => setShowAddPatient(true)}>
          <Text style={styles.addBtnText}>+ Add Patient</Text>
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Spacing.lg, paddingHorizontal: Spacing.lg }}>
        {patients.map(p => {
          const patientAdherence = adherenceData[p.id] || [];
          const percentage = calculateAdherencePercentage(patientAdherence);
          return (
            <TouchableOpacity key={p.id}
              style={[styles.chip, selected?.id===p.id && styles.chipActive]}
              onPress={() => loadPatient(p)}>
              <Avatar initials={p.initials||'P'} color={p.avatarColor||Colors.accent} size={30} />
              <View>
                <Text style={[styles.chipTxt, selected?.id===p.id && { color: Colors.accentDark }]}>{p.name.split(' ')[0]}</Text>
                <Text style={styles.chipSub}>{percentage}% adherence</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {selected && (
        <>
          <Card style={{ padding: Spacing.lg }}>
            <View style={{ flexDirection:'row', alignItems:'center', gap: Spacing.md }}>
              <Avatar initials={selected.initials||'P'} color={selected.avatarColor||Colors.accent} size={52} />
              <View style={{ flex:1, gap:4 }}>
                <Text style={styles.patName}>{selected.name}</Text>
                <Text style={styles.patSub}>Patient ID #{selected.id?.replace('user_','')}</Text>
                <Badge label={data?.device?.online ? 'Device Online' : 'Offline'} type={data?.device?.online ? 'taken' : 'missed'} />
              </View>
            </View>
          </Card>

          <View style={{ flexDirection:'row' }}>
            <StatCard label="Adherence this week" value={`${adherencePercentage}%`} valueColor={adherencePercentage >= 80 ? Colors.green : adherencePercentage >= 60 ? Colors.amber : Colors.red} sub="of doses taken" accentColor={adherencePercentage >= 80 ? Colors.green : Colors.amber} />
            <View style={{ width:10 }} />
            <StatCard label="Taken today" value={`${takenToday}/${scheds.length}`} valueColor={Colors.green} sub="doses" accentColor={Colors.green} />
          </View>

          {adherence.length > 0 && (
            <>
              <Text style={styles.groupLabel}>Last 7 Days Adherence</Text>
              <Card style={{ padding: Spacing.lg }}>
                <View style={styles.adherenceContainer}>
                  {adherence.map((day, index) => (
                    <View key={index} style={styles.adherenceDay}>
                      <AdherenceDot taken={day.taken > 0} date={day.date} />
                      <Text style={styles.adherenceDayText}>
                        {format(parseISO(day.date), 'EEE')}
                      </Text>
                      <Text style={styles.adherenceDaySub}>
                        {day.taken}/{day.total}
                      </Text>
                    </View>
                  ))}
                </View>
              </Card>
            </>
          )}

          <View style={styles.scheduleHeader}>
            <Text style={styles.groupLabel}>Active Schedule</Text>
            <TouchableOpacity style={styles.addDoseBtn} onPress={handleOpenAddDose}>
              <Text style={styles.addDoseBtnText}>+ Add Dose</Text>
            </TouchableOpacity>
          </View>
          <Card>
            {scheds.filter(s=>s.active).map((s,i,arr) => (
              <View key={s.id}>
                <TouchableOpacity style={styles.schedRow} onPress={() => handleEditSchedule(s)}>
                  <View style={[styles.dot, { backgroundColor: Colors.accent }]} />
                  <View style={{ flex:1, marginLeft:6 }}>
                    <Text style={styles.schedName}>{s.drug}</Text>
                    <Text style={styles.schedDose}>{s.dose} · {s.compartment}</Text>
                  </View>
                  <Text style={styles.schedTime}>{fmtTime(s.time)}</Text>
                  <Badge label={s.setBy===user?.id ? 'By you' : 'Patient'} type="default" />
                </TouchableOpacity>
                {i<arr.length-1 && <Divider />}
              </View>
            ))}
          </Card>

          <Text style={styles.groupLabel}>Recent Activity</Text>
          <Card>
            {logs.slice(0,6).map((log,i) => {
              const ok = log.type==='dispensed';
              return (
                <View key={log.id}>
                  <View style={styles.logRow}>
                    <View style={[styles.logDot, { backgroundColor: ok?Colors.greenBg:Colors.redBg }]}>
                      <Text style={{ fontSize:10, color: ok?Colors.green:Colors.red }}>{ok?'✓':'✗'}</Text>
                    </View>
                    <View style={{ flex:1 }}>
                      <Text style={styles.logTitle}>{ok ? `${log.drug} taken` : log.type==='missed' ? `${log.drug} MISSED` : log.type}</Text>
                      <Text style={styles.logSub}>{format(parseISO(log.timestamp),'MMM d, h:mm a')}</Text>
                    </View>
                    <Badge label={log.type} type={ok?'taken':'missed'} />
                  </View>
                  {i<5 && <Divider />}
                </View>
              );
            })}
          </Card>
        </>
      )}

      </ScreenEnter>
      {/* Add Patient Modal */}
      <Modal
        visible={showAddPatient}
        transparent
        animationType="fade"
        onRequestClose={() => { setShowAddPatient(false); setPatientCode(''); }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add Patient</Text>
            <Text style={styles.modalSub}>Ask the patient to share their Patient ID from their Profile tab</Text>
            <View style={styles.field}>
              <Text style={styles.label}>PATIENT ID</Text>
              <TextInput
                style={styles.input}
                value={patientCode}
                onChangeText={setPatientCode}
                placeholder="Paste patient's ID here"
                placeholderTextColor={Colors.textSubtle}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.cancelBtn]}
                onPress={() => { setShowAddPatient(false); setPatientCode(''); }}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.saveBtn, addingPatient && { opacity: 0.6 }]}
                onPress={handleAddPatient}
                disabled={addingPatient}
              >
                <Text style={styles.saveBtnText}>{addingPatient ? 'Adding…' : 'Add'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Dose Modal */}
      <Modal visible={showAddDose} animationType="slide" presentationStyle="pageSheet"
        onRequestClose={() => setShowAddDose(false)}>
        <View style={styles.sheetRoot}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>Add Dose for {selected?.name?.split(' ')[0]}</Text>
            <TouchableOpacity onPress={() => setShowAddDose(false)}>
              <Text style={styles.sheetClose}>✕</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={{ flex: 1, padding: Spacing.xl }}>

            {Object.keys(patientInventory).length > 0 && (
              <View style={styles.field}>
                <Text style={styles.label}>FILL FROM INVENTORY</Text>
                <View style={{ gap: 8 }}>
                  {Object.entries(patientInventory).map(([slot, med]) => (
                    <TouchableOpacity key={slot} style={styles.slotOption}
                      onPress={() => setAddDoseForm(f => ({ ...f, drug: med.drug, dose: med.dose, compartment: slot }))}>
                      <View style={styles.slotBadge}>
                        <Text style={styles.slotBadgeText}>{slot}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.slotName}>{med.drug}</Text>
                        <Text style={styles.slotDose}>{med.dose}</Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            <View style={styles.field}>
              <Text style={styles.label}>MEDICATION NAME</Text>
              <TextInput style={styles.input} value={addDoseForm.drug}
                onChangeText={v => setAddDoseForm(f => ({ ...f, drug: v }))}
                placeholder="e.g., Metformin" placeholderTextColor={Colors.textSubtle} />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>DOSE</Text>
              <TextInput style={styles.input} value={addDoseForm.dose}
                onChangeText={v => setAddDoseForm(f => ({ ...f, dose: v }))}
                placeholder="e.g., 500mg" placeholderTextColor={Colors.textSubtle} />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>COMPARTMENT</Text>
              <TextInput style={styles.input} value={addDoseForm.compartment}
                onChangeText={v => setAddDoseForm(f => ({ ...f, compartment: v }))}
                placeholder="e.g., C1" placeholderTextColor={Colors.textSubtle} autoCapitalize="characters" />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>TIME</Text>
              <TimePicker value={addDoseForm.time} onChange={v => setAddDoseForm(f => ({ ...f, time: v }))} />
            </View>
          </ScrollView>
          <View style={styles.sheetFoot}>
            <TouchableOpacity style={[styles.modalBtn, styles.cancelBtn, { flex: 1 }]}
              onPress={() => setShowAddDose(false)}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
            <View style={{ width: 10 }} />
            <TouchableOpacity style={[styles.modalBtn, styles.saveBtn, { flex: 2 }, addingDose && { opacity: 0.6 }]}
              onPress={handleAddDose} disabled={addingDose}>
              <Text style={styles.saveBtnText}>{addingDose ? 'Adding…' : 'Add Dose'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Edit Schedule Modal */}
      <Modal
        visible={showEditModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEditModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Edit Schedule</Text>

            <View style={styles.field}>
              <Text style={styles.label}>MEDICATION</Text>
              <TextInput
                style={styles.input}
                value={editForm.drug}
                onChangeText={(text) => setEditForm(prev => ({ ...prev, drug: text }))}
                placeholder="Medication name"
                placeholderTextColor={Colors.textSubtle}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>DOSE</Text>
              <TextInput
                style={styles.input}
                value={editForm.dose}
                onChangeText={(text) => setEditForm(prev => ({ ...prev, dose: text }))}
                placeholder="e.g., 10mg"
                placeholderTextColor={Colors.textSubtle}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>TIME</Text>
              <TextInput
                style={styles.input}
                value={editForm.time}
                onChangeText={(text) => setEditForm(prev => ({ ...prev, time: text }))}
                placeholder="e.g., 08:00"
                placeholderTextColor={Colors.textSubtle}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>COMPARTMENT</Text>
              <TextInput
                style={styles.input}
                value={editForm.compartment}
                onChangeText={(text) => setEditForm(prev => ({ ...prev, compartment: text }))}
                placeholder="e.g., C1"
                placeholderTextColor={Colors.textSubtle}
              />
            </View>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.cancelBtn]}
                onPress={() => setShowEditModal(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.saveBtn]}
                onPress={handleSaveSchedule}
              >
                <Text style={styles.saveBtnText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function makeStyles(C) {
  return StyleSheet.create({
    root:      { flex:1, backgroundColor: C.bg },
    content:   { padding: Spacing.lg, paddingBottom: 90, gap: Spacing.md },
    header:    { paddingTop: Spacing.xl, flexDirection: 'row', alignItems: 'flex-end' },
    title:     { fontSize: 28, fontWeight:'300', color: C.text },
    sub:       { fontSize: 13, color: C.textMuted, marginTop: 2 },
    addBtn:    { backgroundColor: C.accent, borderRadius: Radii.full, paddingHorizontal: 14, paddingVertical: 8, marginBottom: 4 },
    addBtnText:{ fontSize: 13, fontWeight: '600', color: '#fff' },
    modalSub:  { fontSize: 13, color: C.textMuted, marginBottom: Spacing.lg, textAlign: 'center' },
    chip:      { flexDirection:'row', alignItems:'center', gap:8, paddingHorizontal:14, paddingVertical:10, borderRadius: Radii.full, borderWidth:1, borderColor: C.border, backgroundColor: C.bgCard, marginRight:8 },
    chipActive:{ borderColor: C.accent, backgroundColor: C.accentLight },
    chipTxt:   { fontSize:13, fontWeight:'500', color: C.textMuted },
    chipSub:   { fontSize:10, color: C.textSubtle },
    patName:   { fontSize:20, fontWeight:'300', color: C.text },
    patSub:    { fontSize:12, color: C.textMuted },
    groupLabel:{ fontSize:11, fontWeight:'500', color: C.textSubtle, textTransform:'uppercase', letterSpacing:0.6 },
    scheduleHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Spacing.sm, marginBottom: Spacing.sm },
    addDoseBtn:  { backgroundColor: C.accent, borderRadius: Radii.full, paddingHorizontal: 12, paddingVertical: 5 },
    addDoseBtnText: { fontSize: 12, fontWeight: '600', color: '#fff' },
    sheetRoot:  { flex: 1, backgroundColor: C.bg },
    sheetHead:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: Spacing.xl, borderBottomWidth: 1, borderBottomColor: C.border },
    sheetTitle: { fontSize: 20, fontWeight: '300', color: C.text },
    sheetClose: { fontSize: 18, color: C.textMuted },
    sheetFoot:  { flexDirection: 'row', padding: Spacing.xl, borderTopWidth: 1, borderTopColor: C.border },
    slotOption:  { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: Radii.sm, borderWidth: 1, borderColor: C.border, backgroundColor: C.bgCard },
    slotBadge:   { width: 34, height: 34, borderRadius: Radii.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bgAlt },
    slotBadgeText: { fontSize: 12, fontWeight: '600', color: C.textSubtle },
    slotName:    { fontSize: 13, fontWeight: '500', color: C.text },
    slotDose:    { fontSize: 11, color: C.textMuted },
    schedRow:  { flexDirection:'row', alignItems:'center', paddingVertical: 14, paddingHorizontal: Spacing.lg, gap: Spacing.sm },
    dot:       { width:8, height:8, borderRadius:4 },
    schedName: { fontSize:13, fontWeight:'500', color: C.text },
    schedDose: { fontSize:11, color: C.textMuted },
    schedTime: { fontSize:12, fontWeight:'500', color: C.accent, marginRight:6 },
    logRow:    { flexDirection:'row', alignItems:'center', paddingVertical: 14, paddingHorizontal: Spacing.lg, gap: Spacing.md },
    logDot:    { width:28, height:28, borderRadius:14, alignItems:'center', justifyContent:'center' },
    logTitle:  { fontSize:12, fontWeight:'500', color: C.text },
    logSub:    { fontSize:11, color: C.textMuted },

    adherenceContainer: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: Spacing.md },
    adherenceDay: { alignItems: 'center', gap: 4 },
    adherenceDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    adherenceDotTaken: { backgroundColor: C.greenBg },
    adherenceDotMissed: { backgroundColor: C.redBg },
    adherenceDotToday: { borderWidth: 2, borderColor: C.accent },
    adherenceDotText: { fontSize: 10, fontWeight: '600' },
    adherenceDotTextTaken: { color: C.green },
    adherenceDotTextMissed: { color: C.red },
    adherenceDayText: { fontSize: 10, color: C.textMuted, textAlign: 'center' },
    adherenceDaySub: { fontSize: 9, color: C.textSubtle, textAlign: 'center' },

    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
    modalContent: { backgroundColor: C.bgCard, borderRadius: Radii.xl, padding: Spacing.xl, width: '100%', maxWidth: 400 },
    modalTitle: { fontSize: 20, fontWeight: '300', color: C.text, marginBottom: Spacing.lg, textAlign: 'center' },
    field: { marginBottom: Spacing.md },
    label: { fontSize: 11, fontWeight: '500', color: C.textMuted, marginBottom: 6, letterSpacing: 0.4 },
    input: { backgroundColor: C.bg, borderRadius: Radii.sm, borderWidth: 1, borderColor: C.border, paddingHorizontal: Spacing.md, paddingVertical: 12, fontSize: 15, color: C.text },
    modalButtons: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.lg },
    modalBtn: { flex: 1, borderRadius: Radii.sm, paddingVertical: 12, alignItems: 'center' },
    cancelBtn: { backgroundColor: C.bg, borderWidth: 1, borderColor: C.border },
    cancelBtnText: { fontSize: 15, fontWeight: '500', color: C.text },
    saveBtn: { backgroundColor: C.accent },
    saveBtnText: { fontSize: 15, fontWeight: '600', color: '#fff' },
  });
}
