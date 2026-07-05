// app/(tabs)/inventory.jsx
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, TextInput, RefreshControl, Alert } from 'react-native';
import Animated, { Layout, FadeIn } from 'react-native-reanimated';
import { useAuth } from '../../services/AuthContext';
import { useColors } from '../../hooks/useColors';
import { getInventory, updateCompartment, getDevice, sendDispenseCommand } from '../../services/db';
import { rotationLabel } from '../../services/carousel';
import { Radii, Spacing } from '../../constants/theme';
import { ScreenEnter } from '../../components/screen-enter';
import { Card, LoadingView, Badge, StatCard, PrimaryButton, GhostButton, Divider } from '../../components/UI';
import { DatePicker } from '../../components/DatePicker';
import { DosePicker } from '../../components/DosePicker';
import Press from '../../components/Press';
import { Sheet, SheetBody, SheetFooter } from '../../components/Sheet';
import FingerprintGate from '../../components/FingerprintGate';

const SLOTS = ['C1','C2','C3','C4'];

export default function InventoryScreen() {
  const { user } = useAuth();
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const [inventory, setInventory]   = useState({});
  const [device, setDevice]         = useState(null);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editSlot, setEditSlot]     = useState(null);
  const [gate, setGate]             = useState({ visible: false, label: '' });
  const userId = user?.id;

  const load = useCallback(async () => {
    if (!userId) { setLoading(false); setRefreshing(false); return; }
    const [inv, d] = await Promise.all([
      getInventory(userId),
      getDevice(userId).catch(() => null),
    ]);
    // Remove any compartments that no longer exist in the device (e.g. C5, C6
    // from an older 6-slot build). Silent fire-and-forget — no await needed.
    Object.keys(inv).forEach(slot => {
      if (!SLOTS.includes(slot)) updateCompartment(userId, slot, null);
    });
    setInventory(inv);
    setDevice(d);
    setLoading(false); setRefreshing(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  async function handleSave(slot, data) {
    await updateCompartment(userId, slot, data);
    setEditSlot(null); load();
  }
  async function handleClear(slot) {
    Alert.alert('Clear', `Remove medication from ${slot}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: async () => { await updateCompartment(userId, slot, null); load(); } },
    ]);
  }
  // Off-schedule manual dispense. Same command path the scheduled Dispense uses;
  // the device rotates the carousel to the right compartment, then ejects.
  function handleDispenseNow(slot) {
    const c = inventory[slot];
    if (!c) return;
    const rot = rotationLabel(device?.currentCompartment, slot);
    Alert.alert(
      'Dispense Now',
      `${rot ? rot + '\n\n' : ''}Dispense ${c.dose} ${c.drug} from ${slot}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Dispense', onPress: async () => {
            try {
              await sendDispenseCommand(userId, slot);
              // Open the fingerprint gate — device asks for a finger before dispensing.
              setGate({ visible: true, label: `${c.drug} · ${slot}`, compartment: slot });
            } catch (e) {
              Alert.alert('Error', 'Could not send the command. Check the device connection.');
            }
          } },
      ]
    );
  }

  if (!user || loading) return <LoadingView />;

  const filled   = SLOTS.filter(s => inventory[s]);
  const lowStock = filled.filter(s => inventory[s].count / inventory[s].capacity < 0.2);
  const expiring = filled.filter(s => {
    if (!inventory[s]?.expiry) return false;
    const exp = new Date(inventory[s].expiry + '-01');
    return (exp - new Date()) / (1000*60*60*24*30) < 2;
  });

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bg }}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={Colors.accent} />}>
        <ScreenEnter>
        <View style={styles.header}>
          <Text style={styles.title}>Inventory</Text>
          <Text style={styles.sub}>4 compartments · {filled.length} active</Text>
        </View>
        <View style={{ flexDirection: 'row' }}>
          <StatCard label="In stock"  value={`${filled.length}`}    valueColor={Colors.green}                              sub="slots"    accentColor={Colors.green} />
          <View style={{ width: 10 }} />
          <StatCard label="Low stock" value={`${lowStock.length}`}  valueColor={lowStock.length > 0 ? Colors.red : Colors.text}   sub="refill"   accentColor={Colors.red} />
          <View style={{ width: 10 }} />
          <StatCard label="Expiring"  value={`${expiring.length}`}  valueColor={expiring.length > 0 ? Colors.amber : Colors.text} sub="< 60 days" accentColor={Colors.amber} />
        </View>
        {lowStock.length > 0 && (
          <Animated.View entering={FadeIn.duration(280)} style={styles.alert}>
            <Text style={styles.alertText}>⚠  Low stock: {lowStock.map(s => inventory[s].drug).join(', ')}</Text>
          </Animated.View>
        )}
        <Text style={styles.groupLabel}>Compartments</Text>
        <Card>
          {SLOTS.map((slot, i) => {
            const c = inventory[slot];
            return (
              <Animated.View key={slot} layout={Layout.springify().damping(20)}>
                {c ? (
                  <View style={styles.filledRow}>
                  <Press
                    onPress={() => setEditSlot(slot)}
                    onLongPress={() => handleClear(slot)}
                    haptic="light"
                    scaleTo={0.99}
                    style={[styles.slot, { flex: 1 }]}
                  >
                    <View style={[styles.slotId, { backgroundColor: (c.color || Colors.accent) + '18' }]}>
                      <Text style={[styles.slotIdTxt, { color: c.color || Colors.accent }]}>{slot}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.slotName}>{c.drug}</Text>
                      <Text style={styles.slotDose}>{c.dose} · expires {c.expiry}</Text>
                      <View style={styles.barWrap}>
                        <View style={[styles.bar, {
                          width: `${Math.round(c.count/c.capacity*100)}%`,
                          backgroundColor: c.count/c.capacity < 0.2 ? Colors.red : c.count/c.capacity < 0.5 ? Colors.amber : Colors.green
                        }]} />
                      </View>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <Text style={[styles.slotCount, { color: c.count/c.capacity < 0.2 ? Colors.red : Colors.text }]}>{c.count}</Text>
                      <Text style={styles.slotLeft}>left</Text>
                      <Badge label={c.count/c.capacity < 0.2 ? 'Low' : 'Good'} type={c.count/c.capacity < 0.2 ? 'low' : 'good'} />
                    </View>
                  </Press>
                    <Press
                      onPress={() => handleDispenseNow(slot)}
                      haptic="medium"
                      scaleTo={0.92}
                      style={styles.dispenseSlotBtn}
                    >
                      <Text style={styles.dispenseSlotTxt}>Dispense</Text>
                    </Press>
                  </View>
                ) : (
                  <Press
                    onPress={() => setEditSlot(slot)}
                    haptic="light"
                    scaleTo={0.99}
                    style={[styles.slot, { opacity: 0.65 }]}
                  >
                    <View style={[styles.slotId, { backgroundColor: Colors.bgAlt }]}>
                      <Text style={[styles.slotIdTxt, { color: Colors.textSubtle }]}>{slot}</Text>
                    </View>
                    <Text style={styles.emptyTxt}>Empty — tap to add medication</Text>
                    <Text style={{ color: Colors.accent, fontSize: 22, fontWeight: '300' }}>＋</Text>
                  </Press>
                )}
                {i < SLOTS.length - 1 && <Divider inset={Spacing.lg} />}
              </Animated.View>
            );
          })}
        </Card>
        </ScreenEnter>
      </ScrollView>
      <EditModal slot={editSlot} existing={editSlot ? inventory[editSlot] : null}
        visible={!!editSlot} onClose={() => setEditSlot(null)} onSave={handleSave} />
      <FingerprintGate
        visible={gate.visible}
        userId={userId}
        label={gate.label}
        compartment={gate.compartment}
        onClose={() => { setGate({ visible: false, label: '' }); load(); }}
      />
    </View>
  );
}

