// app/(tabs)/access.jsx
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Modal, TextInput, Alert, RefreshControl } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { format, parseISO } from 'date-fns';
import { useAuth } from '../../services/AuthContext';
import { useColors } from '../../hooks/useColors';
import { getFingerprintUsers, addFingerprintUser, removeFingerprintUser, getLogs, getDevice, sendEnrollCommand, listenEnrollStatus, cancelEnrollCommand } from '../../services/db';
import { Radii, Spacing } from '../../constants/theme';
import { ScreenEnter } from '../../components/screen-enter';
import { Card, Avatar, Badge, LoadingView, PrimaryButton, GhostButton, Divider } from '../../components/UI';

export default function AccessScreen() {
  const { user } = useAuth();
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const [fpUsers, setFpUsers]       = useState([]);
  const [logs, setLogs]             = useState([]);
  const [device, setDevice]         = useState(null);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdd, setShowAdd]       = useState(false);
  const userId = user?.id;

  const load = useCallback(async () => {
    if (!userId) { setLoading(false); setRefreshing(false); return; }
    const [fp, l, d] = await Promise.all([
      getFingerprintUsers(userId),
      getLogs(userId),
      getDevice(userId).catch(() => null),
    ]);
    setFpUsers(fp);
    // Show the meaningful events only: a completed dispense, or a denied attempt.
    setLogs(l.filter(x => x.type === 'dispensed' || x.type === 'auth_fail'));
    setDevice(d);
    setLoading(false); setRefreshing(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  // Map a fingerprint slot ("User #3") back to the enrolled person's name.
  const nameByTemplate = useMemo(() => {
    const m = {};
    fpUsers.forEach(u => { if (u.templateId != null) m[u.templateId] = u.name; });
    return m;
  }, [fpUsers]);
  function personName(fpUser) {
    const match = /#(\d+)/.exec(fpUser || '');
    if (match && nameByTemplate[Number(match[1])]) return nameByTemplate[Number(match[1])];
    return 'a registered user';
  }

  async function handleRemove(fp) {
    Alert.alert('Remove', `Remove ${fp.name}'s fingerprint?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => { await removeFingerprintUser(userId, fp.id); load(); } },
    ]);
  }

  if (!user || loading) return <LoadingView />;

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bg }}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={Colors.accent} />}>
        <ScreenEnter>
        <View style={styles.header}>
          <Text style={styles.title}>Access Control</Text>
        </View>

        {/* Scanner card */}
        <View style={styles.scannerCard}>
          <View style={[styles.scanRing, !device?.online && { borderColor: Colors.red + '60' }]}>
            <View style={[styles.scanInner, !device?.online && { backgroundColor: Colors.redBg }]}>
              <Ionicons name="finger-print" size={32} color={device?.online ? '#ffffff' : Colors.red} />
            </View>
          </View>
          <Text style={styles.scanLabel}>
            {device?.online ? 'Biometric Sensor Active' : 'Sensor Offline'}
          </Text>
          <Text style={styles.scanSub}>
            {device?.online
              ? 'Place finger on device to authenticate'
              : 'Connect the device to use the sensor'}
          </Text>
        </View>

        {/* Enrolled users */}
        <View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between' }}>
          <Text style={styles.groupLabel}>Enrolled Users</Text>
          <TouchableOpacity onPress={() => setShowAdd(true)}>
            <Text style={{ fontSize: 13, fontWeight:'500', color: Colors.accent }}>+ Enroll</Text>
          </TouchableOpacity>
        </View>
        <Card>
          {fpUsers.map((fp, i) => (
            <View key={fp.id}>
              <TouchableOpacity style={styles.fpRow} onLongPress={() => handleRemove(fp)} activeOpacity={0.7}>
                <Avatar initials={fp.initials} color={fp.color} size={42} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.fpName}>{fp.name}</Text>
                  <Text style={styles.fpSub}>Template #{fp.templateId} · Last: {fp.lastAccess ? format(parseISO(fp.lastAccess), 'MMM d, h:mm a') : 'Never'}</Text>
                </View>
                <Badge label={fp.role.charAt(0).toUpperCase()+fp.role.slice(1)} type="taken" />
              </TouchableOpacity>
              {i < fpUsers.length - 1 && <Divider />}
            </View>
          ))}
        </Card>

        {/* Recent log */}
        <Text style={styles.groupLabel}>Recent Activity</Text>
        <Card>
          {logs.length === 0 && (
            <View style={styles.logRow}>
              <Text style={styles.logSub}>No recent activity yet.</Text>
            </View>
          )}
          {logs.slice(0, 8).map((log, i) => {
            const ok = log.type !== 'auth_fail';
            const title = ok ? 'Medication dispensed' : 'Access denied';
            const sub   = ok ? `Verified by ${personName(log.fpUser)}` : 'Fingerprint not recognized';
            return (
              <View key={log.id}>
                <View style={styles.logRow}>
                  <View style={[styles.logDot, { backgroundColor: ok ? Colors.greenBg : Colors.redBg }]}>
                    <Text style={{ fontSize: 11, color: ok ? Colors.green : Colors.red }}>{ok ? '✓' : '✗'}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.logTitle}>{title}</Text>
                    <Text style={styles.logSub}>{sub}</Text>
                  </View>
                  <Text style={styles.logTime}>{format(parseISO(log.timestamp), 'h:mm a')}</Text>
                </View>
                {i < Math.min(7, logs.length - 1) && <Divider />}
              </View>
            );
          })}
        </Card>
        </ScreenEnter>
      </ScrollView>

      <EnrollModal visible={showAdd} nextTemplate={fpUsers.length+1}
        userId={userId} device={device}
        onClose={() => setShowAdd(false)}
        onDone={() => { setShowAdd(false); load(); }} />
    </View>
  );
}

function EnrollModal({ visible, nextTemplate, userId, device, onClose, onDone }) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const [name, setName]   = useState('');
  const [role, setRole]   = useState('family');
  const [phase, setPhase] = useState('form');   // 'form' | 'scanning'
  const [error, setError] = useState(null);
  const [busy, setBusy]   = useState(false);
  const [stageMsg, setStageMsg] = useState('Place your finger on the sensor');

  // Reset everything whenever the modal is reopened.
  useEffect(() => {
    if (visible) { setName(''); setRole('family'); setPhase('form'); setError(null); setBusy(false); setStageMsg('Place your finger on the sensor'); }
  }, [visible]);

  // While scanning, listen for the device's live progress and final result.
  useEffect(() => {
    if (phase !== 'scanning' || !userId) return;
    const STAGE = { place1: 'Place your finger on the sensor', remove: 'Remove your finger', place2: 'Place the same finger again' };
    const unsub = listenEnrollStatus(userId, async (cmd) => {
      // Live progress message from the device
      if (cmd.stage && STAGE[cmd.stage]) setStageMsg(STAGE[cmd.stage]);
      if (cmd.status === 'done' && cmd.result === 'success') {
        const initials = name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
        await addFingerprintUser(userId, {
          name, role, initials, templateId: nextTemplate,
          color: Colors.blue, lastAccess: null,
        });
        await cancelEnrollCommand(userId).catch(() => {});
        onDone();
      } else if (cmd.status === 'failed' || cmd.result === 'fail') {
        await cancelEnrollCommand(userId).catch(() => {});
        setError('Enrollment failed — please try again.');
        setPhase('form');
      }
    });
    return unsub;
  }, [phase, userId, name, role, nextTemplate, Colors.blue, onDone]);

  async function startEnroll() {
    if (!name.trim()) { setError('Please enter a name.'); return; }
    setError(null); setBusy(true);
    try {
      await sendEnrollCommand(userId, { slot: nextTemplate, name: name.trim(), role });
      setPhase('scanning');
    } catch (e) {
      setError('Could not reach the device. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleClose() {
    if (phase === 'scanning') await cancelEnrollCommand(userId).catch(() => {});
    onClose();
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleClose}>
      <View style={styles.modal}>
        <View style={styles.modalHead}>
          <Text style={styles.modalTitle}>Enroll New User</Text>
          <TouchableOpacity onPress={handleClose}><Text style={styles.modalClose}>✕</Text></TouchableOpacity>
        </View>

        {phase === 'form' ? (
          <>
            <View style={{ flex: 1, padding: Spacing.xl }}>
              {device && !device.online && (
                <View style={[styles.hint, { backgroundColor: Colors.redBg }]}>
                  <Text style={[styles.hintText, { color: Colors.red }]}>Device is offline. Connect it before enrolling.</Text>
                </View>
              )}
              <View style={styles.hint}>
                <Text style={styles.hintText}>After you tap Enroll, place the finger on the device sensor to capture the print (Template #{nextTemplate}).</Text>
              </View>
              {error && <Text style={styles.errorText}>{error}</Text>}
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Full Name</Text>
                <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Rayan Jalwan" placeholderTextColor={Colors.textSubtle} />
              </View>
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Role</Text>
                <View style={{ flexDirection:'row', gap:8 }}>
                  {['owner','family','caregiver'].map(r => (
                    <TouchableOpacity key={r} style={[styles.chip, role===r && styles.chipActive]} onPress={() => setRole(r)}>
                      <Text style={[styles.chipText, role===r && { color: Colors.accentDark, fontWeight:'500' }]}>{r.charAt(0).toUpperCase()+r.slice(1)}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>
            <View style={styles.modalFoot}>
              <GhostButton label="Cancel" onPress={handleClose} style={{ flex: 1 }} />
              <View style={{ width: 10 }} />
              <PrimaryButton label="Enroll" onPress={startEnroll} loading={busy} style={{ flex: 2 }} />
            </View>
          </>
        ) : (
          <>
            <View style={styles.scanningBody}>
              <View style={[styles.scanRingLg, stageMsg === 'Remove your finger' && { borderColor: Colors.amber + '60', backgroundColor: Colors.amberBg }]}>
                <Ionicons name={stageMsg === 'Remove your finger' ? 'hand-left-outline' : 'finger-print'} size={48} color={stageMsg === 'Remove your finger' ? Colors.amber : Colors.accent} />
              </View>
              <Text style={styles.scanningTitle}>{stageMsg}</Text>
              <Text style={styles.scanningSub}>Enrolling {name || 'user'} (Template #{nextTemplate})</Text>
            </View>
            <View style={styles.modalFoot}>
              <GhostButton label="Cancel" onPress={handleClose} style={{ flex: 1 }} />
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

function makeStyles(C) {
  return StyleSheet.create({
    content:    { padding: Spacing.lg, paddingBottom: 90, gap: Spacing.md },
    header:     { paddingTop: Spacing.xl },
    title:      { fontSize: 28, fontWeight: '300', color: C.text },
    sub:        { fontSize: 13, color: C.textMuted, marginTop: 2 },
    scannerCard:{ backgroundColor: '#1E1B17', borderRadius: Radii.xl, padding: Spacing.xl, alignItems: 'center', gap: Spacing.sm },
    scanRing:   { width: 80, height: 80, borderRadius: 40, borderWidth: 1.5, borderColor: C.accent+'60', alignItems:'center', justifyContent:'center' },
    scanInner:  { width: 56, height: 56, borderRadius: 28, backgroundColor: C.accentLight, alignItems:'center', justifyContent:'center' },
    scanLabel:  { fontSize: 14, fontWeight: '500', color: '#fff', marginTop: 4 },
    scanSub:    { fontSize: 11, color: 'rgba(255,255,255,0.4)', textAlign: 'center' },
    groupLabel: { fontSize: 11, fontWeight: '500', color: C.textSubtle, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: Spacing.sm, marginBottom: Spacing.sm },
    fpRow:      { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: Spacing.lg, gap: Spacing.md },
    fpName:     { fontSize: 14, fontWeight: '500', color: C.text },
    fpSub:      { fontSize: 11, color: C.textMuted },
    logRow:     { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: Spacing.lg, gap: Spacing.md },
    logDot:     { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
    logTitle:   { fontSize: 12, fontWeight: '500', color: C.text },
    logSub:     { fontSize: 11, color: C.textMuted },
    logTime:    { fontSize: 11, color: C.textSubtle },
    modal:      { flex: 1, backgroundColor: C.bg },
    modalHead:  { flexDirection:'row', alignItems:'center', justifyContent:'space-between', padding: Spacing.xl, borderBottomWidth:1, borderBottomColor: C.border },
    modalTitle: { fontSize: 22, fontWeight: '300', color: C.text },
    modalClose: { fontSize: 18, color: C.textMuted },
    modalFoot:  { flexDirection: 'row', padding: Spacing.xl, borderTopWidth:1, borderTopColor: C.border },
    hint:       { backgroundColor: C.accentLight, borderRadius: Radii.sm, padding: Spacing.md, marginBottom: Spacing.xl },
    hintText:   { fontSize: 12, color: C.accentDark, lineHeight: 18 },
    errorText:  { fontSize: 13, color: C.red, marginBottom: Spacing.md },
    scanningBody:{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl, gap: Spacing.md },
    scanRingLg: { width: 110, height: 110, borderRadius: 55, borderWidth: 2, borderColor: C.accent + '50', backgroundColor: C.accentLight, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.sm },
    scanningTitle:{ fontSize: 17, fontWeight: '500', color: C.text, textAlign: 'center' },
    scanningSub: { fontSize: 13, color: C.textMuted, textAlign: 'center', lineHeight: 19, paddingHorizontal: Spacing.lg },
    field:      { marginBottom: Spacing.xl },
    fieldLabel: { fontSize: 11, fontWeight: '500', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 8 },
    input:      { backgroundColor: C.bgCard, borderRadius: Radii.sm, borderWidth: 1, borderColor: C.border, paddingHorizontal: Spacing.md, paddingVertical: 13, fontSize: 15, color: C.text },
    chip:       { borderRadius: Radii.sm, borderWidth:1, borderColor: C.border, paddingHorizontal:14, paddingVertical:9, backgroundColor: C.bgCard },
    chipActive: { borderColor: C.accent, backgroundColor: C.accentLight },
    chipText:   { fontSize: 13, color: C.textMuted },
  });
}
