import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radii, spacing, typography } from '../theme/tokens';
import type { TransactionType } from '../types/models';

const DEBT_CHIP_KEYS = [
  'transaction.quickChips.loan',
  'transaction.quickChips.merchandise',
  'transaction.quickChips.shortage',
  'transaction.quickChips.other',
] as const;

const PAYMENT_CHIP_KEYS = [
  'transaction.paymentQuickChips.cash',
  'transaction.paymentQuickChips.transfer',
  'transaction.paymentQuickChips.partial',
  'transaction.paymentQuickChips.full',
] as const;

export interface QuickDetailChipsProps {
  type: TransactionType;
  selectedDetail: string;
  onSelect: (label: string) => void;
}

export function QuickDetailChips({
  type,
  selectedDetail,
  onSelect,
}: QuickDetailChipsProps) {
  const { t } = useTranslation();
  const keys = type === 'payment' ? PAYMENT_CHIP_KEYS : DEBT_CHIP_KEYS;
  const activeBg = type === 'payment' ? colors.paymentSoft : colors.primarySoft;
  const activeColor = type === 'payment' ? colors.payment : colors.primary;

  return (
    <View style={styles.container}>
      {keys.map((key) => {
        const label = t(key);
        const isSelected = selectedDetail.trim().toLowerCase() === label.toLowerCase();

        return (
          <Pressable
            key={key}
            onPress={() => onSelect(label)}
            style={[
              styles.chip,
              isSelected && { backgroundColor: activeBg, borderColor: activeColor },
            ]}
            accessibilityRole="button"
          >
            <Text style={[styles.chipText, isSelected && { color: activeColor }]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.glassBorder,
  },
  chipText: {
    ...typography.captionStrong,
    color: colors.textSecondary,
  },
});
