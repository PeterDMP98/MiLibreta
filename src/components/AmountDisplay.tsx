import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { useAppStore } from '../store/useAppStore';
import { colors, typography } from '../theme/tokens';
import type { CurrencyCode } from '../types/models';
import { formatCents } from '../utils/currency';

export type AmountTone = 'auto' | 'debt' | 'payment' | 'neutral' | 'primary';
export type AmountSize = 'hero' | 'heading' | 'title' | 'body';

export interface AmountDisplayProps {
  /** Integer amount in centésimas (value * 100). */
  amountCents: number;
  currencyCode?: CurrencyCode;
  tone?: AmountTone;
  size?: AmountSize;
  showSign?: boolean;
  absolute?: boolean;
  style?: StyleProp<TextStyle>;
}

function resolveToneColor(tone: AmountTone, amountCents: number): string {
  switch (tone) {
    case 'debt':
      return colors.debt;
    case 'payment':
      return colors.payment;
    case 'primary':
      return colors.primary;
    case 'neutral':
      return colors.textPrimary;
    case 'auto':
    default:
      if (amountCents > 0) {
        return colors.debt;
      }
      return colors.payment;
  }
}

export function AmountDisplay({
  amountCents,
  currencyCode,
  tone = 'auto',
  size = 'title',
  showSign = false,
  absolute = false,
  style,
}: AmountDisplayProps) {
  const storeCurrency = useAppStore((state) => state.currencyCode);
  const activeCurrency = currencyCode ?? storeCurrency;

  const formatted = formatCents(amountCents, activeCurrency, {
    showSign,
    absolute,
  });

  const color = resolveToneColor(tone, amountCents);

  return (
    <Text
      style={[styles[size], styles.tabular, { color }, style]}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.75}
    >
      {formatted}
    </Text>
  );
}

const styles = StyleSheet.create({
  hero: {
    ...typography.balanceHero,
  },
  heading: {
    ...typography.heading,
  },
  title: {
    ...typography.title,
  },
  body: {
    ...typography.bodyStrong,
  },
  tabular: {
    fontVariant: [...typography.tabularVariant],
  },
});
