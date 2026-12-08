import { create } from 'zustand';

import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type CurrencyCode,
  type DebtorFilter,
  type SupportedLanguage,
  type SyncBadgeState,
} from '../types/models';

export interface AppStoreState {
  // Home filters
  searchQuery: string;
  debtorFilter: DebtorFilter;

  // Persisted settings mirrored in memory
  language: SupportedLanguage;
  currencyCode: CurrencyCode;
  defaultCountryCode: string;
  syncEnabled: boolean;
  lastSyncAt: string | null;
  pinEnabled: boolean;
  biometricsEnabled: boolean;

  // Runtime sync & session status
  syncBadgeState: SyncBadgeState;
  pendingSyncCount: number;
  syncError: string | null;
  businessId: string | null;
  userEmail: string | null;

  // Monotonic counter bumped whenever SQLite data mutates
  dataVersion: number;

  // Actions
  setSearchQuery: (query: string) => void;
  setDebtorFilter: (filter: DebtorFilter) => void;
  hydrateSettings: (settings: AppSettings) => void;
  setLanguage: (language: SupportedLanguage) => void;
  setCurrencyCode: (currencyCode: CurrencyCode) => void;
  setDefaultCountryCode: (countryCode: string) => void;
  setSyncEnabled: (enabled: boolean) => void;
  setLastSyncAt: (isoTimestamp: string | null) => void;
  setPinEnabled: (enabled: boolean) => void;
  setBiometricsEnabled: (enabled: boolean) => void;
  setSyncStatus: (params: {
    badgeState: SyncBadgeState;
    pendingCount?: number;
    error?: string | null;
  }) => void;
  setSession: (params: { businessId: string | null; userEmail: string | null }) => void;
  bumpDataVersion: () => void;
}

export const useAppStore = create<AppStoreState>((set) => ({
  searchQuery: '',
  debtorFilter: 'all',

  language: DEFAULT_APP_SETTINGS.language,
  currencyCode: DEFAULT_APP_SETTINGS.currency_code,
  defaultCountryCode: DEFAULT_APP_SETTINGS.default_country_code,
  syncEnabled: DEFAULT_APP_SETTINGS.sync_enabled,
  lastSyncAt: DEFAULT_APP_SETTINGS.last_sync_at,
  pinEnabled: DEFAULT_APP_SETTINGS.pin_enabled,
  biometricsEnabled: DEFAULT_APP_SETTINGS.biometrics_enabled,

  syncBadgeState: 'local',
  pendingSyncCount: 0,
  syncError: null,
  businessId: null,
  userEmail: null,

  dataVersion: 0,

  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setDebtorFilter: (debtorFilter) => set({ debtorFilter }),

  hydrateSettings: (settings) =>
    set((state) => ({
      language: settings.language,
      currencyCode: settings.currency_code,
      defaultCountryCode: settings.default_country_code,
      syncEnabled: settings.sync_enabled,
      lastSyncAt: settings.last_sync_at,
      pinEnabled: settings.pin_enabled,
      biometricsEnabled: settings.biometrics_enabled,
      syncBadgeState: settings.sync_enabled
        ? state.pendingSyncCount > 0
          ? 'pending'
          : 'synced'
        : 'local',
    })),

  setLanguage: (language) => set({ language }),
  setCurrencyCode: (currencyCode) => set({ currencyCode }),
  setDefaultCountryCode: (defaultCountryCode) => set({ defaultCountryCode }),
  setSyncEnabled: (syncEnabled) =>
    set((state) => ({
      syncEnabled,
      syncBadgeState: syncEnabled
        ? state.pendingSyncCount > 0
          ? 'pending'
          : 'synced'
        : 'local',
    })),
  setLastSyncAt: (lastSyncAt) => set({ lastSyncAt }),
  setPinEnabled: (pinEnabled) => set({ pinEnabled }),
  setBiometricsEnabled: (biometricsEnabled) => set({ biometricsEnabled }),

  setSyncStatus: ({ badgeState, pendingCount, error }) =>
    set((state) => ({
      syncBadgeState: badgeState,
      pendingSyncCount: pendingCount ?? state.pendingSyncCount,
      syncError: error === undefined ? state.syncError : error,
    })),

  setSession: ({ businessId, userEmail }) => set({ businessId, userEmail }),

  bumpDataVersion: () => set((state) => ({ dataVersion: state.dataVersion + 1 })),
}));
