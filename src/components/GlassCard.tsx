import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, glass, radii, spacing } from '../theme/tokens';

export interface GlassCardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  /**
   * Disables native BlurView even on iOS (recommended inside long FlatLists
   * to keep scrolling at a solid 60 FPS).
   */
  disableBlur?: boolean;
  /** Removes default internal padding when custom padding is preferred. */
  noPadding?: boolean;
}

/**
 * Uniform light-glassmorphism surface shared by all cards across MiLibreta.
 * - iOS: subtle native blur (intensity 24) with translucent white surface.
 * - Android / scrollable list items: crisp translucent surface without heavy blur.
 */
export function GlassCard({
  children,
  style,
  contentStyle,
  disableBlur = false,
  noPadding = false,
}: GlassCardProps) {
  const useIosBlur = Platform.OS === 'ios' && !disableBlur;

  return (
    <View style={[styles.shadowWrapper, style]}>
      <View
        style={[
          styles.surface,
          useIosBlur ? styles.surfaceIos : styles.surfaceFallback,
        ]}
      >
        {useIosBlur ? (
          <BlurView
            intensity={glass.iosBlurIntensity}
            tint="light"
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <View style={[!noPadding && styles.padded, contentStyle]}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadowWrapper: {
    borderRadius: radii.card,
    shadowColor: colors.glassShadow,
    shadowOffset: glass.shadowOffset,
    shadowOpacity: glass.shadowOpacity,
    shadowRadius: glass.shadowRadius,
    elevation: glass.androidElevation,
  },
  surface: {
    borderRadius: radii.card,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
    overflow: 'hidden',
  },
  surfaceIos: {
    backgroundColor: colors.glassIos,
  },
  surfaceFallback: {
    backgroundColor: colors.glassAndroid,
  },
  padded: {
    padding: spacing.md,
  },
});
