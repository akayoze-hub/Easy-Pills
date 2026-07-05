// app/(doctor-tabs)/index.jsx — Doctor Dashboard
import { format, parseISO } from 'date-fns';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ScreenEnter } from '../../components/screen-enter';
import { Avatar, Badge, Card, Divider, LoadingView } from '../../components/UI';
import { Radii, Spacing } from '../../constants/theme';
import { useColors } from '../../hooks/useColors';
import { useAuth } from '../../services/AuthContext';
import { getDoctorPatients, getLogs, getSchedules } from '../../services/db';

const TODAY = format(new Date(), 'yyyy-MM-dd');

export default function DoctorHomeScreen() {
  const { user } = useAuth();
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const [data, setData]         = useState(null);
  const [loading, setLoading]   = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) { setLoading(false); setRefreshing(false); return; }
    try {
      const patients = await getDoctorPatients(user.id);
      const summaries = await Promise.all(
        patients.map(async p => {
          const [scheds, logs] = await Promise.all([
            getSchedules(p.id),
            getLogs(p.id),
          ]);
          const active     = scheds.filter(s => s.active);
          const todayLogs  = logs.filter(l => l.timestamp?.startsWith(TODAY));
          const taken      = todayLogs.filter(l => l.type === 'dispensed').length;
          const missed     = todayLogs.filter(l => l.type === 'missed').length;
          const lastLog    = logs[0] ?? null;
          return { patient: p, total: active.length, taken, missed, lastLog };
        })
      );
      setData({ patients, summaries });
    } catch (e) {
      console.error('Dashboard error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);

  if (!user || loading) return <LoadingView />;

  const summaries      = data?.summaries ?? [];
  const totalPatients  = summaries.length;
  const totalDoses     = summaries.reduce((n, s) => n + s.total, 0);
  const totalTaken     = summaries.reduce((n, s) => n + s.taken, 0);
  const totalMissed    = summaries.reduce((n, s) => n + s.missed, 0);
  const adherencePct   = totalDoses > 0 ? Math.round((totalTaken / totalDoses) * 100) : null;

  const atRisk    = summaries.filter(s => s.missed > 0);
  const onTrack   = summaries.filter(s => s.missed === 0 && s.taken > 0);
  const noData    = summaries.filter(s => s.taken === 0 && s.missed === 0);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing}
        onRefresh={() => { setRefreshing(true); load(); }} tintColor={Colors.accent} />}>
      <ScreenEnter>

      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Good {greeting()},</Text>
          <Text style={styles.name}>{user.name?.split(' ')[0]}</Text>
        </View>
        <Text style={styles.date}>{format(new Date(), 'MMM d')}</Text>
      </View>

      {/* Summary cards */}
      <View style={styles.statsRow}>
        <StatBox value={totalPatients} label="Patients" color={Colors.text} styles={styles} />
        <StatBox value={totalDoses}    label="Doses today" color={Colors.text} styles={styles} />
        <StatBox
          value={adherencePct !== null ? `${adherencePct}%` : '—'}
          label="Adherence"
          color={adherencePct === null ? Colors.textMuted : adherencePct >= 80 ? Colors.green : adherencePct >= 60 ? Colors.amber : Colors.red}
          styles={styles}
        />
      </View>

      {totalPatients === 0 && (
        <Card style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No patients yet</Text>
          <Text style={styles.emptySub}>Go to the Patients tab and add your first patient.</Text>
        </Card>
      )}

      {atRisk.length > 0 && (
        <>
          <Text style={styles.sectionLabel}>⚠️ Missed doses today</Text>
          <Card>
            {atRisk.map((s, i) => (
              <View key={s.patient.id}>
                <PatientRow summary={s} />
                {i < atRisk.length - 1 && <Divider />}
              </View>
            ))}
          </Card>
        </>
      )}

      {onTrack.length > 0 && (
        <>
          <Text style={styles.sectionLabel}>✅ On track today</Text>
          <Card>
            {onTrack.map((s, i) => (
              <View key={s.patient.id}>
                <PatientRow summary={s} />
                {i < onTrack.length - 1 && <Divider />}
              </View>
            ))}
          </Card>
        </>
      )}

      {noData.length > 0 && (
        <>
          <Text style={styles.sectionLabel}>🕐 No activity yet today</Text>
          <Card>
            {noData.map((s, i) => (
              <View key={s.patient.id}>
                <PatientRow summary={s} />
                {i < noData.length - 1 && <Divider />}
              </View>
            ))}
          </Card>
        </>
      )}

      </ScreenEnter>
    </ScrollView>
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

function StatBox({ value, label, color, styles }) {
  return (
    <View style={styles.statBox}>
      <Text style={[styles.statVal, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function PatientRow({ summary }) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const { patient, total, taken, missed, lastLog } = summary;
  const lastActivity = lastLog
    ? format(parseISO(lastLog.timestamp), 'MMM d, h:mm a')
    : 'No activity';

  return (
    <View style={styles.row}>
      <Avatar initials={patient.initials || 'P'} color={patient.avatarColor || Colors.accent} size={38} />
      <View style={styles.rowMeta}>
        <Text style={styles.rowName}>{patient.name}</Text>
        <Text style={styles.rowSub}>Last activity: {lastActivity}</Text>
      </View>
      <View style={styles.rowRight}>
        <Text style={styles.rowDoses}>
          <Text style={{ color: Colors.green }}>{taken}</Text>
          <Text style={{ color: Colors.textMuted }}>/{total}</Text>
        </Text>
        {missed > 0 && <Badge label={`${missed} missed`} type="missed" />}
      </View>
    </View>
  );
}

function makeStyles(C) {
  return StyleSheet.create({
    root:    { flex: 1, backgroundColor: C.bg },
    content: { padding: Spacing.lg, paddingBottom: 100, gap: Spacing.md },

    header:   { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingTop: Spacing.xl },
    greeting: { fontSize: 13, color: C.textMuted },
    name:     { fontSize: 28, fontWeight: '300', color: C.text },
    date:     { fontSize: 13, color: C.textMuted, paddingBottom: 4 },

    statsRow: { flexDirection: 'row', gap: Spacing.sm },
    statBox:  { flex: 1, backgroundColor: C.bgCard, borderRadius: Radii.md, borderWidth: 1, borderColor: C.border, paddingVertical: Spacing.md, alignItems: 'center', gap: 2 },
    statVal:  { fontSize: 26, fontWeight: '300' },
    statLabel:{ fontSize: 10, color: C.textSubtle, textTransform: 'uppercase', letterSpacing: 0.4 },

    sectionLabel: { fontSize: 11, fontWeight: '500', color: C.textSubtle, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: Spacing.sm },

    row:      { flexDirection: 'row', alignItems: 'center', padding: Spacing.lg, gap: Spacing.md },
    rowMeta:  { flex: 1 },
    rowName:  { fontSize: 14, fontWeight: '500', color: C.text },
    rowSub:   { fontSize: 11, color: C.textMuted, marginTop: 2 },
    rowRight: { alignItems: 'flex-end', gap: 4 },
    rowDoses: { fontSize: 14, fontWeight: '500' },

    emptyCard:  { padding: Spacing.xl, alignItems: 'center', gap: Spacing.sm },
    emptyTitle: { fontSize: 16, fontWeight: '500', color: C.text },
    emptySub:   { fontSize: 13, color: C.textMuted, textAlign: 'center' },
  });
}
