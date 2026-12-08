/**
 * Normalizes a string for case-insensitive and accent/diacritic-insensitive search
 * (e.g. "Ángel Núñez" -> "angel nunez", "Sofía" -> "sofia").
 */
export function normalizeForSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function extractDigits(value: string): string {
  return value.replace(/[^\d]/g, '');
}
