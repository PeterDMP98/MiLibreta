import * as Localization from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import type { SupportedLanguage } from '../types/models';
import en from './locales/en.json';
import es from './locales/es.json';

export const resources = {
  es: { translation: es },
  en: { translation: en },
} as const;

export function detectDeviceLanguage(): SupportedLanguage {
  const locales = Localization.getLocales();
  const primaryCode = locales[0]?.languageCode?.toLowerCase();
  return primaryCode === 'en' ? 'en' : 'es';
}

let initialized = false;

export function initI18n(preferredLanguage?: SupportedLanguage): typeof i18n {
  if (initialized) {
    if (preferredLanguage && i18n.language !== preferredLanguage) {
      void i18n.changeLanguage(preferredLanguage);
    }
    return i18n;
  }

  const initialLanguage = preferredLanguage ?? detectDeviceLanguage();

  void i18n.use(initReactI18next).init({
    resources,
    lng: initialLanguage,
    fallbackLng: 'es',
    interpolation: {
      escapeValue: false,
    },
  });

  initialized = true;
  return i18n;
}

export async function changeAppLanguage(language: SupportedLanguage): Promise<void> {
  if (!initialized) {
    initI18n(language);
    return;
  }
  await i18n.changeLanguage(language);
}

export default i18n;
