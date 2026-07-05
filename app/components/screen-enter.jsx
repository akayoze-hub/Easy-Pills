import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Spacing } from '../constants/theme';

/**
 * Container for screen body content.
 *
 * Originally this faded children in on mount, but on Android shadows and
 * borders render at full opacity from frame one while content is at
 * opacity 0 — so cards appear as empty outlined boxes for a moment before
 * filling in. The tab transition already provides the motion, so this is
 * now a plain layout wrapper that just enforces consistent section gap.
 */
export function ScreenEnter({ children, style }) {
  return <View style={[styles.flex, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  flex: {
    flexGrow: 1,
    width: '100%',
    gap: Spacing.xl,
  },
});
