// components/FingerprintGate.jsx
//
// Shown after the user taps "Dispense". It listens to the device's live
// dispense status and walks the user through the fingerprint check:
//   "Place your finger…"  →  "Verified — dispensing"  or  "Not recognized".
//
// The device drives the states by writing to commands/dispense:
//   status:"pending" + stage:"place_finger"  → ask for finger
//   status:"done"   + result:"dispensed"     → success
//   status:"done"   + result:"denied"        → rejected
import React, { useEffect, useState, useRef } from 'react';
import { Modal, View, Text, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '../hooks/useColors';
import { listenDispenseStatus, decrementCompartmentCount } from '../services/db';
import { Radii, Spacing } from '../constants/theme';
import Press from './Press';

export default function FingerprintGate({ visible, userId, label, compartment, onClose }) {
  const C = useColors();
  const [state, setState] = useState('waiting');   // waiting | ok | denied
  const [msg, setMsg]     = useState('Place your finger on the device sensor');
  const countedRef = useRef(false);   // ensure we decrement inventory only once per dispense

  useEffect(() => {
    if (!visible || !userId) return;
    setState('waiting');
    setMsg('Connecting to the device…');
    countedRef.current = false;
    const unsub = listenDispenseStatus(userId, (cmd) => {
      if (cmd.status === 'pending') {
        setMsg(cmd.stage === 'place_finger'
          ? 'Place your finger on the device sensor'
          : 'Connecting to the device…');
      } else if (cmd.status === 'done') {
        if (cmd.result === 'denied') { setState('denied'); setMsg('Fingerprint not recognized'); }
        else {
          setState('ok'); setMsg('Verified — dispensing');
          // On a successful dispense, drop the compartment's tablet count by one (once).
          if (!countedRef.current && compartment) {
            countedRef.current = true;
            decrementCompartmentCount(userId, compartment).catch(() => {});
          }
        }
      }
    });
    return unsub;
  }, [visible, userId, compartment]);

  const color = state === 'denied' ? C.red : state === 'ok' ? C.green : C.accent;
  const icon  = state === 'denied' ? 'close-circle' : state === 'ok' ? 'checkmark-circle' : 'finger-print';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: C.bgCard, borderColor: C.border }]}>
          <View style={[styles.ring, { borderColor: color + '50', backgroundColor: color + '14' }]}>
            <Ionicons name={icon} size={48} color={color} />
          </View>
          {label ? <Text style={[styles.label, { color: C.textMuted }]}>{label}</Text> : null}
          <Text style={[styles.msg, { color: C.text }]}>{msg}</Text>
          <Press onPress={onClose} haptic="light" style={[styles.btn, { borderColor: C.border }]}>
            <Text style={{ color: C.accent, fontSize: 15, fontWeight: '500' }}>
              {state === 'waiting' ? 'Cancel' : 'Close'}
            </Text>
          </Press>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  card: { width: '100%', maxWidth: 340, borderRadius: Radii.xl, borderWidth: 1, padding: Spacing.xl, alignItems: 'center', gap: Spacing.md },
  ring: { width: 100, height: 100, borderRadius: 50, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.sm },
  label: { fontSize: 13 },
  msg: { fontSize: 17, fontWeight: '500', textAlign: 'center' },
  btn: { marginTop: Spacing.sm, paddingVertical: 10, paddingHorizontal: 24, borderRadius: Radii.sm, borderWidth: 1 },
});
