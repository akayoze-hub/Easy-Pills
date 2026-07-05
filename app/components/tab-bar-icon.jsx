import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useSharedValue, useAnimatedStyle, withSpring, withTiming, interpolate, Extrapolation,
} from 'react-native-reanimated';
import { useColors } from '../hooks/useColors';

/** Ionicons: inactive (outline) → active (filled) */
const ICONS = {
  home:      ['home-outline',        'home'],
  inventory: ['medkit-outline',      'medkit'],
  schedule:  ['calendar-outline',    'calendar'],
  access:    ['lock-closed-outline', 'lock-closed'],
  profile:   ['person-outline',      'person'],
  patients:  ['people-outline',      'people'],
};

const SPRING = { damping: 14, stiffness: 220, mass: 0.6 };

/**
 * @param {'home'|'inventory'|'schedule'|'access'|'profile'|'patients'} tab
 */
export function TabBarIcon({ focused, tab, label }) {
  const C = useColors();
  const [nameInactive, nameActive] = ICONS[tab];
  const t = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    // Spring on activation gives a tiny bounce; ease-out on deactivation is calm.
    if (focused) {
      t.value = withSpring(1, SPRING);
    } else {
      t.value = withTiming(0, { duration: 180 });
    }
  }, [focused]);

  const inactiveStyle = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 1], [1, 0], Extrapolation.CLAMP),
  }));
  const activeStyle = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [
      { scale: interpolate(t.value, [0, 1], [0.85, 1.05], Extrapolation.CLAMP) },
    ],
  }));
  const dotStyle = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [{ scale: interpolate(t.value, [0, 1], [0.4, 1], Extrapolation.CLAMP) }],
  }));

  return (
    <View style={styles.tabItem}>
      <View style={styles.iconStack}>
        <Animated.View style={[styles.iconLayer, inactiveStyle]}>
          <Ionicons name={nameInactive} size={22} color={C.textSubtle} />
        </Animated.View>
        <Animated.View style={[styles.iconLayerTop, activeStyle]}>
          <Ionicons name={nameActive} size={22} color={C.accent} />
        </Animated.View>
      </View>
      <Animated.View style={[styles.tabDot, { backgroundColor: C.accent }, dotStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconStack: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconLayer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconLayerTop: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 1,
  },
});
