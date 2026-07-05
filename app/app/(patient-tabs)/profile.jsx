// app/(tabs)/profile.jsx
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ScreenEnter } from '../../components/screen-enter';
import { Avatar, Card, Divider } from '../../components/UI';
import { Radii, Spacing } from '../../constants/theme';
import { useColors } from '../../hooks/useColors';
import { useAuth } from '../../services/AuthContext';
import { changePassword, getUserById, signOut, unlinkDoctor, updateUserPreference } from '../../services/db';

export default function ProfileScreen() {
  const { user, logout, refreshUser, patchUser } = useAuth();
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const isDoctor = user?.role === 'doctor';
  const [loading, setLoading] = useState(false);
  const [linkedDoctorName, setLinkedDoctorName] = useState(null);
  const [copied, setCopied] = useState(false);
  const [showPwModal, setShowPwModal] = useState(false);
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' });
  const [pwLoading, setPwLoading] = useState(false);
  const [use24h, setUse24h] = useState(user?.timeFormat === '24h');
  const [darkMode, setDarkMode] = useState(user?.darkMode === true);

  const patientId = user?.id || '—';

  useEffect(() => {
    if (user?.doctorId) {
      getUserById(user.doctorId).then(doc => {
        if (doc) setLinkedDoctorName(doc.name);
      });
    } else {
      setLinkedDoctorName(null);
    }
  }, [user?.doctorId]);

  async function handleUnlinkDoctor() {
    Alert.alert(
      'Unlink Doctor',
      'Are you sure you want to unlink your doctor?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unlink',
          style: 'destructive',
          onPress: async () => {
            setLoading(true);
            try {
              await unlinkDoctor(user.id);
              await refreshUser();
              Alert.alert('Success', 'Doctor unlinked.');
            } catch (error) {
              Alert.alert('Error', error.message);
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  }

  async function handleCopyPatientId() {
    await Clipboard.setStringAsync(patientId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleTimeFormatToggle(val) {
    // Optimistic: flip UI immediately, persist in background.
    setUse24h(val);
    patchUser({ timeFormat: val ? '24h' : '12h' });
    updateUserPreference(user.id, 'timeFormat', val ? '24h' : '12h')
      .catch(() => {
        // Revert on failure
        setUse24h(!val);
        patchUser({ timeFormat: !val ? '24h' : '12h' });
      });
  }

  async function handleChangePassword() {
    const { current, next, confirm } = pwForm;
    if (!current || !next || !confirm) {
      Alert.alert('Error', 'Please fill in all fields.');
      return;
    }
    if (next.length < 6) {
      Alert.alert('Error', 'New password must be at least 6 characters.');
      return;
    }
    if (next !== confirm) {
      Alert.alert('Error', 'New passwords do not match.');
      return;
    }
    setPwLoading(true);
    try {
      await changePassword(current, next);
      setPwForm({ current: '', next: '', confirm: '' });
      setShowPwModal(false);
      Alert.alert('Success', 'Password changed successfully.');
    } catch (error) {
      const msg = error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential'
        ? 'Current password is incorrect.'
        : error.message;
      Alert.alert('Error', msg);
    } finally {
      setPwLoading(false);
    }
  }

  function handleLogout() {
    Alert.alert('Sign out', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: async () => {
        await signOut();
        logout();
        router.replace('/(auth)/login');
      }},
    ]);
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <ScreenEnter>
      <View style={styles.header}><Text style={styles.title}>Profile</Text></View>

      <View style={styles.userCard}>
        <Avatar initials={user?.initials||'YM'} color={user?.avatarColor||Colors.accent} size={64} />
        <View style={{ flex:1, gap:4 }}>
          <Text style={styles.userName}>{user?.name}</Text>
          <Text style={styles.userEmail}>{user?.email}</Text>
          <View style={[styles.roleBadge, { backgroundColor: isDoctor ? Colors.blueBg : Colors.accentLight }]}>
            <Text style={[styles.roleText, { color: isDoctor ? Colors.blue : Colors.accentDark }]}>
              {isDoctor ? 'Doctor' : 'Patient'}
            </Text>
          </View>
        </View>
      </View>

      {!isDoctor && (
        <>
          <Text style={styles.sectionLabel}>Doctor</Text>
          <Card>
            {linkedDoctorName ? (
              <>
                <View style={styles.doctorInfo}>
                  <Text style={styles.doctorLabel}>Linked Doctor</Text>
                  <Text style={styles.doctorName}>{linkedDoctorName}</Text>
                </View>
                <Divider />
                <TouchableOpacity
                  style={[styles.actionBtn, styles.unlinkBtn]}
                  onPress={handleUnlinkDoctor}
                  disabled={loading}
                >
                  <Text style={styles.unlinkBtnText}>Unlink Doctor</Text>
                </TouchableOpacity>
              </>
            ) : (
              <View style={styles.noDoctorContainer}>
                <Text style={styles.noDoctorText}>No doctor linked yet</Text>
                <Text style={styles.noDoctorSub}>Share your Patient ID with your doctor so they can add you</Text>
              </View>
            )}
          </Card>

          <Text style={styles.sectionLabel}>Patient ID</Text>
          <Card>
            <View style={styles.patientIdContainer}>
              <Text style={styles.patientIdLabel}>Your Patient ID</Text>
              <TouchableOpacity style={styles.patientIdBox} onPress={handleCopyPatientId} activeOpacity={0.7}>
                <Text style={styles.patientId} numberOfLines={1} adjustsFontSizeToFit>{patientId}</Text>
                <Text style={styles.copyIcon}>{copied ? '✓' : '⎘'}</Text>
              </TouchableOpacity>
              <Text style={styles.patientIdSub}>{copied ? 'Copied!' : 'Tap to copy · Share with your doctor'}</Text>
            </View>
          </Card>
        </>
      )}

      <Text style={styles.sectionLabel}>Account</Text>
      <Card>
        <Row icon="mail-outline" label="Email" value={user?.email} styles={styles} Colors={Colors} />
        <Divider />
        <TouchableOpacity onPress={() => setShowPwModal(true)}>
          <Row icon="key-outline" label="Password" value="Change ›" styles={styles} Colors={Colors} />
        </TouchableOpacity>
        <Divider />
        <View style={styles.row}>
          <Ionicons name="time-outline" size={18} color={Colors.textMuted} style={styles.rowIconImg} />
          <Text style={styles.rowLabel}>24-hour time</Text>
          <Switch
            value={use24h}
            onValueChange={handleTimeFormatToggle}
            trackColor={{ false: Colors.border, true: Colors.accentLight }}
            thumbColor={use24h ? Colors.accent : Colors.textSubtle}
          />
        </View>
        <Divider />
        <View style={styles.row}>
          <Ionicons name="moon-outline" size={18} color={Colors.textMuted} style={styles.rowIconImg} />
          <Text style={styles.rowLabel}>Dark mode</Text>
          <Switch
            value={darkMode}
            onValueChange={(val) => {
              // Optimistic: theme flips on the next frame; Firestore write
              // happens in the background. No await-on-network lag.
              setDarkMode(val);
              patchUser({ darkMode: val });
              updateUserPreference(user.id, 'darkMode', val)
                .catch(() => {
                  setDarkMode(!val);
                  patchUser({ darkMode: !val });
                });
            }}
            trackColor={{ false: Colors.border, true: Colors.accentLight }}
            thumbColor={darkMode ? Colors.accent : Colors.textSubtle}
          />
        </View>
        <Divider />
        <Row icon="notifications-outline" label="Notifications" value="Enabled" styles={styles} Colors={Colors} />
      </Card>

      <Text style={styles.sectionLabel}>About</Text>
      <Card>
        <Row icon="medkit-outline" label="App Version"  value="1.0.0" styles={styles} Colors={Colors} />
        <Divider />
        <Row icon="school-outline" label="Project"      value="Senior Design 2026" styles={styles} Colors={Colors} />
        <Divider />
        <Row icon="location-outline" label="University" value="Ilia State University" styles={styles} Colors={Colors} />
      </Card>

      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
        <Text style={styles.logoutText}>Sign Out</Text>
      </TouchableOpacity>

      <Text style={styles.footer}>Easy Pills · Ilia State University · 2026</Text>

      </ScreenEnter>

      <Modal visible={showPwModal} transparent animationType="fade"
        onRequestClose={() => setShowPwModal(false)}>
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Change Password</Text>

            <Text style={styles.fieldLabel}>CURRENT PASSWORD</Text>
            <TextInput style={styles.input} value={pwForm.current}
              onChangeText={v => setPwForm(f => ({ ...f, current: v }))}
              placeholder="Enter current password" placeholderTextColor={Colors.textSubtle}
              secureTextEntry autoCapitalize="none" />

            <Text style={[styles.fieldLabel, { marginTop: Spacing.md }]}>NEW PASSWORD</Text>
            <TextInput style={styles.input} value={pwForm.next}
              onChangeText={v => setPwForm(f => ({ ...f, next: v }))}
              placeholder="At least 6 characters" placeholderTextColor={Colors.textSubtle}
              secureTextEntry autoCapitalize="none" />

            <Text style={[styles.fieldLabel, { marginTop: Spacing.md }]}>CONFIRM NEW PASSWORD</Text>
            <TextInput style={styles.input} value={pwForm.confirm}
              onChangeText={v => setPwForm(f => ({ ...f, confirm: v }))}
              placeholder="Repeat new password" placeholderTextColor={Colors.textSubtle}
              secureTextEntry autoCapitalize="none" />

            <View style={styles.modalBtns}>
              <TouchableOpacity style={[styles.modalBtn, styles.cancelBtn]}
                onPress={() => { setShowPwModal(false); setPwForm({ current: '', next: '', confirm: '' }); }}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, styles.saveBtn, pwLoading && { opacity: 0.6 }]}
                onPress={handleChangePassword} disabled={pwLoading}>
                <Text style={styles.saveText}>{pwLoading ? 'Saving…' : 'Save'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function Row({ icon, label, value, styles, Colors }) {
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={18} color={Colors.textMuted} style={styles.rowIconImg} />
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

function makeStyles(C) {
  return StyleSheet.create({
    root:     { flex:1, backgroundColor: C.bg },
    content:  { padding: Spacing.lg, paddingBottom: 100, gap: Spacing.md },
    header:   { paddingTop: Spacing.xl },
    title:    { fontSize: 28, fontWeight:'300', color: C.text },
    userCard: { flexDirection:'row', alignItems:'center', gap: Spacing.lg, backgroundColor: C.bgCard, borderRadius: Radii.xl, borderWidth:1, borderColor: C.border, padding: Spacing.xl },
    userName: { fontSize:22, fontWeight:'300', color: C.text },
    userEmail:{ fontSize:13, color: C.textMuted },
    roleBadge:{ alignSelf:'flex-start', borderRadius: Radii.full, paddingHorizontal:10, paddingVertical:4, marginTop:4 },
    roleText: { fontSize:12, fontWeight:'500' },
    sectionLabel: { fontSize:11, fontWeight:'500', color: C.textSubtle, textTransform:'uppercase', letterSpacing:0.6, marginTop: Spacing.sm, marginBottom: Spacing.sm },
    row:       { flexDirection:'row', alignItems:'center', paddingVertical: 14, paddingHorizontal: Spacing.lg, gap: Spacing.md },
    rowIconImg:{ width:24, alignItems:'center' },
    rowLabel:  { flex:1, fontSize:14, color: C.text },
    rowValue: { fontSize:13, color: C.textMuted },
    logoutBtn:{ backgroundColor: C.redBg, borderRadius: Radii.sm, borderWidth:1, borderColor: C.red+'30', paddingVertical:14, alignItems:'center', marginTop: Spacing.sm },
    logoutText:{ fontSize:15, fontWeight:'500', color: C.red },
    footer:   { fontSize:11, color: C.textSubtle, textAlign:'center', paddingBottom: Spacing.lg },

    doctorInfo: { padding: Spacing.lg },
    doctorLabel: { fontSize: 12, color: C.textMuted, marginBottom: 4 },
    doctorName: { fontSize: 16, fontWeight: '500', color: C.text },
    noDoctorContainer: { padding: Spacing.lg, alignItems: 'center', gap: Spacing.sm },
    noDoctorText: { fontSize: 14, color: C.textMuted },
    noDoctorSub: { fontSize: 12, color: C.textSubtle, textAlign: 'center', lineHeight: 18 },
    actionBtn: { borderRadius: Radii.sm, paddingVertical: 10, paddingHorizontal: Spacing.lg, alignItems: 'center' },
    unlinkBtn: { backgroundColor: C.redBg, borderWidth: 1, borderColor: C.red + '30' },
    unlinkBtnText: { fontSize: 14, fontWeight: '500', color: C.red },

    overlay:    { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
    modal:      { backgroundColor: C.bgCard, borderRadius: Radii.xl, padding: Spacing.xl, width: '100%', maxWidth: 400 },
    modalTitle: { fontSize: 20, fontWeight: '300', color: C.text, marginBottom: Spacing.lg, textAlign: 'center' },
    fieldLabel: { fontSize: 11, fontWeight: '500', color: C.textMuted, marginBottom: 6, letterSpacing: 0.4 },
    input:      { backgroundColor: C.bg, borderRadius: Radii.sm, borderWidth: 1, borderColor: C.border, paddingHorizontal: Spacing.md, paddingVertical: 13, fontSize: 14, color: C.text },
    modalBtns:  { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xl },
    modalBtn:   { flex: 1, borderRadius: Radii.sm, paddingVertical: 12, alignItems: 'center' },
    cancelBtn:  { backgroundColor: C.bg, borderWidth: 1, borderColor: C.border },
    cancelText: { fontSize: 15, fontWeight: '500', color: C.textMuted },
    saveBtn:    { backgroundColor: C.accent },
    saveText:   { fontSize: 15, fontWeight: '600', color: '#fff' },

    patientIdContainer: { padding: Spacing.lg, alignItems: 'center' },
    patientIdLabel: { fontSize: 12, color: C.textMuted, marginBottom: Spacing.md },
    patientIdBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.bg, borderRadius: Radii.md, borderWidth: 1, borderColor: C.border, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md, gap: Spacing.md },
    patientId: { fontSize: 20, fontWeight: '600', color: C.accent, letterSpacing: 1, flex: 1 },
    copyIcon: { fontSize: 18, color: C.textMuted },
    patientIdSub: { fontSize: 11, color: C.textSubtle, marginTop: Spacing.sm },
  });
}
