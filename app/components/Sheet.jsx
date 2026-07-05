// components/Sheet.jsx
// Smooth bottom-sheet replacement for the default Modal slam.
//
// • Backdrop fades in
// • Sheet slides up with a spring (feels native, not stamped)
// • Drag handle visible at top
// • Swipe down OR tap backdrop to dismiss
// • Keyboard-friendly (avoidsKeyboard on iOS via KeyboardAvoidingView)
//
// Usage:
//   <Sheet visible={open} onClose={() => setOpen(false)} title="Edit Time">
//     <SheetBody>...content...</SheetBody>
//     <SheetFooter>
//       <GhostButton .../>  <PrimaryButton .../>
//     </SheetFooter>
//   </Sheet>
import React, { useEffect, useState } from 'react';
import {
  Modal, View, Text, StyleSheet, Pressable,
  KeyboardAvoidingView, Platform, useWindowDimensions, ScrollView,
} from 'react-native';
import Animated, {
  useSharedValue, useAnimatedStyle, withTiming, withSpring,
  runOnJS, interpolate, Extrapolation,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useColors } from '../hooks/useColors';
import { Radii, Spacing } from '../constants/theme';

const SPRING = { damping: 22, stiffness: 220, mass: 0.7 };

export function Sheet({ visible, onClose, title, children, maxHeightPct = 0.9 }) {
  const C = useColors();
  const { height: winH } = useWindowDimensions();
  const sheetH = winH * maxHeightPct;
  const translateY = useSharedValue(sheetH);
  // Keep the Modal mounted while the slide-out animation runs.
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      // small tick so the Modal is laid out before we spring in
      requestAnimationFrame(() => {
        translateY.value = withSpring(0, SPRING);
      });
    } else if (mounted) {
      translateY.value = withTiming(sheetH, { duration: 240 }, (finished) => {
        if (finished) runOnJS(setMounted)(false);
      });
    }
  }, [visible, sheetH]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      translateY.value,
      [0, sheetH],
      [1, 0],
      Extrapolation.CLAMP,
    ),
  }));

  const pan = Gesture.Pan()
    .onUpdate(e => {
      translateY.value = Math.max(0, e.translationY);
    })
    .onEnd(e => {
      if (e.translationY > 120 || e.velocityY > 800) {
        runOnJS(onClose)();
      } else {
        translateY.value = withSpring(0, SPRING);
      }
    });

  if (!mounted) return null;

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={StyleSheet.absoluteFill}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]} />
        </Pressable>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.kbAvoid}
          pointerEvents="box-none"
        >
          <GestureDetector gesture={pan}>
            <Animated.View
              style={[
                styles.sheet,
                {
                  backgroundColor: C.bg,
                  height: sheetH,
                  borderColor: C.border,
                },
                sheetStyle,
              ]}
            >
              <View style={styles.handleWrap}>
                <View style={[styles.handle, { backgroundColor: C.borderMd }]} />
              </View>

              {title ? (
                <View style={[styles.header, { borderBottomColor: C.border }]}>
                  <Text style={[styles.title, { color: C.text }]}>{title}</Text>
                  <Pressable onPress={onClose} hitSlop={10}>
                    <Text style={[styles.close, { color: C.textMuted }]}>✕</Text>
                  </Pressable>
                </View>
              ) : null}

              {children}
            </Animated.View>
          </GestureDetector>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

export function SheetBody({ children, style }) {
  return (
    <ScrollView
      style={[{ flex: 1 }, style]}
      contentContainerStyle={{ padding: Spacing.xl, paddingBottom: Spacing.xxl }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

export function SheetFooter({ children }) {
  const C = useColors();
  return (
    <View style={[styles.footer, { borderTopColor: C.border, backgroundColor: C.bg }]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(0,0,0,0.45)' },
  kbAvoid:  { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius:  Radii.xl,
    borderTopRightRadius: Radii.xl,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 24,
  },
  handleWrap: { alignItems: 'center', paddingTop: 8, paddingBottom: 4 },
  handle:    { width: 40, height: 4, borderRadius: 2, opacity: 0.6 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: 10,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
  },
  title: { fontSize: 20, fontWeight: '400', letterSpacing: 0.3 },
  close: { fontSize: 18 },
  footer: {
    flexDirection: 'row',
    padding: Spacing.lg,
    borderTopWidth: 1,
  },
});
