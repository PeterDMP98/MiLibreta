import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppStore } from '../store/useAppStore';
import { colors, radii, spacing, typography } from '../theme/tokens';
import type { SyncBadgeState } from '../types/models';

export interface SyncStatusBadgeProps {
  onPress?: () => void;
}

interface BadgeVisualConfig {
  labelKey: string;
  backgroundColor: string;
  textColor: string;
  iconName: keyof typeof Ionicons.glyphMap;
}

const BADGE_CONFIGS: Record<SyncBadgeState, BadgeVisualConfig> = {
  local: {
    labelKey: 'sync.local',
    backgroundColor: colors.neutralSoft,
    textColor: colors.textSecondary,
    iconName: 'phone-portrait-outline',
  },
  synced: {
    labelKey: 'sync.synced',
    backgroundColor: colors.paymentSoft,
    textColor: colors.payment,
    iconName: 'cloud-done-outline',
  },
  pending: {
    labelKey: 'sync.pending',
    backgroundColor: colors.primarySoft,
    textColor: colors.primary,
    iconName: 'cloud-upload-outline',
  },
  syncing: {
    labelKey: 'sync.syncing',
    backgroundColor: colors.primarySoft,
    textColor: colors.primary,
    iconName: 'sync-outline',
  },
  error: {
    labelKey: 'sync.error',
    backgroundColor: colors.debtSoft,
    textColor: colors.debt,
    iconName: 'alert-circle-outline',
  },
};

export function SyncStatusBadge({ onPress }: SyncStatusBadgeProps) {
  const { t } = useTranslation();
  const syncBadgeState = useAppStore((state) => state.syncBadgeState);
  const config = BADGE_CONFIGS[syncBadgeState];

  const content = (
    <View style={[styles.pill, { backgroundColor: config.backgroundColor }]}>
      <Ionicons name={config.iconName} size={13} color={config.textColor} />
      <Text style={[styles.label, { color: config.textColor }]}>{t(config.labelKey)}</Text>
    </View>
  );

  if (!onPress) {
    return content;
  }

  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button">
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
  },
  label: {
    ...typography.micro,
  },
});
