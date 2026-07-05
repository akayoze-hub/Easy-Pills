// components/AnimatedNumber.jsx
// Smoothly counts to a target number when value changes.
// Useful for stat cards (taken count, streak, battery, etc.).
import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import {
  useSharedValue,
  withTiming,
  useAnimatedReaction,
  runOnJS,
  Easing,
} from 'react-native-reanimated';

export default function AnimatedNumber({
  value = 0,
  duration = 600,
  format = (n) => String(Math.round(n)),
  style,
  ...rest
}) {
  const v = useSharedValue(0);
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    v.value = withTiming(Number(value) || 0, {
      duration,
      easing: Easing.out(Easing.cubic),
    });
  }, [value, duration]);

  useAnimatedReaction(
    () => v.value,
    (current) => { runOnJS(setDisplay)(current); },
    []
  );

  return <Text style={style} {...rest}>{format(display)}</Text>;
}
