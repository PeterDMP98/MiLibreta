import type { CurrencyCode } from '../types/models';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  decimals: 0 | 2;
  thousandsSeparator: '.' | ',';
  decimalSeparator: ',' | '.';
}

export const CURRENCY_CONFIGS: Record<CurrencyCode, CurrencyConfig> = {
  COP: {
    code: 'COP',
    symbol: '$',
    decimals: 0,
    thousandsSeparator: '.',
    decimalSeparator: ',',
  },
  USD: {
    code: 'USD',
    symbol: '$',
    decimals: 2,
    thousandsSeparator: ',',
    decimalSeparator: '.',
  },
  MXN: {
    code: 'MXN',
    symbol: '$',
    decimals: 2,
    thousandsSeparator: ',',
    decimalSeparator: '.',
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    decimals: 2,
    thousandsSeparator: '.',
    decimalSeparator: ',',
  },
  PEN: {
    code: 'PEN',
    symbol: 'S/',
    decimals: 2,
    thousandsSeparator: ',',
    decimalSeparator: '.',
  },
};

export const SUPPORTED_CURRENCIES: CurrencyCode[] = ['COP', 'USD', 'MXN', 'EUR', 'PEN'];

export function getCurrencyConfig(code: CurrencyCode): CurrencyConfig {
  return CURRENCY_CONFIGS[code] ?? CURRENCY_CONFIGS.COP;
}

function addThousandsSeparator(digits: string, separator: '.' | ','): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

export interface FormatAmountOptions {
  /** Show explicit `+` or `-` prefix for non-zero values. */
  showSign?: boolean;
  /** Render the absolute value without a minus sign. */
  absolute?: boolean;
}

/**
 * Formats an integer amount stored in centésimas (value * 100) for display.
 * Uses pure integer arithmetic to avoid any floating-point rounding drift.
 */
export function formatCents(
  cents: number,
  currencyCode: CurrencyCode,
  options: FormatAmountOptions = {},
): string {
  const config = getCurrencyConfig(currencyCode);
  const safeCents = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  const isNegative = safeCents < 0;
  const absCents = Math.abs(safeCents);

  const wholePart = Math.floor(absCents / 100);
  const fractionalPart = absCents % 100;

  const formattedWhole = addThousandsSeparator(String(wholePart), config.thousandsSeparator);
  const formattedNumber =
    config.decimals === 2
      ? `${formattedWhole}${config.decimalSeparator}${String(fractionalPart).padStart(2, '0')}`
      : formattedWhole;

  let signPrefix = '';
  if (!options.absolute) {
    if (isNegative) {
      signPrefix = '-';
    } else if (options.showSign && absCents > 0) {
      signPrefix = '+';
    }
  }

  return `${signPrefix}${config.symbol}${formattedNumber}`;
}

/**
 * Formats a monetary text input live as the user types, adding thousands separators
 * (e.g. COP: "100" -> "100", "1000" -> "1.000", "8000000" -> "8.000.000";
 * USD: "1250.5" -> "1,250.5", "1250.50" -> "1,250.50").
 */
export function formatEditableAmountInput(
  rawInput: string,
  currencyCode: CurrencyCode,
): string {
  const config = getCurrencyConfig(currencyCode);

  if (config.decimals === 0) {
    const digitsOnly = rawInput.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
    if (!digitsOnly) {
      return '';
    }
    const capped = digitsOnly.slice(0, 12);
    return addThousandsSeparator(capped, config.thousandsSeparator);
  }

  // For 2-decimal currencies, recognize the currency's decimal separator (or the alternative
  // if the user types `.` or `,` for decimals when no thousands separator ambiguity exists).
  const cleaned = rawInput.replace(/[^\d.,]/g, '');
  if (!cleaned) {
    return '';
  }

  // Determine whether the user typed a decimal separator at the end or with <= 2 fractional digits
  const decSep = config.decimalSeparator;
  const altSep = decSep === '.' ? ',' : '.';

  let sepIndex = cleaned.lastIndexOf(decSep);
  if (sepIndex === -1) {
    const altIndex = cleaned.lastIndexOf(altSep);
    if (altIndex !== -1) {
      const afterAlt = cleaned.slice(altIndex + 1);
      // Treat alternate separator as decimal only when user is actively typing decimals (0..2 digits after it)
      // and it's not an already-formatted thousands group of 3 digits.
      if (afterAlt.length <= 2) {
        sepIndex = altIndex;
      }
    }
  }

  if (sepIndex !== -1) {
    const rawWhole = cleaned
      .slice(0, sepIndex)
      .replace(/[^\d]/g, '')
      .replace(/^0+(?=\d)/, '')
      .slice(0, 10);
    const rawFrac = cleaned.slice(sepIndex + 1).replace(/[^\d]/g, '').slice(0, 2);
    const formattedWhole = rawWhole
      ? addThousandsSeparator(rawWhole, config.thousandsSeparator)
      : '0';
    return `${formattedWhole}${decSep}${rawFrac}`;
  }

  const digitsOnly = cleaned.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '').slice(0, 10);
  if (!digitsOnly) {
    return '';
  }
  return addThousandsSeparator(digitsOnly, config.thousandsSeparator);
}

