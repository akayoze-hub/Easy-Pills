// app/(tabs)/schedule.jsx
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, Switch, RefreshControl, Alert } from 'react-native';
import Animated, { Layout, FadeIn, FadeOut } from 'react-native-reanimated';
import { useAuth } from '../../services/AuthContext';
import { useFmtTime } from '../../hooks/useTimeFormat';
import { useColors } from '../../hooks/useColors';
import { getSchedules, addSchedule, updateSchedule, deleteSchedule, getInventory } from '../../services/db';
import { Radii, Spacing } from '../../constants/theme';
import { ScreenEnter } from '../../components/screen-enter';
import { Card, LoadingView, PrimaryButton, GhostButton, Divider } from '../../components/UI';
import { TimePicker } from '../../components/TimePicker';
import Press from '../../components/Press';
import { Sheet, SheetBody, SheetFooter } from '../../components/Sheet';

export default function ScheduleScreen() {
  const { user } = useAuth();
  const fmtTime = useFmtTime();
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const [schedules, setSchedules]   = useState([]);
  const [inventory, setInventory]   = useState({});
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdd, setShowAdd]       = useState(false);
  const [editingTime, setEditingTime] = useState(null);
  const userId = user?.id;

  const load = useCallback(async () => {
    if (!userId) { setLoading(false); setRefreshing(false); return; }
    const [s, inv] = await Promise.all([getSchedules(userId), getInventory(userId)]);
    setSchedules(s.sort((a,b) => a.time.localeCompare(b.time)));
    setInventory(inv); setLoading(false); setRefreshing(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  async function handleToggle(s) {
    const newActive = !s.active;
    setSchedules(prev => prev.map(x => x.id === s.id ? { ...x, active: newActive } : x));
    try {
      await updateSchedule(userId, s.id, { active: newActive });
    } catch (e) {
      setSchedules(prev => prev.map(x => x.id === s.id ? { ...x, active: !newActive } : x));
    }
  }
  async function handleDelete(s) {
    Alert.alert('Delete', `Remove ${s.drug} at ${fmtTime(s.time)}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await deleteSchedule(userId, s.id); load(); } },
    ]);
  }
  async function handleAdd(data) {
    if (!userId) return;
    await addSchedule(userId, { ...data, setBy: userId }); setShowAdd(false); load();
  }
  async function handleTimeSave(newTime) {
    if (!editingTime) return;
    const sched = editingTime;
    setEditingTime(null);
    setSchedules(prev => prev.map(x => x.id === sched.id ? { ...x, time: newTime } : x)
                              .sort((a, b) => a.time.localeCompare(b.time)));
    try {
      await updateSchedule(userId, sched.id, { time: newTime });
    } catch (e) {
      load();
    }
  }

  if (!user || loading) return <LoadingView />;

  const groups = {
    Morning:   schedules.filter(s => parseInt(s.time) >= 5  && parseInt(s.time) < 12),
    Afternoon: schedules.filter(s => parseInt(s.time) >= 12 && parseInt(s.time) < 17),
    Evening:   schedules.filter(s => parseInt(s.time) >= 17 && parseInt(s.time) < 21),
    Night:     schedules.filter(s => parseInt(s.time) >= 21 || parseInt(s.time) < 5),
  };

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bg }}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={Colors.accent} />}>
        <ScreenEnter>
        <View style={styles.header}>
          <Text style={styles.title}>Schedule</Text>
          <Text style={styles.sub}>{schedules.filter(s=>s.active).length} active medications</Text>
        </View>
        {Object.entries(groups).map(([label, items]) => items.length === 0 ? null : (
          <View key={label}>
            <Text style={styles.groupLabel}>{label}</Text>
            <Card>
              {items.map((s, i) => (
                <Animated.View
                  key={s.id}
                  layout={Layout.springify().damping(20)}
                  exiting={FadeOut.duration(160)}
                >
                  <Press
                    onLongPress={() => handleDelete(s)}
                    haptic={false}
                    scaleTo={0.99}
                    style={styles.item}
                  >
                    <View style={[styles.dot, { backgroundColor: s.active ? Colors.accent : Colors.border }]} />
                    <View style={{ flex: 1, marginLeft: 6 }}>
                      <Text style={styles.itemName}>{s.drug}</Text>
                      <Text style={styles.itemSub}>{s.dose} · {s.compartment} · Every day</Text>
                    </View>
                    <Press onPress={() => setEditingTime(s)} haptic="light" hitSlop={10} scaleTo={0.92}>
                      <Text style={styles.itemTime}>{fmtTime(s.time)}</Text>
                    </Press>
                    <Switch value={s.active} onValueChange={() => handleToggle(s)}
                      trackColor={{ false: Colors.border, true: Colors.accentLight }}
                      thumbColor={s.active ? Colors.accent : Colors.textSubtle} ios_backgroundColor={Colors.bgAlt} />
                  </Press>
                  {i < items.length - 1 && <Divider inset={Spacing.lg} />}
                </Animated.View>
              ))}
            </Card>
          </View>
        ))}
        </ScreenEnter>
      </ScrollView>

      <Press
        onPress={() => setShowAdd(true)}
        haptic="medium"
        scaleTo={0.94}
        style={styles.fab}
      >
        <Text style={styles.fabText}>＋  Add Dose</Text>
      </Press>

      <AddModal visible={showAdd} onClose={() => setShowAdd(false)} onAdd={handleAdd} inventory={inventory} />
      <EditTimeModal sched={editingTime} onClose={() => setEditingTime(null)} onSave={handleTimeSave} />
    </View>
  );
}

function EditTimeModal({ sched, onClose, onSave }) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const [time, setTime] = useState(sched?.time || '08:00');

  useEffect(() => { if (sched) setTime(sched.time); }, [sched]);

  return (
    <Sheet visible={!!sched} onClose={onClose} title="Edit Time" maxHeightPct={0.75}>
      <SheetBody>
        {sched ? (
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>{sched.drug} · {sched.compartment}</Text>
            <TimePicker value={time} onChange={setTime} />
          </View>
        ) : null}
      </SheetBody>
      <SheetFooter>
        <GhostButton label="Cancel" onPress={onClose} style={{ flex: 1 }} />
        <View style={{ width: 10 }} />
        <PrimaryButton label="Save" onPress={() => onSave(time)} style={{ flex: 2 }} />
      </SheetFooter>
    </Sheet>
  );
}

const SLOTS = ['C1','C2','C3','C4'];

function AddModal({ visible, onClose, onAdd, inventory }) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const [comp, setComp]   = useState(null);
  const [time, setTime]   = useState('08:00');
  const [saving, setSave] = useState(false);

  const filledSlots = SLOTS.filter(s => inventory[s]);
  const selected    = comp ? inventory[comp] : null;

  function handleClose() {
    setComp(null); setTime('08:00'); onClose();
  }

  async function save() {
    if (!comp || !selected || !time) return;
    setSave(true);
    await onAdd({ drug: selected.drug, dose: selected.dose, compartment: comp, time, quantity: 1, days: [] });
    setSave(false); setComp(null); setTime('08:00');
  }

  return (
    <Sheet visible={visible} onClose={handleClose} title="Add Dose Schedule">
      <SheetBody>
        {/* Compartment picker */}
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Select Compartment</Text>
          {filledSlots.length === 0 ? (
            <View style={styles.emptyHint}>
              <Text style={styles.emptyHintText}>No medications loaded yet. Add medications in the Inventory tab first.</Text>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {filledSlots.map(slot => {
                const med    = inventory[slot];
                const active = comp === slot;
                return (
                  <Press
                    key={slot}
                    onPress={() => setComp(slot)}
                    haptic="light"
                    scaleTo={0.98}
                    style={[styles.slotOption, active && styles.slotOptionActive]}
                  >
                    <View style={[styles.slotBadge, { backgroundColor: active ? Colors.accent : Colors.bgAlt }]}>
                      <Text style={[styles.slotBadgeText, { color: active ? '#fff' : Colors.textSubtle }]}>{slot}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.slotName, active && { color: Colors.accent }]}>{med.drug}</Text>
                      <Text style={styles.slotDose}>{med.dose} · {med.count} tablets left</Text>
                    </View>
                    {active && <Text style={{ color: Colors.accent, fontSize: 16 }}>✓</Text>}
                  </Press>
                );
              })}
            </View>
          )}
        </View>

        {/* Time picker */}
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Time</Text>
          <TimePicker value={time} onChange={setTime} />
        </View>

        {/* Preview */}
        {selected && (
          <Animated.View entering={FadeIn.duration(220)} style={styles.preview}>
            <Text style={styles.previewLabel}>Will schedule</Text>
            <Text style={styles.previewText}>{selected.drug} · {selected.dose} · {comp} · daily at {time}</Text>
          </Animated.View>
        )}
      </SheetBody>
      <SheetFooter>
        <GhostButton label="Cancel" onPress={handleClose} style={{ flex: 1 }} />
        <View style={{ width: 10 }} />
        <PrimaryButton
          label="Save"
          onPress={save}
          loading={saving}
          disabled={!comp || !time}
          style={{ flex: 2, opacity: (!comp || !time) ? 0.5 : 1 }}
        />
      </SheetFooter>
    </Sheet>
  );
}

function makeStyles(C) {
  return StyleSheet.create({
    content: { padding: Spacing.lg, paddingBottom: 100, gap: Spacing.md },
    header:  { paddingTop: Spacing.xl },
    title:   { fontSize: 28, fontWeight: '300', color: C.text, letterSpacing: 0.3 },
    sub:     { fontSize: 13, color: C.textMuted, marginTop: 2 },
    groupLabel: { fontSize: 11, fontWeight: '500', color: C.textSubtle, textTransform: 'uppercase', letterSpacing: 0.8, marginTop: Spacing.sm, marginBottom: Spacing.sm },
    item:    { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: Spacing.lg, gap: Spacing.sm },
    dot:     { width: 8, height: 8, borderRadius: 4 },
    itemName:{ fontSize: 14, fontWeight: '500', color: C.text },
    itemSub: { fontSize: 11, color: C.textMuted, marginTop: 2 },
    itemTime:{ fontSize: 13, fontWeight: '500', color: C.accent, marginRight: 6 },
    fab:     {
      position: 'absolute', bottom: 100, right: Spacing.lg,
      backgroundColor: C.accent,
      borderRadius: Radii.full,
      paddingHorizontal: 22, paddingVertical: 14,
      elevation: 8,
      shadowColor: C.accent,
      shadowOpacity: 0.4,
      shadowOffset: { width: 0, height: 6 },
      shadowRadius: 12,
    },
    fabText: { fontSize: 14, fontWeight: '600', color: '#fff', letterSpacing: 0.3 },
    field:      { marginBottom: Spacing.xl },
    fieldLabel: { fontSize: 11, fontWeight: '500', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 10 },
    input:      { backgroundColor: C.bgCard, borderRadius: Radii.md, borderWidth: 1, borderColor: C.border, paddingHorizontal: Spacing.md, paddingVertical: 13, fontSize: 15, color: C.text },
    slotOption:      { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: Radii.md, borderWidth: 1, borderColor: C.border, backgroundColor: C.bgCard },
    slotOptionActive:{ borderColor: C.accent, backgroundColor: C.accentLight },
    slotBadge:       { width: 36, height: 36, borderRadius: Radii.sm, alignItems: 'center', justifyContent: 'center' },
    slotBadgeText:   { fontSize: 12, fontWeight: '600' },
    slotName:        { fontSize: 14, fontWeight: '500', color: C.text },
    slotDose:        { fontSize: 11, color: C.textMuted, marginTop: 2 },
    emptyHint:       { padding: 16, borderRadius: Radii.md, backgroundColor: C.bgAlt, borderWidth: 1, borderColor: C.border },
    emptyHintText:   { fontSize: 13, color: C.textMuted, lineHeight: 20 },
    preview:         { padding: 14, borderRadius: Radii.md, backgroundColor: C.accentLight, borderWidth: 1, borderColor: C.accent + '40' },
    previewLabel:    { fontSize: 10, fontWeight: '500', color: C.accent, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 4 },
    previewText:     { fontSize: 13, color: C.accentDark },
  });
}
