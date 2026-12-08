import type { SupportedLanguage } from '../types/models';

const LOCALE_MAP: Record<SupportedLanguage, string> = {
  es: 'es-CO',
  en: 'en-US',
};

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatRelativeDate(
  isoDate: string,
  language: SupportedLanguage,
  labels: { today: string; yesterday: string },
): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const now = new Date();
  if (isSameLocalDay(date, now)) {
    return labels.today;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameLocalDay(date, yesterday)) {
    return labels.yesterday;
  }

  return new Intl.DateTimeFormat(LOCALE_MAP[language], {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  }).format(date);
}

export function formatMovementDateTime(
  isoDate: string,
  language: SupportedLanguage,
  labels: { today: string; yesterday: string },
): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const dayPart = formatRelativeDate(isoDate, language, labels);
  const timePart = new Intl.DateTimeFormat(LOCALE_MAP[language], {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);

  return `${dayPart} · ${timePart}`;
}

export function shiftIsoByDays(isoDate: string, deltaDays: number): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString();
  }
  date.setDate(date.getDate() + deltaDays);
  return date.toISOString();
}

export function isFutureDay(isoDate: string): boolean {
  const candidate = new Date(isoDate);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);
  return candidate.getTime() > todayEnd.getTime();
}
