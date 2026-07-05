// app/(doctor-tabs)/schedule.jsx
import { format } from 'date-fns';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ScreenEnter } from '../../components/screen-enter';
import { Avatar, Badge, Card, Divider, LoadingView } from '../../components/UI';
import { Radii, Spacing } from '../../constants/theme';
import { useColors } from '../../hooks/useColors';
import { useFmtTime } from '../../hooks/useTimeFormat';
import { useAuth } from '../../services/AuthContext';
import { getDoctorPatients, getLogs, getSchedules } from '../../services/db';

const TODAY = format(new Date(), 'yyyy-MM-dd');

export default function DoctorScheduleScreen() {
  const { user } = useAuth();
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const fmtTime = useFmtTime();
  const [rows, setRows]         = useState([]);
  const [loading, setLoading]   = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) { setLoading(false); setRefreshing(false); return; }
    try {
      const patients = await getDoctorPatients(user.id);
      const results = await Promise.all(
        patients.map(async p => {
          const [schedules, logs] = await Promise.all([
            getSchedules(p.id),
            getLogs(p.id),
          ]);
          const todayLogs = logs.filter(l => l.timestamp?.startsWith(TODAY));
          const takenSet  = new Set(
            todayLogs.filter(l => l.type === 'dispensed').map(l => l.scheduleId || l.drug)
          );
          return { patient: p, schedules: schedules.filter(s => s.active), takenSet };
        })
      );
      results.forEach(r => r.schedules.sort((a, b) => a.time.localeCompare(b.time)));
      setRows(results);
    } catch (e) {
      console.error('Error loading doctor schedule:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);

  if (!user || loading) return <LoadingView />;

  const totalDoses = rows.reduce((n, r) => n + r.schedules.length, 0);
  const totalTaken = rows.reduce((n, r) => {
    return n + r.schedules.filter(s => r.takenSet.has(s.id) || r.takenSet.has(s.drug)).length;
  }, 0);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing}
        onRefresh={() => { setRefreshing(true); load(); }} tintColor={Colors.accent} />}>
      <ScreenEnter>

      <View style={styles.header}>
        <Text style={styles.title}>Today's Schedule</Text>
        <Text style={styles.sub}>{format(new Date(), 'EEEE, MMM d')}</Text>
      </View>

      {/* Summary bar */}
      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryVal}>{rows.length}</Text>
          <Text style={styles.summaryLabel}>Patients</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryVal}>{totalDoses}</Text>
          <Text style={styles.summaryLabel}>Total Doses</Text>
        </View>
        <View style={[styles.summaryCard, { borderColor: Colors.green + '40' }]}>
          <Text style={[styles.summaryVal, { color: Colors.green }]}>{totalTaken}</Text>
          <Text style={styles.summaryLabel}>Taken</Text>
        </View>
        <View style={[styles.summaryCard, { borderColor: Colors.amber + '40' }]}>
          <Text style={[styles.summaryVal, { color: Colors.amber }]}>{totalDoses - totalTaken}</Text>
          <Text style={styles.summaryLabel}>Pending</Text>
        </View>
      </View>

      {rows.length === 0 && (
        <Card style={styles.emptyCard}>
          <Text style={styles.emptyText}>No patients linked yet.</Text>
          <Text style={styles.emptySub}>Add patients from the Patients tab.</Text>
        </Card>
      )}

      {rows.map(({ patient, schedules, takenSet }) => {
        if (schedules.length === 0) return null;
        return (
          <View key={patient.id}>
            <View style={styles.patientHeader}>
              <Avatar initials={patient.initials || 'P'} color={patient.avatarColor || Colors.accent} size={28} />
              <Text style={styles.patientName}>{patient.name}</Text>
              <Text style={styles.patientCount}>{schedules.length} dose{schedules.length !== 1 ? 's' : ''}</Text>
            </View>

            <Card>
              {schedules.map((s, i) => {
                const taken = takenSet.has(s.id) || takenSet.has(s.drug);
                return (
                  <View key={s.id}>
                    <View style={styles.doseRow}>
                      <Text style={styles.doseTime}>{fmtTime(s.time)}</Text>
                      <View style={styles.doseMeta}>
                        <Text style={styles.doseDrug}>{s.drug}</Text>
                        <Text style={styles.doseSub}>{s.dose} · {s.compartment}</Text>
                      </View>
                      <Badge
                        label={taken ? 'Taken' : 'Pending'}
                        type={taken ? 'taken' : 'default'}
                      />
                    </View>
                    {i < schedules.length - 1 && <Divider />}
                  </View>
                );
              })}
            </Card>
          </View>
        );
      })}

      </ScreenEnter>
    </ScrollView>
  );
}

function makeStyles(C) {
  return StyleSheet.create({
    root:    { flex: 1, backgroundColor: C.bg },
    content: { padding: Spacing.lg, paddingBottom: 100, gap: Spacing.md },
    header:  { paddingTop: Spacing.xl },
    title:   { fontSize: 28, fontWeight: '300', color: C.text },
    sub:     { fontSize: 13, color: C.textMuted, marginTop: 2 },

    summaryRow:   { flexDirection: 'row', gap: Spacing.sm },
    summaryCard:  { flex: 1, backgroundColor: C.bgCard, borderRadius: Radii.md, borderWidth: 1, borderColor: C.border, paddingVertical: Spacing.md, alignItems: 'center', gap: 2 },
    summaryVal:   { fontSize: 22, fontWeight: '300', color: C.text },
    summaryLabel: { fontSize: 10, color: C.textSubtle, textTransform: 'uppercase', letterSpacing: 0.4 },

    patientHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginTop: Spacing.sm, marginBottom: Spacing.sm },
    patientName:   { flex: 1, fontSize: 14, fontWeight: '500', color: C.text },
    patientCount:  { fontSize: 12, color: C.textMuted },

    doseRow:  { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: Spacing.lg, gap: Spacing.md },
    doseTime: { fontSize: 13, fontWeight: '600', color: C.accent, width: 64 },
    doseMeta: { flex: 1 },
    doseDrug: { fontSize: 13, fontWeight: '500', color: C.text },
    doseSub:  { fontSize: 11, color: C.textMuted, marginTop: 1 },

    emptyCard: { padding: Spacing.xl, alignItems: 'center', gap: Spacing.sm },
    emptyText: { fontSize: 15, color: C.text },
    emptySub:  { fontSize: 13, color: C.textMuted },
  });
}
