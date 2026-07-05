// components/Press.jsx
// A single tap-target primitive used everywhere in the app.
//
// Replaces TouchableOpacity. Adds:
//  • spring-physics scale on press-in / release (feels tactile, not slammed)
//  • optional haptic tap on press-in (default: light)
//  • disabled / opacity handling that doesn't flicker
//  • long-press support
//
// The animated transform is applied to the Pressable itself, so the user's
// style (including positioning like position:absolute) works exactly as if
// they were using a normal View/Pressable — no extra wrapper to think about.
//
// Usage:
//   <Press onPress={...}>...</Press>
//   <Press onPress={...} haptic="medium">...</Press>
//   <Press onPress={...} haptic={false} scaleTo={0.98}>...</Press>
import React from 'react';
import { Pressable, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const SPRING = { damping: 18, stiffness: 320, mass: 0.6 };

const HAPTIC_MAP = {
  light:  Haptics.ImpactFeedbackStyle.Light,
  medium: Haptics.ImpactFeedbackStyle.Medium,
  heavy:  Haptics.ImpactFeedbackStyle.Heavy,
};

export default function Press({
  children,
  onPress,
  onLongPress,
  disabled,
  style,
  scaleTo = 0.96,
  haptic = 'light',          // 'light' | 'medium' | 'heavy' | false
  hitSlop,
  ...rest
}) {
  const scale   = useSharedValue(1);
  const opacity = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  function handlePressIn() {
    scale.value   = withSpring(scaleTo, SPRING);
    opacity.value = withTiming(0.9, { duration: 80 });
    if (haptic && Platform.OS !== 'web') {
      Haptics.impactAsync(HAPTIC_MAP[haptic] || HAPTIC_MAP.light).catch(() => {});
    }
  }

  function handlePressOut() {
    scale.value   = withSpring(1, SPRING);
    opacity.value = withTiming(1, { duration: 120 });
  }

  return (
    <AnimatedPressable
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      hitSlop={hitSlop}
      style={[style, animStyle, disabled && { opacity: 0.5 }]}
      {...rest}
    >
      {children}
    </AnimatedPressable>
  );
}
