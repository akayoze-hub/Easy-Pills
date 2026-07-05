// components/DatePicker.jsx — month + year scroll wheel for expiry dates
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Radii, Spacing } from '../constants/theme';
import { useColors } from '../hooks/useColors';

const ITEM_H  = 48;
const VISIBLE = 3;
const H       = ITEM_H * VISIBLE;

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const YEARS  = Array.from({ length: 11 }, (_, i) => String(new Date().getFullYear() + i));

// value: "YYYY-MM" string  |  onChange: receives "YYYY-MM"
function parseDate(str) {
  if (!str) return { mI: new Date().getMonth(), yI: 0 };
  const [y, m] = str.split('-').map(Number);
  const yI = YEARS.indexOf(String(y));
  return { mI: (m - 1 + 12) % 12, yI: yI < 0 ? 0 : yI };
}

function buildDate(mI, yI) {
  return `${YEARS[yI]}-${String(mI + 1).padStart(2, '0')}`;
}

function fmtDisplay(str) {
  if (!str) return 'Select date';
  const { mI, yI } = parseDate(str);
  return `${MONTHS[mI]} ${YEARS[yI]}`;
}

function Column({ items, selectedIndex, onSelect, styles }) {
  const ref     = useRef(null);
  const lastIdx = useRef(selectedIndex);

  useEffect(() => {
    const t = setTimeout(() => {
      ref.current?.scrollTo({ y: selectedIndex * ITEM_H, animated: false });
    }, 80);
    return () => clearTimeout(t);
  }, []);

  function onScroll(e) {
    const idx = Math.round(e.nativeEvent.contentOffset.y / ITEM_H);
    const c   = Math.max(0, Math.min(idx, items.length - 1));
    if (c !== lastIdx.current) {
      lastIdx.current = c;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  }

  function onEnd(e) {
    const idx = Math.round(e.nativeEvent.contentOffset.y / ITEM_H);
    onSelect(Math.max(0, Math.min(idx, items.length - 1)));
  }

  return (
    <ScrollView
      ref={ref}
      style={styles.col}
      snapToInterval={ITEM_H}
      decelerationRate="fast"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingVertical: ITEM_H }}
      onScroll={onScroll}
      scrollEventThrottle={16}
      onMomentumScrollEnd={onEnd}
      onScrollEndDrag={onEnd}
    >
      {items.map((item, i) => (
        <TouchableOpacity key={item} style={styles.colItem}
          onPress={() => { ref.current?.scrollTo({ y: i * ITEM_H, animated: true }); onSelect(i); }}
          activeOpacity={0.6}>
          <Text style={[styles.colText, i === selectedIndex && styles.colSelected]}>{item}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

export function DatePicker({ value, onChange }) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const [open, setOpen] = useState(false);
  const { mI: initM, yI: initY } = parseDate(value);
  const [mI, setMI] = useState(initM);
  const [yI, setYI] = useState(initY);

  function pick(newM, newY) { onChange(buildDate(newM, newY)); }

  return (
    <View>
      <TouchableOpacity style={styles.btn} onPress={() => setOpen(o => !o)} activeOpacity={0.75}>
        <Text style={styles.btnText}>{fmtDisplay(value)}</Text>
        <Text style={styles.chevron}>{open ? '▲' : '▼'}</Text>
      </TouchableOpacity>

      {open && (
        <View style={styles.wheel}>
          <View style={styles.band} pointerEvents="none" />
          <Column items={MONTHS} selectedIndex={mI} onSelect={i => { setMI(i); pick(i, yI); }} styles={styles} />
          <Column items={YEARS}  selectedIndex={yI} onSelect={i => { setYI(i); pick(mI, i); }} styles={styles} />
        </View>
      )}
    </View>
  );
}

function makeStyles(C) {
  return StyleSheet.create({
    btn:      { flexDirection: 'row', alignItems: 'center', backgroundColor: C.bg, borderRadius: Radii.sm, borderWidth: 1, borderColor: C.border, paddingHorizontal: Spacing.md, paddingVertical: 13 },
    btnText:  { flex: 1, fontSize: 16, fontWeight: '500', color: C.accent },
    chevron:  { fontSize: 10, color: C.textMuted },
    wheel:    { flexDirection: 'row', backgroundColor: C.bgCard, borderRadius: Radii.md, borderWidth: 1, borderColor: C.border, marginTop: 8, height: H, overflow: 'hidden' },
    band:     { position: 'absolute', top: ITEM_H, left: 0, right: 0, height: ITEM_H, backgroundColor: C.accentLight, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.accent + '50' },
    col:          { flex: 1, height: H },
    colItem:      { height: ITEM_H, alignItems: 'center', justifyContent: 'center' },
    colText:      { fontSize: 18, color: C.textMuted },
    colSelected:  { fontSize: 20, fontWeight: '600', color: C.accent },
  });
}
