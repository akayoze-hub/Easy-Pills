// components/TimePicker.jsx  — pure RN scroll-wheel, works inside any Modal
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Radii, Spacing } from '../constants/theme';
import { useAuth } from '../services/AuthContext';
import { useColors } from '../hooks/useColors';

const ITEM_H  = 48;
const VISIBLE = 3; // rows shown at once (selected in middle)
const H       = ITEM_H * VISIBLE;

const HOURS_12 = ['1','2','3','4','5','6','7','8','9','10','11','12'];
const HOURS_24 = ['00','01','02','03','04','05','06','07','08','09','10','11','12','13','14','15','16','17','18','19','20','21','22','23'];
const MINUTES  = ['00','05','10','15','20','25','30','35','40','45','50','55'];
const PERIODS  = ['AM','PM'];

function parseTime12(str) {
  const [h, m] = str.split(':').map(Number);
  return {
    hI: (h % 12 || 12) - 1,
    mI: Math.min(Math.round(m / 5), 11),
    pI: h >= 12 ? 1 : 0,
  };
}

function parseTime24(str) {
  const [h, m] = str.split(':').map(Number);
  return {
    hI: h,
    mI: Math.min(Math.round(m / 5), 11),
  };
}

function buildTime12(hI, mI, pI) {
  const h12 = hI + 1;
  const h24 = PERIODS[pI] === 'AM' ? (h12 === 12 ? 0 : h12) : (h12 === 12 ? 12 : h12 + 12);
  return `${h24.toString().padStart(2, '0')}:${(mI * 5).toString().padStart(2, '0')}`;
}

function buildTime24(hI, mI) {
  return `${hI.toString().padStart(2, '0')}:${(mI * 5).toString().padStart(2, '0')}`;
}

function fmt12(str) {
  const [h, m] = str.split(':').map(Number);
  return `${h % 12 || 12}:${m.toString().padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

function fmt24(str) {
  const [h, m] = str.split(':').map(Number);
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

function Column({ items, selectedIndex, onSelect, styles }) {
  const ref = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => {
      ref.current?.scrollTo({ y: selectedIndex * ITEM_H, animated: false });
    }, 80);
    return () => clearTimeout(t);
  }, []);

  const lastIdx = useRef(selectedIndex);

  function onScroll(e) {
    const idx = Math.round(e.nativeEvent.contentOffset.y / ITEM_H);
    const clamped = Math.max(0, Math.min(idx, items.length - 1));
    if (clamped !== lastIdx.current) {
      lastIdx.current = clamped;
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
        <TouchableOpacity
          key={item}
          style={styles.colItem}
          onPress={() => {
            ref.current?.scrollTo({ y: i * ITEM_H, animated: true });
            onSelect(i);
          }}
          activeOpacity={0.6}
        >
          <Text style={[styles.colText, i === selectedIndex && styles.colTextSelected]}>
            {item}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

export function TimePicker({ value, onChange }) {
  const { user } = useAuth();
  const Colors = useColors();
  const use24 = user?.timeFormat === '24h';
  const [open, setOpen] = useState(false);

  const styles = useMemo(() => makeStyles(Colors), [Colors]);

  // 12h state
  const { hI: initH12, mI: initM12, pI: initP } = parseTime12(value);
  const [hI12, setHI12] = useState(initH12);
  const [mI12, setMI12] = useState(initM12);
  const [pI,   setPI]   = useState(initP);

  // 24h state
  const { hI: initH24, mI: initM24 } = parseTime24(value);
  const [hI24, setHI24] = useState(initH24);
  const [mI24, setMI24] = useState(initM24);

  const label = use24 ? fmt24(value) : fmt12(value);

  return (
    <View>
      <TouchableOpacity style={styles.btn} onPress={() => setOpen(o => !o)} activeOpacity={0.75}>
        <Text style={styles.btnText}>{label}</Text>
        <Text style={styles.chevron}>{open ? '▲' : '▼'}</Text>
      </TouchableOpacity>

      {open && (
        <View style={styles.wheel}>
          <View style={styles.band} pointerEvents="none" />

          {use24 ? (
            <>
              <Column
                items={HOURS_24}
                selectedIndex={hI24}
                onSelect={i => { setHI24(i); onChange(buildTime24(i, mI24)); }}
                styles={styles}
              />
              <Text style={styles.colon}>:</Text>
              <Column
                items={MINUTES}
                selectedIndex={mI24}
                onSelect={i => { setMI24(i); onChange(buildTime24(hI24, i)); }}
                styles={styles}
              />
            </>
          ) : (
            <>
              <Column
                items={HOURS_12}
                selectedIndex={hI12}
                onSelect={i => { setHI12(i); onChange(buildTime12(i, mI12, pI)); }}
                styles={styles}
              />
              <Text style={styles.colon}>:</Text>
              <Column
                items={MINUTES}
                selectedIndex={mI12}
                onSelect={i => { setMI12(i); onChange(buildTime12(hI12, i, pI)); }}
                styles={styles}
              />
              <Column
                items={PERIODS}
                selectedIndex={pI}
                onSelect={i => { setPI(i); onChange(buildTime12(hI12, mI12, i)); }}
                styles={styles}
              />
            </>
          )}
        </View>
      )}
    </View>
  );
}

function makeStyles(C) {
  return StyleSheet.create({
    btn:     { flexDirection: 'row', alignItems: 'center', backgroundColor: C.bg, borderRadius: Radii.sm, borderWidth: 1, borderColor: C.border, paddingHorizontal: Spacing.md, paddingVertical: 13 },
    btnText: { flex: 1, fontSize: 16, fontWeight: '500', color: C.accent },
    chevron: { fontSize: 10, color: C.textMuted },

    wheel: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: C.bgCard,
      borderRadius: Radii.md,
      borderWidth: 1,
      borderColor: C.border,
      marginTop: 8,
      height: H,
      overflow: 'hidden',
    },

    band: {
      position: 'absolute',
      top: ITEM_H,
      left: 0,
      right: 0,
      height: ITEM_H,
      backgroundColor: C.accentLight,
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: C.accent + '50',
    },

    col:             { flex: 1, height: H },
    colItem:         { height: ITEM_H, alignItems: 'center', justifyContent: 'center' },
    colText:         { fontSize: 18, color: C.textMuted },
    colTextSelected: { fontSize: 20, fontWeight: '600', color: C.accent },

    colon: { fontSize: 22, fontWeight: '300', color: C.textMuted, paddingBottom: 2 },
  });
}
