// app/(tabs)/index.jsx — Home
import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import Animated, { FadeIn, Layout } from 'react-native-reanimated';
import { format, parseISO } from 'date-fns';
import { ScreenEnter } from '../../components/screen-enter';
import { useAuth } from '../../services/AuthContext';
import { useFmtTime } from '../../hooks/useTimeFormat';
import { useColors } from '../../hooks/useColors';
import { getSchedules, getLogs, getDevice, sendDispenseCommand, setNextDoseTime } from '../../services/db';
import { Radii, Spacing } from '../../constants/theme';
import { Card, SectionHeader, Badge, StatCard, LoadingView, Divider } from '../../components/UI';
import Press from '../../components/Press';
import FingerprintGate from '../../components/FingerprintGate';

function isToday(dateStr) {
  const d = new Date(dateStr), n = new Date();
  return d.getDate() === n.getDate() && d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear();
}

export default function HomeScreen() {
  const { user } = useAuth();
  const fmtTime = useFmtTime();
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const [schedules, setSchedules]   = useState([]);
  const [logs, setLogs]             = useState([]);
  const [device, setDevice]         = useState(null);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing]   = useState(false);
  const [dispensing, setDispensing]   = useState(false);
  const [dispenseMsg, setDispenseMsg] = useState(null);
  const [gate, setGate]               = useState({ visible: false, label: '' });
  const [now, setNow]                 = useState(new Date());
  const userId = user?.id;

  const load = useCallback(async () => {
    if (!userId) { setLoading(false); setRefreshing(false); return; }
    try {
      const [s, l, d] = await Promise.all([
        getSchedules(userId).catch(() => []),
        getLogs(userId).catch(() => []),
        getDevice(userId).catch(() => null),
      ]);
      setSchedules(s); setLogs(l); setDevice(d);

      // Compute next upcoming dose and push its Unix timestamp to device/info
      // so the TM1637 display on the ESP32 can count down without extra Firebase reads.
      const cur = new Date();
      const curMins = cur.getHours() * 60 + cur.getMinutes();
      const dispensedIds = new Set(
        l.filter(lg => lg.type === 'dispensed' && isToday(lg.timestamp)).map(lg => lg.scheduleId)
      );
      const next = s
        .filter(sc => sc.active)
        .sort((a, b) => a.time.localeCompare(b.time))
        .find(sc => {
          if (dispensedIds.has(sc.id)) return false;
          const [h, m] = sc.time.split(':').map(Number);
          return (h * 60 + m) > curMins;
        });
      if (next) {
        const [h, m] = next.time.split(':').map(Number);
        const doseDate = new Date();
        doseDate.setHours(h, m, 0, 0);
        setNextDoseTime(userId, Math.floor(doseDate.getTime() / 1000)).catch(() => {});
      }
    } finally {
      setLoading(false); setRefreshing(false);
    }
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const nowMins = now.getHours() * 60 + now.getMinutes();
  const today   = schedules.filter(s => s.active).sort((a,b) => a.time.localeCompare(b.time));

  const dispensedToday = new Set(
    logs.filter(l => l.type === 'dispensed' && isToday(l.timestamp)).map(l => l.scheduleId)
  );

  function getStatus(s) {
    if (dispensedToday.has(s.id)) return 'taken';
    const [h, m] = s.time.split(':').map(Number);
    return (h * 60 + m) > nowMins ? 'upcoming' : 'missed';
  }

  const takenCount = today.filter(s => getStatus(s) === 'taken').length;
  const nextDose   = today.find(s => getStatus(s) === 'upcoming');

  function calcStreak() {
    const dispensedDays = new Set(
      logs.filter(l => l.type === 'dispensed').map(l => l.timestamp?.slice(0, 10))
    );
    let streak = 0;
    const d = new Date();
    const todayStr = d.toISOString().slice(0, 10);
    if (!dispensedDays.has(todayStr)) d.setDate(d.getDate() - 1);
    while (true) {
      const str = d.toISOString().slice(0, 10);
      if (!dispensedDays.has(str)) break;
      streak++;
      d.setDate(d.getDate() - 1);
    }
    return streak;
  }
  const streak = calcStreak();

  function countdown(t) {
    const [h, m] = t.split(':').map(Number);
    const totalSecs = ((h * 60 + m) - nowMins) * 60 - now.getSeconds();
    if (totalSecs <= 0) return 'now';
    const hrs  = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    if (hrs > 0) return `in ${hrs}h ${mins}m`;
    if (mins > 0) return `in ${mins}m ${secs.toString().padStart(2,'0')}s`;
    return `in ${secs}s`;
  }

  function greeting() {
    const h = now.getHours();
    return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
  }

  async function handleDispense() {
    if (!nextDose || dispensing) return;
    setDispensing(true);
    try {
      await sendDispenseCommand(userId, nextDose.compartment);
      // Open the fingerprint gate — the device asks for a finger before dispensing.
      setGate({ visible: true, label: `${nextDose.drug} · ${nextDose.compartment}`, compartment: nextDose.compartment });
    } catch (e) {
      setDispenseMsg('Failed to send');
      setTimeout(() => setDispenseMsg(null), 3000);
    } finally {
      setDispensing(false);
    }
  }

  if (!user || loading) return <LoadingView />;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={Colors.accent} />}>
      <ScreenEnter>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Good {greeting()},</Text>
          <Text style={styles.userName}>
            {user?.name?.split(' ')[0]}{' '}
            <Text style={styles.userItalic}>{user?.name?.split(' ')[1]}</Text>
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <View style={styles.deviceChip}>
            <View style={[styles.onlineDot, { backgroundColor: device?.online ? Colors.green : Colors.red }]} />
            <Text style={styles.deviceChipText}>{device?.online ? 'Online' : 'Offline'}</Text>
          </View>
          {device?.online && device?.currentCompartment && (
            <Text style={styles.alignedText}>Aligned: {device.currentCompartment}</Text>
          )}
        </View>
      </View>

      {/* Next dose hero */}
      {nextDose ? (
        <View style={styles.hero}>
          {/* Soft accent glow on left edge */}
          <View style={styles.heroGlow} />
          <View style={{ flex: 1 }}>
            <Text style={styles.heroLabel}>NEXT DOSE</Text>
            <Text style={styles.heroDrug}>{nextDose.drug}</Text>
            <Text style={styles.heroDose}>{nextDose.dose} · {nextDose.compartment}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
              <Text style={styles.heroTime}>{fmtTime(nextDose.time)}</Text>
              <Text style={styles.heroCountdown}>  {countdown(nextDose.time)}</Text>
            </View>
          </View>
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Press
              onPress={handleDispense}
              disabled={dispensing}
              haptic="medium"
              scaleTo={0.92}
              style={[styles.dispenseBtn, dispensing && { opacity: 0.7 }]}
            >
              <Text style={styles.dispenseBtnText}>
                {dispensing ? 'Sending…' : 'Dispense'}
              </Text>
            </Press>
            {dispenseMsg && (
              <Animated.Text
                entering={FadeIn.duration(180)}
                style={{ fontSize: 10, color: '#fff', opacity: 0.75 }}
              >
                {dispenseMsg}
              </Animated.Text>
            )}
          </View>
        </View>
      ) : (
        <View style={styles.heroDone}>
          <Text style={styles.heroDoneEmoji}>🎉</Text>
          <Text style={styles.heroDoneTitle}>All done today</Text>
          <Text style={styles.heroDoneSub}>No more doses scheduled</Text>
        </View>
      )}

      {/* Stats */}
      <View style={{ flexDirection: 'row' }}>
        <StatCard label="today" value={`${takenCount}/${today.length}`} valueColor={Colors.green} sub="taken" accentColor={Colors.green} />
        <View style={{ width: 8 }} />
        <StatCard label="Device" value={device?.online ? 'Online' : 'Offline'} valueColor={device?.online ? Colors.green : Colors.red} sub="status" accentColor={Colors.accent} />
        <View style={{ width: 8 }} />
        <StatCard label="Streak" value={streak > 0 ? `${streak}🔥` : '—'} valueColor={streak >= 7 ? Colors.amber : Colors.text} sub="days" accentColor={Colors.amber} />
      </View>

      {/* Today's schedule */}
      <Card>
        <SectionHeader title="Today's Schedule" />
        <Divider />
        {today.map((sched, i) => {
          const st    = getStatus(sched);
          const color = st === 'taken' ? Colors.green : st === 'upcoming' ? Colors.accent : Colors.red;
          return (
            <Animated.View
              key={sched.id}
              layout={Layout.springify().damping(20)}
            >
              <View style={[styles.schedRow, st === 'upcoming' && { backgroundColor: Colors.accentLighter }]}>
                <View style={[styles.dot, { backgroundColor: color }]} />
                <View style={{ flex: 1, marginLeft: 6 }}>
                  <Text style={styles.schedName}>{sched.drug}</Text>
                  <Text style={styles.schedDose}>{sched.dose} · {sched.compartment}</Text>
                </View>
                <Text style={[styles.schedTime, { color }]}>{fmtTime(sched.time)}</Text>
                <Badge
                  label={st === 'taken' ? '✓ Taken' : st === 'upcoming' ? '→ Soon' : '✗ Missed'}
                  type={st === 'taken' ? 'taken' : st === 'upcoming' ? 'upcoming' : 'missed'}
                />
              </View>
              {i < today.length - 1 && <Divider inset={Spacing.lg} />}
            </Animated.View>
          );
        })}
      </Card>

      {/* Recent activity */}
      <Card>
        <SectionHeader title="Recent Activity" />
        <Divider />
        {logs.slice(0, 5).map((log, i) => {
          const ok    = log.type === 'dispensed';
          const color = ok ? Colors.green : Colors.red;
          return (
            <Animated.View key={log.id}>
              <View style={styles.logRow}>
                <View style={[styles.logDot, { backgroundColor: color + '18' }]}>
                  <Text style={{ fontSize: 11, color, fontWeight: '600' }}>{ok ? '✓' : '✗'}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.logTitle}>
                    {log.type === 'dispensed' ? `${log.drug} dispensed`
                      : log.type === 'missed'   ? `${log.drug} missed`
                      : 'Auth failed'}
                  </Text>
                  {log.fpUser && <Text style={styles.logSub}>by {log.fpUser}</Text>}
                </View>
                <Text style={styles.logTime}>{format(parseISO(log.timestamp), 'h:mm a')}</Text>
              </View>
              {i < Math.min(4, logs.length - 1) && <Divider inset={Spacing.lg} />}
            </Animated.View>
          );
        })}
      </Card>
      </ScreenEnter>
      <FingerprintGate
        visible={gate.visible}
        userId={userId}
        label={gate.label}
        compartment={gate.compartment}
        onClose={() => { setGate({ visible: false, label: '' }); load(); }}
      />
    </ScrollView>
  );
}

