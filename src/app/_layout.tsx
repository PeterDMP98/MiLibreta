import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { countPendingSyncRecords } from '../db/debtorRepo';
import { getAppSettings, initDatabase } from '../db/sqlite';
import { changeAppLanguage, detectDeviceLanguage, initI18n } from '../i18n';
import { restoreActiveSession } from '../services/supabase';
import { triggerBackgroundSync } from '../services/syncEngine';
import { useAppStore } from '../store/useAppStore';
import { colors, layout, radii, spacing, typography } from '../theme/tokens';

// Initialize i18next synchronously before first render to prevent react-i18next warnings.
initI18n(detectDeviceLanguage());

export default function RootLayout() {
  const { t } = useTranslation();
  const hydrateSettings = useAppStore((state) => state.hydrateSettings);
  const setSyncStatus = useAppStore((state) => state.setSyncStatus);
  const setSession = useAppStore((state) => state.setSession);

  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState(false);

  const bootstrap = useCallback(async () => {
    setInitError(false);
    try {
      const deviceLang = detectDeviceLanguage();

      await initDatabase();
      const settings = await getAppSettings(deviceLang);
      await changeAppLanguage(settings.language);
      hydrateSettings(settings);

      const pendingCount = await countPendingSyncRecords();
      setSyncStatus({
        badgeState: settings.sync_enabled
          ? pendingCount > 0
            ? 'pending'
            : 'synced'
          : 'local',
        pendingCount,
        error: null,
      });

      setReady(true);

      // Non-blocking session restore and background sync when cloud sync is enabled
      if (settings.sync_enabled) {
        void restoreActiveSession()
          .then((session) => {
            if (session) {
              setSession({ businessId: session.businessId, userEmail: session.email });
              triggerBackgroundSync();
            }
          })
          .catch(() => {
            // Keep app responsive offline; sync will retry later.
          });
      }
    } catch {
      initI18n(detectDeviceLanguage());
      setInitError(true);
    }
  }, [hydrateSettings, setSession, setSyncStatus]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  if (initError) {
    return (
      <View style={styles.bootContainer}>
        <StatusBar style="dark" />
        <Text style={styles.errorText}>{t('errors.databaseInit')}</Text>
        <Pressable style={styles.retryButton} onPress={() => void bootstrap()}>
          <Text style={styles.retryButtonText}>{t('common.retry')}</Text>
        </Pressable>
      </View>
    );
  }

  if (!ready) {
    return (
      <View style={styles.bootContainer}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.backgroundStart },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="debtor/[id]" />
        <Stack.Screen
          name="debtor/form"
          options={{
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="modal/transaction"
          options={{
            presentation: 'modal',
          }}
        />
      </Stack>
    </>
  );
}

const styles = StyleSheet.create({
  bootContainer: {
    flex: 1,
    backgroundColor: colors.backgroundStart,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
  errorText: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  retryButton: {
    minHeight: layout.minTouchTarget,
    minWidth: layout.minTouchTarget * 3,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.control,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryButtonText: {
    ...typography.bodyStrong,
    color: colors.white,
  },
});