function EditModal({ slot, existing, visible, onClose, onSave }) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const [drug, setDrug]   = useState('');
  const [dose, setDose]   = useState('');
  const [count, setCount] = useState('');
  const [expiry, setExpiry]= useState('');
  const [saving, setSaving]= useState(false);

  useEffect(() => {
    if (existing) { setDrug(existing.drug||''); setDose(existing.dose||''); setCount(String(existing.count||'')); setExpiry(existing.expiry||''); }
    else { setDrug(''); setDose(''); setCount(''); setExpiry(''); }
  }, [existing, visible]);

  async function save() {
    if (!drug || !dose || !count) return;
    setSaving(true);
    await onSave(slot, { drug, dose, count: parseInt(count), capacity: 50, expiry, form:'tablet', color: Colors.accent });
    setSaving(false);
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={`${existing ? 'Edit' : 'Add'} ${slot || ''}`}>
      <SheetBody>
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Medication Name</Text>
          <TextInput style={styles.input} value={drug} onChangeText={setDrug}
            placeholder="e.g. Metformin" placeholderTextColor={Colors.textSubtle} />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Dose</Text>
          <DosePicker value={dose} onChange={setDose} />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Tablet Count</Text>
          <TextInput style={styles.input} value={count} onChangeText={setCount}
            placeholder="e.g. 30" placeholderTextColor={Colors.textSubtle} keyboardType="numeric" />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Expiry Date</Text>
          <DatePicker value={expiry} onChange={setExpiry} />
        </View>
      </SheetBody>
      <SheetFooter>
        <GhostButton label="Cancel" onPress={onClose} style={{ flex: 1 }} />
        <View style={{ width: 10 }} />
        <PrimaryButton label="Save" onPress={save} loading={saving} style={{ flex: 2 }} />
      </SheetFooter>
    </Sheet>
  );
}

