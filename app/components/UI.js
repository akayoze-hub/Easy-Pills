import React, { useEffect } from 'react';
import { View, Text, ActivityIndicator, StyleSheet, Platform } from 'react-native';
import Animated, {
  useSharedValue, useAnimatedStyle, withRepeat, withTiming, withDelay, Easing,
} from 'react-native-reanimated';
import { useColors } from '../hooks/useColors';
import Press from './Press';

// ── Card ─────────────────────────────────────────────────────────────────────
// Clip children so row backgrounds respect the rounded corners. Android
// `elevation` is intentionally NOT set: combined with overflow:hidden +
// borderRadius it causes a one-frame outline flash before the corner mask
// is applied. iOS gets a subtle shadow via shadow* props.
export function Card({ children, style }) {
  const C = useColors();
  return (
    <View
      style={[
        {
          backgroundColor: C.bgCard,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: C.border,
          overflow: 'hidden',
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.05,
          shadowRadius: 8,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

// ── Section header ──────────────────────────────────────────────────────────
export function SectionHeader({ title, action, onAction }) {
  const C = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12 }}>
      <Text style={{ fontSize: 13, fontWeight: '500', color: C.text, letterSpacing: 0.2 }}>{title}</Text>
      {action ? (
        <Press onPress={onAction} haptic="light" hitSlop={8}>
          <Text style={{ fontSize: 12, color: C.accent, fontWeight: '500' }}>{action}</Text>
        </Press>
      ) : null}
    </View>
  );
}

// ── Buttons ─────────────────────────────────────────────────────────────────
export function PrimaryButton({ label, onPress, loading, style, disabled }) {
  const C = useColors();
  return (
    <Press
      onPress={onPress}
      disabled={loading || disabled}
      haptic="medium"
      scaleTo={0.97}
      style={[
        {
          backgroundColor: C.accent,
          borderRadius: 12,
          paddingVertical: 14,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: C.accent,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.18,
          shadowRadius: 8,
          elevation: 3,
        },
        style,
      ]}
    >
      {loading
        ? <ActivityIndicator color="#fff" size="small" />
        : <Text style={{ fontSize: 15, fontWeight: '600', color: '#fff', letterSpacing: 0.2 }}>{label}</Text>}
    </Press>
  );
}

export function GhostButton({ label, onPress, style, disabled }) {
  const C = useColors();
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      haptic="light"
      scaleTo={0.97}
      style={[
        {
          borderRadius: 12,
          borderWidth: 1,
          borderColor: C.borderMd,
          paddingVertical: 12,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'transparent',
        },
        style,
      ]}
    >
      <Text style={{ fontSize: 14, fontWeight: '500', color: C.textMuted }}>{label}</Text>
    </Press>
  );
}

// ── Badge ───────────────────────────────────────────────────────────────────
export function Badge({ label, type = 'default' }) {
  const C = useColors();
  const map = {
    taken:    { bg: C.greenBg,    text: C.green },
    missed:   { bg: C.redBg,      text: C.red },
    upcoming: { bg: C.accentLight, text: C.accentDark },
    pending:  { bg: C.amberBg,    text: C.amber },
    low:      { bg: C.redBg,      text: C.red },
    good:     { bg: C.greenBg,    text: C.green },
    default:  { bg: C.bgAlt,      text: C.textMuted },
  };
  const c = map[type] || map.default;
  return (
    <View style={{ borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start', backgroundColor: c.bg }}>
      <Text style={{ fontSize: 10, fontWeight: '600', color: c.text, letterSpacing: 0.2 }}>{label}</Text>
    </View>
  );
}

// ── Avatar ──────────────────────────────────────────────────────────────────
export function Avatar({ initials, color, size = 40 }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size/2, backgroundColor: color+'22', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontWeight: '600', color, fontSize: size*0.35 }}>{initials}</Text>
    </View>
  );
}

// ── Loading view ────────────────────────────────────────────────────────────
// Three pulsing dots with staggered phase. Subtle, calming.
export function LoadingView() {
  const C = useColors();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <PulseDot color={C.accent} delay={0}   />
        <PulseDot color={C.accent} delay={160} />
        <PulseDot color={C.accent} delay={320} />
      </View>
    </View>
  );
}

function PulseDot({ color, delay }) {
  const s = useSharedValue(0.5);
  const o = useSharedValue(0.3);
  useEffect(() => {
    s.value = withDelay(delay, withRepeat(
      withTiming(1, { duration: 700, easing: Easing.inOut(Easing.quad) }),
      -1, true,
    ));
    o.value = withDelay(delay, withRepeat(
      withTiming(1, { duration: 700, easing: Easing.inOut(Easing.quad) }),
      -1, true,
    ));
  }, [delay]);

  const style = useAnimatedStyle(() => ({
    transform: [{ scale: s.value }],
    opacity:   o.value,
  }));

  return (
    <Animated.View
      style={[
        { width: 10, height: 10, borderRadius: 5, backgroundColor: color },
        style,
      ]}
    />
  );
}

// ── Divider ─────────────────────────────────────────────────────────────────
// Hairline divider — lighter than the previous version so cards feel airy.
export function Divider({ inset = 0 }) {
  const C = useColors();
  return (
    <View style={{
      height: StyleSheet.hairlineWidth,
      backgroundColor: C.border,
      marginLeft: inset,
      opacity: 0.7,
    }} />
  );
}

// ── Stat card ───────────────────────────────────────────────────────────────
export function StatCard({ label, value, valueColor, sub, accentColor }) {
  const C = useColors();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: C.bgCard,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: C.border,
        paddingVertical: 16,
        paddingHorizontal: 8,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 4,
        elevation: 1,
        overflow: 'hidden',
      }}
    >
      {accentColor ? (
        <View style={{
          position: 'absolute',
          top: 0, left: 0, right: 0,
          height: 3,
          backgroundColor: accentColor,
          opacity: 0.85,
        }} />
      ) : null}
      <Text
        numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}
        style={{
          fontSize: 24, fontWeight: '300',
          color: valueColor || accentColor || C.text,
          lineHeight: 28, textAlign: 'center', width: '100%',
        }}
      >
        {value}
      </Text>
      {sub ? (
        <Text numberOfLines={1} style={{ fontSize: 9, fontWeight: '600', color: C.textSubtle, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 4, textAlign: 'center' }}>{sub}</Text>
      ) : null}
      <Text numberOfLines={1} style={{ fontSize: 9, fontWeight: '500', color: C.textSubtle, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: sub ? 1 : 4, textAlign: 'center' }}>{label}</Text>
    </View>
  );
}
