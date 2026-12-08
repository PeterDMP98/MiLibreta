import { Linking } from 'react-native';

import i18n, { initI18n } from '../i18n';
import type {
  CurrencyCode,
  DebtorWithBalance,
  SupportedLanguage,
  Transaction,
} from '../types/models';
import { formatCents } from '../utils/currency';
import { formatRelativeDate } from '../utils/date';
import { extractDigits } from '../utils/text';

const MAX_RECENT_MOVEMENTS = 5;

/**
 * Normalizes a debtor's phone number for WhatsApp URLs.
 * - Preserves numbers that explicitly start with `+` or `00`.
 * - Prepends `defaultCountryCode` to local numbers (avoiding double-prefixing).
 * - Returns `null` when no phone digits exist.
 */
export function normalizeWhatsAppPhone(
  phone: string | null | undefined,
  defaultCountryCode: string,
): string | null {
  if (!phone) {
    return null;
  }

  const trimmed = phone.trim();
  const digits = extractDigits(trimmed);
  if (!digits) {
    return null;
  }

  if (trimmed.startsWith('+')) {
    return digits;
  }

  if (trimmed.startsWith('00') && digits.length > 4) {
    return digits.slice(2);
  }

  const cleanCountryCode = extractDigits(defaultCountryCode);
  if (!cleanCountryCode) {
    return digits;
  }

  // Avoid double-prefixing if user already entered country code without `+` (e.g. 573001234567)
  if (digits.startsWith(cleanCountryCode) && digits.length > 10) {
    return digits;
  }

  return `${cleanCountryCode}${digits}`;
}

export interface BuildWhatsAppSummaryParams {
  debtor: DebtorWithBalance;
  transactions: Transaction[];
  currencyCode: CurrencyCode;
  language: SupportedLanguage;
}

export function buildWhatsAppSummaryMessage({
  debtor,
  transactions,
  currencyCode,
  language,
}: BuildWhatsAppSummaryParams): string {
  initI18n(language);
  const t = i18n.getFixedT(language);

  const lines: string[] = [
    t('whatsapp.greeting', { name: debtor.name }),
    '',
    t('whatsapp.summaryHeader'),
  ];

  if (debtor.balance > 0) {
    lines.push(
      t('whatsapp.currentBalanceLine', {
        balance: formatCents(debtor.balance, currencyCode),
      }),
    );
  } else if (debtor.balance < 0) {
    lines.push(
      t('whatsapp.creditBalanceLine', {
        balance: formatCents(debtor.balance, currencyCode, { absolute: true }),
      }),
    );
  } else {
    lines.push(t('whatsapp.settledBalanceLine'));
  }

  const recent = transactions.slice(0, MAX_RECENT_MOVEMENTS);
  if (recent.length > 0) {
    lines.push('', t('whatsapp.recentMovementsHeader'));
    for (const tx of recent) {
      const dateLabel = formatRelativeDate(tx.occurred_at, language, {
        today: t('common.today'),
        yesterday: t('common.yesterday'),
      });
      const typeLabel =
        tx.type === 'debt' ? t('debtor.debtTag') : t('debtor.paymentTag');
      const amountLabel = formatCents(tx.amount, currencyCode);

      lines.push(
        t('whatsapp.movementLine', {
          date: dateLabel,
          type: typeLabel,
          amount: amountLabel,
          detail: tx.detail,
        }),
      );
    }
  }

  lines.push('', t('whatsapp.footer'));
  return lines.join('\n');
}

export interface WhatsAppUrlTargets {
  primaryUrl: string;
  fallbackUrl: string;
}

export function buildWhatsAppUrls(
  message: string,
  normalizedPhone: string | null,
): WhatsAppUrlTargets {
  const encoded = encodeURIComponent(message);

  if (normalizedPhone) {
    return {
      primaryUrl: `https://wa.me/${normalizedPhone}?text=${encoded}`,
      fallbackUrl: `whatsapp://send?phone=${normalizedPhone}&text=${encoded}`,
    };
  }

  return {
    primaryUrl: `whatsapp://send?text=${encoded}`,
    fallbackUrl: `https://api.whatsapp.com/send?text=${encoded}`,
  };
}

export interface OpenWhatsAppSummaryParams extends BuildWhatsAppSummaryParams {
  defaultCountryCode: string;
}

export async function openWhatsAppSummary(
  params: OpenWhatsAppSummaryParams,
): Promise<boolean> {
  const message = buildWhatsAppSummaryMessage(params);
  const normalizedPhone = normalizeWhatsAppPhone(
    params.debtor.phone,
    params.defaultCountryCode,
  );
  const { primaryUrl, fallbackUrl } = buildWhatsAppUrls(message, normalizedPhone);

  try {
    await Linking.openURL(primaryUrl);
    return true;
  } catch {
    try {
      await Linking.openURL(fallbackUrl);
      return true;
    } catch {
      return false;
    }
  }
}