/**
 * Parses a user-entered monetary string into a positive integer in centésimas (value * 100).
 * Returns `null` if the input is empty, invalid, or <= 0.
 *
 * Examples:
 * - COP (0 decimals): "15.000" -> 1500000, "15000" -> 1500000
 * - USD (2 decimals): "12.50" -> 1250, "12,5" -> 1250, "1,250.75" -> 125075
 */
export function parseDisplayAmountToCents(
  rawInput: string,
  currencyCode: CurrencyCode,
): number | null {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return null;
  }

  const config = getCurrencyConfig(currencyCode);

  if (config.decimals === 0) {
    const digitsOnly = trimmed.replace(/[^\d]/g, '');
    if (!digitsOnly) {
      return null;
    }
    const whole = Number.parseInt(digitsOnly, 10);
    if (!Number.isSafeInteger(whole) || whole <= 0) {
      return null;
    }
    const cents = whole * 100;
    return Number.isSafeInteger(cents) ? cents : null;
  }

  // For 2-decimal currencies, allow either `.` or `,` as the last decimal separator.
  const cleaned = trimmed.replace(/[^\d.,]/g, '');
  if (!cleaned) {
    return null;
  }

  const lastDot = cleaned.lastIndexOf('.');
  const lastComma = cleaned.lastIndexOf(',');
  const lastSepIndex = Math.max(lastDot, lastComma);

  let wholeStr = cleaned;
  let fracStr = '';

  if (lastSepIndex !== -1) {
    const afterSep = cleaned.slice(lastSepIndex + 1);
    const beforeSep = cleaned.slice(0, lastSepIndex);
    if (afterSep.length > 0 && afterSep.length <= 2) {
      wholeStr = beforeSep.replace(/[^\d]/g, '');
      fracStr = afterSep.replace(/[^\d]/g, '');
    } else if (afterSep.length === 0) {
      wholeStr = beforeSep.replace(/[^\d]/g, '');
      fracStr = '00';
    } else {
      wholeStr = cleaned.replace(/[^\d]/g, '');
      fracStr = '';
    }
  } else {
    wholeStr = cleaned.replace(/[^\d]/g, '');
  }

  const normalizedWhole = wholeStr.length > 0 ? Number.parseInt(wholeStr, 10) : 0;
  const paddedFrac = fracStr.padEnd(2, '0').slice(0, 2);
  const normalizedFrac = Number.parseInt(paddedFrac || '0', 10);

  if (!Number.isSafeInteger(normalizedWhole) || !Number.isSafeInteger(normalizedFrac)) {
    return null;
  }

  const totalCents = normalizedWhole * 100 + normalizedFrac;
  if (!Number.isSafeInteger(totalCents) || totalCents <= 0) {
    return null;
  }

  return totalCents;
}

/**
 * Converts stored integer centésimas into a formatted editable string for text inputs
 * (with thousands separators so amounts like 8.000.000 remain immediately legible).
 */
export function centsToEditableString(cents: number, currencyCode: CurrencyCode): string {
  const config = getCurrencyConfig(currencyCode);
  const absCents = Math.abs(Math.trunc(cents));
  const wholePart = Math.floor(absCents / 100);
  const fractionalPart = absCents % 100;
  const formattedWhole = addThousandsSeparator(String(wholePart), config.thousandsSeparator);

  if (config.decimals === 0 || fractionalPart === 0) {
    return formattedWhole;
  }

  return `${formattedWhole}${config.decimalSeparator}${String(fractionalPart).padStart(2, '0')}`;
}
