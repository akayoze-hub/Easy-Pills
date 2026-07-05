// components/PagedTabs.jsx
//
// Horizontal-pager tab layout with a synced bottom bar.
//
// Why not ScrollView + pagingEnabled:
//   On Android, RN's `pagingEnabled` is implemented in JS — finger tracking
//   feels stiff and the snap only happens after release. On iOS it's native
//   and smooth. To get smooth finger-glued tracking on BOTH platforms, we
//   roll a custom pager on top of Reanimated + Gesture Handler, both of
//   which run on the UI thread.
//
// Features:
//   • Glued-to-finger tracking with rubber-band at edges
//   • Velocity-aware snap (fast flick = next page even from a short drag)
//   • Spring physics on settle, both for taps and for swipe-release
//   • Active-index updates as the rounded page changes, so the tab bar
//     lights up partway through the swipe (not just at settle).
//   • Inner vertical ScrollViews still work: we only claim the gesture
//     after 10px of horizontal movement and yield if vertical comes first.
//
// Usage:
//   <PagedTabs
//     tabs={[
//       { name: 'home', label: 'Home', icon: 'home', component: HomeScreen },
//       ...
//     ]}
//   />
import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedReaction,
  withSpring,
  runOnJS,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useColors } from '../hooks/useColors';
import { TabBarIcon } from './tab-bar-icon';
import Press from './Press';

// Tuned for paging: stiff enough to land quickly, damped enough not to overshoot.
const SPRING = { damping: 28, stiffness: 180, mass: 0.7 };
// Pixels-per-second beyond which we treat a finger lift as a flick.
const FLICK_VELOCITY = 500;

export default function PagedTabs({ tabs, initialIndex = 0 }) {
  const C = useColors();
  const { width: SCREEN_W } = useWindowDimensions();
  const N = tabs.length;
  const minX = -(N - 1) * SCREEN_W;

  // translateX of the inner row. 0 = first tab, -SCREEN_W = second, ...
  const translateX = useSharedValue(-initialIndex * SCREEN_W);
  const startX     = useSharedValue(-initialIndex * SCREEN_W);
  const [activeIndex, setActiveIndex] = useState(initialIndex);

  // Drive activeIndex from translateX, but only fire setState when the rounded
  // page changes — so the bar updates *during* the swipe without thrashing.
  useAnimatedReaction(
    () => {
      const page = Math.round(-translateX.value / SCREEN_W);
      if (page < 0) return 0;
      if (page > N - 1) return N - 1;
      return page;
    },
    (idx, prev) => {
      if (idx !== prev) runOnJS(setActiveIndex)(idx);
    },
    [N, SCREEN_W]
  );

  const pan = Gesture.Pan()
    // Only claim the gesture after meaningful horizontal travel — lets the
    // inner vertical ScrollViews scroll normally.
    .activeOffsetX([-10, 10])
    .failOffsetY([-15, 15])
    .onStart(() => {
      startX.value = translateX.value;
    })
    .onUpdate((e) => {
      'worklet';
      let x = startX.value + e.translationX;
      // Rubber-band at edges so it never feels like you hit a wall.
      if (x > 0)        x = x / 3;
      else if (x < minX) x = minX + (x - minX) / 3;
      translateX.value = x;
    })
    .onEnd((e) => {
      'worklet';
      const startPage  = Math.round(-startX.value     / SCREEN_W);
      const currentPg  =          -translateX.value   / SCREEN_W;
      let target       = Math.round(currentPg);
      const v          = e.velocityX;

      // Flick assist: if the user did a quick flick but only dragged a little,
      // still advance one page in the direction of the flick.
      if (v < -FLICK_VELOCITY && target <= startPage && startPage < N - 1) {
        target = startPage + 1;
      } else if (v > FLICK_VELOCITY && target >= startPage && startPage > 0) {
        target = startPage - 1;
      }

      if (target < 0)     target = 0;
      if (target > N - 1) target = N - 1;

      translateX.value = withSpring(-target * SCREEN_W, SPRING, undefined);
    });

  const goTo = useCallback((i) => {
    translateX.value = withSpring(-i * SCREEN_W, SPRING);
  }, [SCREEN_W]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <GestureDetector gesture={pan}>
        <Animated.View
          style={[
            { flex: 1, flexDirection: 'row', width: N * SCREEN_W },
            animStyle,
          ]}
        >
          {tabs.map((tab) => {
            const Screen = tab.component;
            return (
              <View key={tab.name} style={{ width: SCREEN_W, flex: 1 }}>
                <Screen />
              </View>
            );
          })}
        </Animated.View>
      </GestureDetector>

      <View
        style={[
          styles.tabBar,
          { backgroundColor: C.bgCard, borderTopColor: C.border },
        ]}
      >
        {tabs.map((tab, i) => (
          <Press
            key={tab.name}
            onPress={() => goTo(i)}
            haptic="light"
            scaleTo={0.9}
            style={styles.tabItem}
          >
            <TabBarIcon focused={activeIndex === i} tab={tab.icon} label={tab.label} />
            <Text
              numberOfLines={1}
              style={{
                fontSize: 11,
                fontWeight: '500',
                marginTop: 2,
                color: activeIndex === i ? C.accent : C.textSubtle,
              }}
            >
              {tab.label}
            </Text>
          </Press>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    height: 78,
    paddingTop: 8,
    paddingBottom: 14,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