function makeStyles(C) {
  return StyleSheet.create({
    root:    { flex: 1, backgroundColor: C.bg },
    content: { padding: Spacing.lg, paddingBottom: 100, gap: Spacing.lg },
    header:  { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingTop: Spacing.xl },
    greeting:  { fontSize: 13, color: C.textMuted },
    userName:  { fontSize: 28, fontWeight: '300', color: C.text, lineHeight: 34, letterSpacing: 0.3 },
    userItalic:{ fontStyle: 'italic', color: C.accent },
    deviceChip:{
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: C.bgCard,
      borderWidth: 1,
      borderColor: C.border,
      marginTop: 8,
    },
    deviceChipText: { fontSize: 11, color: C.textMuted, fontWeight: '500' },
    alignedText: { fontSize: 10, color: C.textSubtle, fontWeight: '500', marginRight: 2 },
    onlineDot: { width: 8, height: 8, borderRadius: 4 },
    hero: {
      backgroundColor: '#1E1B17',
      borderRadius: Radii.xl,
      padding: Spacing.xl,
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      overflow: 'hidden',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.18,
      shadowRadius: 14,
      elevation: 4,
    },
    heroGlow: {
      position: 'absolute',
      top: -40, left: -40,
      width: 160, height: 160,
      borderRadius: 80,
      backgroundColor: C.accent,
      opacity: 0.18,
    },
    heroDone: {
      backgroundColor: C.greenBg,
      borderRadius: Radii.xl,
      borderWidth: 1,
      borderColor: C.green + '40',
      paddingVertical: Spacing.xxl,
      paddingHorizontal: Spacing.xl,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroDoneEmoji: { fontSize: 36, marginBottom: 8 },
    heroDoneTitle: { fontSize: 22, fontWeight: '300', color: C.green, letterSpacing: 0.3 },
    heroDoneSub:   { fontSize: 13, color: C.green, opacity: 0.75, marginTop: 4 },
    heroLabel: { fontSize: 10, fontWeight: '600', color: 'rgba(255,255,255,0.45)', letterSpacing: 1.4 },
    heroDrug:  { fontSize: 26, fontWeight: '200', fontFamily: 'sans-serif-light', color: '#fff', marginTop: 6, letterSpacing: 0.8 },
    heroDose:  { fontSize: 12, color: 'rgba(255,255,255,0.55)', marginBottom: 10 },
    heroTime:  { fontSize: 32, fontWeight: '200', color: C.accent, lineHeight: 36 },
    heroCountdown: { fontSize: 12, color: 'rgba(255,255,255,0.45)' },
    dispenseBtn: {
      backgroundColor: C.accent,
      borderRadius: Radii.full,
      paddingHorizontal: 18,
      paddingVertical: 10,
      shadowColor: C.accent,
      shadowOpacity: 0.45,
      shadowOffset: { width: 0, height: 4 },
      shadowRadius: 8,
      elevation: 4,
    },
    dispenseBtnText: { fontSize: 13, fontWeight: '600', color: '#fff', letterSpacing: 0.3 },
    schedRow:  { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: Spacing.lg, gap: Spacing.sm },
    dot:       { width: 8, height: 8, borderRadius: 4 },
    schedName: { fontSize: 13, fontWeight: '500', color: C.text },
    schedDose: { fontSize: 11, color: C.textMuted, marginTop: 2 },
    schedTime: { fontSize: 12, fontWeight: '500', marginRight: 6 },
    logRow:    { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: Spacing.lg, gap: Spacing.sm },
    logDot:    { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    logTitle:  { fontSize: 12, fontWeight: '500', color: C.text },
    logSub:    { fontSize: 11, color: C.textMuted, marginTop: 1 },
    logTime:   { fontSize: 11, color: C.textSubtle },
  });
}