function makeStyles(C) {
  return StyleSheet.create({
    content:  { padding: Spacing.lg, paddingBottom: 90, gap: Spacing.md },
    header:   { paddingTop: Spacing.xl },
    title:    { fontSize: 28, fontWeight: '300', color: C.text, letterSpacing: 0.3 },
    sub:      { fontSize: 13, color: C.textMuted, marginTop: 2 },
    alert:    { backgroundColor: C.redBg, borderRadius: Radii.md, borderWidth: 1, borderColor: C.red+'30', padding: Spacing.md },
    alertText:{ fontSize: 12, color: C.red },
    groupLabel:{ fontSize: 11, fontWeight:'500', color: C.textSubtle, textTransform:'uppercase', letterSpacing:0.8, marginTop: Spacing.sm, marginBottom: Spacing.sm },
    filledRow:{ flexDirection: 'row', alignItems: 'center' },
    dispenseSlotBtn: { backgroundColor: C.accent, borderRadius: Radii.full, paddingVertical: 8, paddingHorizontal: 14, marginRight: Spacing.lg },
    dispenseSlotTxt: { color: '#fff', fontSize: 12, fontWeight: '600' },
    slot:     { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: Spacing.lg, gap: Spacing.md },
    slotId:   { width: 36, height: 36, borderRadius: Radii.sm, alignItems: 'center', justifyContent: 'center' },
    slotIdTxt:{ fontSize: 12, fontWeight: '600' },
    slotName: { fontSize: 13, fontWeight: '500', color: C.text },
    slotDose: { fontSize: 11, color: C.textMuted, marginBottom: 5 },
    barWrap:  { height: 5, backgroundColor: C.bgAlt, borderRadius: 3, overflow: 'hidden' },
    bar:      { height: '100%', borderRadius: 3 },
    slotCount:{ fontSize: 18, fontWeight: '600' },
    slotLeft: { fontSize: 10, color: C.textSubtle },
    emptyTxt: { fontSize: 12, color: C.textSubtle, flex: 1 },
    field:      { marginBottom: Spacing.xl },
    fieldLabel: { fontSize: 11, fontWeight: '500', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 10 },
    input:      { backgroundColor: C.bgCard, borderRadius: Radii.md, borderWidth: 1, borderColor: C.border, paddingHorizontal: Spacing.md, paddingVertical: 13, fontSize: 15, color: C.text },
  });
}
