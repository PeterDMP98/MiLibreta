import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { colors, radii, spacing, typography } from '../theme/tokens';

const QUICK_CHIP_KEYS = [
  'transaction.quickChips.loan',
  'transaction.quickChips.merchandise',
  'transaction.quickChips.shortage',
  'transaction.quickChips.other',
] as const;

export interface QuickDetailChipsProps {
  selectedDetail: string;
  onSelect: (label: string) => void;
}

export function QuickDetailChips({ selectedDetail, onSelect }: QuickDetailChipsProps) {
  const { t } = useTranslation();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
    >
      {QUICK_CHIP_KEYS.map((key) => {
        const label = t(key);
        const isSelected = selectedDetail.trim().toLowerCase() === label.toLowerCase();

        return (
          <Pressable
            key={key}
            onPress={() => onSelect(label)}
            style={[styles.chip, isSelected && styles.chipSelected]}
            accessibilityRole="button"
          >
            <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.glassAndroid,
    borderWidth: 1,
    borderColor: colors.glassBorder,
  },
  chipSelected: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  chipText: {
    ...typography.captionStrong,
    color: colors.textSecondary,
  },
  chipTextSelected: {
    color: colors.primary,
  },
});
