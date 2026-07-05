// components/DosePicker.jsx — type the amount, tap to pick the unit
import { useMemo } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Radii, Spacing } from '../constants/theme';
import { useColors } from '../hooks/useColors';

const UNITS = ['mg', 'mcg'];

// value: "500mg"  |  onChange: receives "500mg"
function parse(str) {
  if (!str) return { amount: '', unit: 'mg' };
  const match = str.match(/^([0-9.]*)(.*)$/);
  return {
    amount: match?.[1] ?? '',
    unit:   UNITS.includes(match?.[2]?.trim()) ? match[2].trim() : 'mg',
  };
}

export function DosePicker({ value, onChange }) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const { amount, unit } = parse(value);

  function setAmount(v) { onChange(`${v}${unit}`); }
  function setUnit(u)   { onChange(`${amount}${u}`); }

  return (
    <View style={styles.wrap}>
      <TextInput
        style={styles.input}
        value={amount}
        onChangeText={setAmount}
        placeholder="Amount"
        placeholderTextColor={Colors.textSubtle}
        keyboardType="decimal-pad"
      />
      <View style={styles.units}>
        {UNITS.map(u => (
          <TouchableOpacity
            key={u}
            style={[styles.unitBtn, u === unit && styles.unitBtnActive]}
            onPress={() => setUnit(u)}
            activeOpacity={0.7}
          >
            <Text style={[styles.unitText, u === unit && styles.unitTextActive]}>{u}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

function makeStyles(C) {
  return StyleSheet.create({
    wrap:           { gap: Spacing.sm },
    input:          { backgroundColor: C.bg, borderRadius: Radii.sm, borderWidth: 1, borderColor: C.border, paddingHorizontal: Spacing.md, paddingVertical: 13, fontSize: 16, color: C.text },
    units:          { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    unitBtn:        { paddingHorizontal: 14, paddingVertical: 8, borderRadius: Radii.full, borderWidth: 1, borderColor: C.border, backgroundColor: C.bgCard },
    unitBtnActive:  { backgroundColor: C.accent, borderColor: C.accent },
    unitText:       { fontSize: 13, fontWeight: '500', color: C.textMuted },
    unitTextActive: { color: '#fff' },
  });
}
