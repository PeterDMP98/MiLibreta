import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { GlassCard } from '../components/GlassCard';
import { PinPromptModal, type PinPromptMode } from '../components/PinPromptModal';
import { ScreenBackground } from '../components/ScreenBackground';
import { SyncStatusBadge } from '../components/SyncStatusBadge';
import { countPendingSyncRecords } from '../db/debtorRepo';
import { setAppSetting } from '../db/sqlite';
import { changeAppLanguage } from '../i18n';
import {
  hasConfiguredPin,
  isBiometricsAvailable,
} from '../services/securityService';
import {
  isSupabaseConfigured,
  signInWithEmail,
  signOutFromSupabase,
  signUpWithEmail,
} from '../services/supabase';
import { syncNow } from '../services/syncEngine';
import { useAppStore } from '../store/useAppStore';
import { colors, glass, layout, radii, spacing, typography } from '../theme/tokens';
import type { CurrencyCode, SupportedLanguage } from '../types/models';
import { formatCents, SUPPORTED_CURRENCIES } from '../utils/currency';
import { formatMovementDateTime } from '../utils/date';

const SAMPLE_CENTS = 1500000;

export default function SettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();

  const language = useAppStore((state) => state.language);
  const currencyCode = useAppStore((state) => state.currencyCode);
  const defaultCountryCode = useAppStore((state) => state.defaultCountryCode);
  const syncEnabled = useAppStore((state) => state.syncEnabled);
  const lastSyncAt = useAppStore((state) => state.lastSyncAt);
  const syncBadgeState = useAppStore((state) => state.syncBadgeState);
  const syncError = useAppStore((state) => state.syncError);
  const userEmail = useAppStore((state) => state.userEmail);
  const businessId = useAppStore((state) => state.businessId);
  const pinEnabled = useAppStore((state) => state.pinEnabled);
  const biometricsEnabled = useAppStore((state) => state.biometricsEnabled);

  const setLanguage = useAppStore((state) => state.setLanguage);
  const setCurrencyCode = useAppStore((state) => state.setCurrencyCode);
  const setDefaultCountryCode = useAppStore((state) => state.setDefaultCountryCode);
  const setSyncEnabled = useAppStore((state) => state.setSyncEnabled);
  const setSession = useAppStore((state) => state.setSession);
  const setSyncStatus = useAppStore((state) => state.setSyncStatus);
  const setPinEnabled = useAppStore((state) => state.setPinEnabled);
  const setBiometricsEnabled = useAppStore((state) => state.setBiometricsEnabled);

  const [countryInput, setCountryInput] = useState(defaultCountryCode);
  const [currencyPickerVisible, setCurrencyPickerVisible] = useState(false);
  const [storageTab, setStorageTab] = useState<'local' | 'cloud'>(
    syncEnabled ? 'cloud' : 'local',
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [pinConfigured, setPinConfigured] = useState(false);
  const [biometricsSupported, setBiometricsSupported] = useState(false);
  const [pinModal, setPinModal] = useState<{
    visible: boolean;
    mode: PinPromptMode;
    intent: 'enable' | 'disable' | 'change_verify' | 'change_setup';
  }>({ visible: false, mode: 'setup', intent: 'enable' });

  useEffect(() => {
    let cancelled = false;
    void Promise.all([hasConfiguredPin(), isBiometricsAvailable()]).then(
      ([hasPin, bioOk]) => {
        if (!cancelled) {
          setPinConfigured(hasPin);
          setBiometricsSupported(bioOk);
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const supabaseReady = isSupabaseConfigured();
  const isSignedIn = Boolean(businessId && userEmail);

  const handleLanguageChange = async (nextLang: SupportedLanguage) => {
    setLanguage(nextLang);
    await changeAppLanguage(nextLang);
    await setAppSetting('language', nextLang);
  };

  const handleCurrencyChange = async (nextCurrency: CurrencyCode) => {
    setCurrencyCode(nextCurrency);
    await setAppSetting('currency_code', nextCurrency);
  };

  const handleCountryCodeChange = (raw: string) => {
    const digitsOnly = raw.replace(/[^\d]/g, '').slice(0, 4);
    setCountryInput(digitsOnly);
    setDefaultCountryCode(digitsOnly);
    void setAppSetting('default_country_code', digitsOnly);
  };

  const handleSelectLocalMode = async () => {
    setStorageTab('local');
    setAuthError(null);
    setSyncEnabled(false);
    await setAppSetting('sync_enabled', false);
    const pendingCount = await countPendingSyncRecords();
    setSyncStatus({ badgeState: 'local', pendingCount, error: null });
  };

  const handleSelectCloudMode = async () => {
    setStorageTab('cloud');
    setAuthError(null);
    if (isSignedIn) {
      setSyncEnabled(true);
      await setAppSetting('sync_enabled', true);
      void handleSyncNow(true);
    }
  };

  const handleAuth = async (mode: 'signIn' | 'signUp') => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setAuthError(t('settings.authMissingFields'));
      return;
    }
    if (password.length < 6) {
      setAuthError(t('settings.authPasswordMinLength'));
      return;
    }

    setAuthError(null);
    setAuthBusy(true);
    try {
      if (mode === 'signIn') {
        const session = await signInWithEmail(trimmedEmail, password);
        setSession({ businessId: session.businessId, userEmail: session.email });
        setSyncEnabled(true);
        await setAppSetting('sync_enabled', true);
        setPassword('');
        await syncNow();
      } else {
        const result = await signUpWithEmail(trimmedEmail, password);
        if (result.requiresEmailConfirmation || !result.session) {
          Alert.alert(t('common.appName'), t('settings.authAccountCreated'));
          setPassword('');
          return;
        }
        setSession({
          businessId: result.session.businessId,
          userEmail: result.session.email,
        });
        setSyncEnabled(true);
        await setAppSetting('sync_enabled', true);
        setPassword('');
        await syncNow();
      }
    } catch (error: unknown) {
      setAuthError(error instanceof Error ? error.message : t('errors.generic'));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSyncNow = async (silent = false) => {
    setSyncBusy(true);
    try {
      await syncNow();
      if (!silent) {
        Alert.alert(t('common.appName'), t('settings.syncSuccess'));
      }
    } catch {
      if (!silent) {
        Alert.alert(t('common.appName'), t('errors.offlineSync'));
      }
    } finally {
      setSyncBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOutFromSupabase();
      setSession({ businessId: null, userEmail: null });
      setSyncEnabled(false);
      await setAppSetting('sync_enabled', false);
      setStorageTab('local');
      const pendingCount = await countPendingSyncRecords();
      setSyncStatus({ badgeState: 'local', pendingCount, error: null });
    } catch {
      Alert.alert(t('common.appName'), t('errors.generic'));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleTogglePinProtection = async (nextEnabled: boolean) => {
    if (nextEnabled) {
      if (pinConfigured) {
        setPinEnabled(true);
        await setAppSetting('pin_enabled', true);
      } else {
        setPinModal({ visible: true, mode: 'setup', intent: 'enable' });
      }
      return;
    }

    // Disabling protection requires verifying the existing PIN first
    if (pinConfigured) {
      setPinModal({ visible: true, mode: 'verify', intent: 'disable' });
    } else {
      setPinEnabled(false);
      setBiometricsEnabled(false);
      await setAppSetting('pin_enabled', false);
      await setAppSetting('biometrics_enabled', false);
    }
  };

  const handleConfigureOrChangePin = () => {
    if (pinConfigured) {
      setPinModal({ visible: true, mode: 'verify', intent: 'change_verify' });
    } else {
      setPinModal({ visible: true, mode: 'setup', intent: 'enable' });
    }
  };

  const handlePinModalSuccess = async () => {
    const intent = pinModal.intent;
    setPinModal((prev) => ({ ...prev, visible: false }));

    if (intent === 'enable') {
      setPinConfigured(true);
      setPinEnabled(true);
      await setAppSetting('pin_enabled', true);
      Alert.alert(t('common.appName'), t('security.pinSaved'));
      return;
    }

    if (intent === 'disable') {
      setPinEnabled(false);
      setBiometricsEnabled(false);
      await setAppSetting('pin_enabled', false);
      await setAppSetting('biometrics_enabled', false);
      return;
    }

    if (intent === 'change_verify') {
      setPinModal({ visible: true, mode: 'setup', intent: 'change_setup' });
      return;
    }

    if (intent === 'change_setup') {
      setPinConfigured(true);
      Alert.alert(t('common.appName'), t('security.pinSaved'));
    }
  };

  const handleToggleBiometrics = async (nextEnabled: boolean) => {
    if (nextEnabled && !biometricsSupported) {
      Alert.alert(t('settings.securitySection'), t('settings.biometricsUnavailable'));
      return;
    }
    setBiometricsEnabled(nextEnabled);
    await setAppSetting('biometrics_enabled', nextEnabled);
  };

  const lastSyncLabel = lastSyncAt
    ? t('sync.lastSync', {
        date: formatMovementDateTime(lastSyncAt, language, {
          today: t('common.today'),
          yesterday: t('common.yesterday'),
        }),
      })
    : t('sync.neverSynced');

  return (
    <ScreenBackground>
      {/* Top Bar */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.headerIconButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
        >
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>{t('settings.title')}</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Language */}
        <GlassCard contentStyle={styles.sectionCard}>
          <Text style={styles.sectionTitle}>{t('settings.languageSection')}</Text>
          <View style={styles.segmentRow}>
            {(
              [
                { code: 'es', label: t('settings.languageSpanish') },
                { code: 'en', label: t('settings.languageEnglish') },
              ] as const
            ).map((option) => {
              const active = language === option.code;
              return (
                <Pressable
                  key={option.code}
                  onPress={() => void handleLanguageChange(option.code)}
                  style={[styles.optionPill, active && styles.optionPillActive]}
                  accessibilityRole="button"
                >
                  <Text
                    style={[styles.optionPillText, active && styles.optionPillTextActive]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </GlassCard>

        {/* Storage & Cloud Sync */}
        <GlassCard contentStyle={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, styles.sectionTitleFlex]}>
              {t('settings.storageSection')}
            </Text>
            <View style={styles.badgeWrapper}>
              <SyncStatusBadge />
            </View>
          </View>

          <View style={styles.segmentRow}>
            <Pressable
              onPress={() => void handleSelectLocalMode()}
              style={[
                styles.optionPill,
                storageTab === 'local' && styles.optionPillActive,
              ]}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.optionPillText,
                  storageTab === 'local' && styles.optionPillTextActive,
                ]}
              >
                {t('settings.localMode')}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void handleSelectCloudMode()}
              style={[
                styles.optionPill,
                storageTab === 'cloud' && styles.optionPillActive,
              ]}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.optionPillText,
                  storageTab === 'cloud' && styles.optionPillTextActive,
                ]}
              >
                {t('settings.syncMode')}
              </Text>
            </Pressable>
          </View>

          {storageTab === 'local' ? (
            <Text style={styles.helperText}>{t('settings.localModeDescription')}</Text>
          ) : !supabaseReady ? (
            <Text style={styles.helperText}>{t('settings.syncNotConfigured')}</Text>
          ) : isSignedIn ? (
            <View style={styles.syncAccountBlock}>
              <Text style={styles.fieldLabel}>
                {t('settings.signedInAs', { email: userEmail })}
              </Text>
              <Text style={styles.helperText}>{lastSyncLabel}</Text>
              {syncError ? <Text style={styles.errorText}>{syncError}</Text> : null}

              <View style={styles.syncButtonsRow}>
                <Pressable
                  onPress={() => void handleSyncNow(false)}
                  disabled={syncBusy || syncBadgeState === 'syncing'}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    styles.flex,
                    (pressed || syncBusy) && styles.pressed,
                  ]}
                  accessibilityRole="button"
                >
                  {syncBusy || syncBadgeState === 'syncing' ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <>
                      <Ionicons name="sync-outline" size={18} color={colors.white} />
                      <Text style={styles.primaryButtonText}>{t('sync.syncNow')}</Text>
                    </>
                  )}
                </Pressable>

                <Pressable
                  onPress={() => void handleSignOut()}
                  disabled={authBusy}
                  style={({ pressed }) => [
                    styles.dangerOutlineButton,
                    (pressed || authBusy) && styles.pressed,
                  ]}
                  accessibilityRole="button"
                >
                  <Text style={styles.dangerOutlineText}>{t('settings.signOut')}</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.authForm}>
              <Text style={styles.helperText}>{t('settings.syncModeDescription')}</Text>

              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder={t('settings.emailLabel')}
                placeholderTextColor={colors.textSecondary}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.textInput}
              />

              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder={t('settings.passwordLabel')}
                placeholderTextColor={colors.textSecondary}
                secureTextEntry
                autoCapitalize="none"
                style={styles.textInput}
              />

              {authError ? <Text style={styles.errorText}>{authError}</Text> : null}

              <View style={styles.syncButtonsRow}>
                <Pressable
                  onPress={() => void handleAuth('signIn')}
                  disabled={authBusy}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    styles.flex,
                    (pressed || authBusy) && styles.pressed,
                  ]}
                  accessibilityRole="button"
                >
                  {authBusy ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <Text style={styles.primaryButtonText}>{t('settings.signIn')}</Text>
                  )}
                </Pressable>

                <Pressable
                  onPress={() => void handleAuth('signUp')}
                  disabled={authBusy}
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    styles.flex,
                    (pressed || authBusy) && styles.pressed,
                  ]}
                  accessibilityRole="button"
                >
                  <Text style={styles.secondaryButtonText}>{t('settings.signUp')}</Text>
                </Pressable>
              </View>
            </View>
          )}
        </GlassCard>

        {/* Currency (compact selector opening picker modal) */}
        <GlassCard contentStyle={styles.sectionCard}>
          <Text style={styles.sectionTitle}>{t('settings.currencySection')}</Text>
          <Pressable
            onPress={() => setCurrencyPickerVisible(true)}
            style={({ pressed }) => [styles.currencyRow, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <View style={styles.flex}>
              <Text style={styles.currencyLabel}>{t(`currencies.${currencyCode}`)}</Text>
              <Text style={styles.currencyPreview}>
                {formatCents(SAMPLE_CENTS, currencyCode)}
              </Text>
            </View>
            <Ionicons name="chevron-down" size={20} color={colors.textSecondary} />
          </Pressable>
          <Text style={styles.helperText}>{t('settings.currencyHelper')}</Text>
        </GlassCard>

        {/* WhatsApp Default Country Code */}
        <GlassCard contentStyle={styles.sectionCard}>
          <Text style={styles.sectionTitle}>{t('settings.whatsappSection')}</Text>
          <Text style={styles.fieldLabel}>{t('settings.countryCodeLabel')}</Text>
          <View style={styles.countryInputRow}>
            <Text style={styles.plusPrefix}>+</Text>
            <TextInput
              value={countryInput}
              onChangeText={handleCountryCodeChange}
              keyboardType="number-pad"
              maxLength={4}
              placeholder="57"
              placeholderTextColor={colors.textSecondary}
              style={styles.countryInput}
            />
          </View>
          <Text style={styles.helperText}>{t('settings.countryCodeHelper')}</Text>
        </GlassCard>

        {/* Operational Security (App PIN + Optional Biometrics) */}
        <GlassCard contentStyle={styles.sectionCard}>
          <Text style={styles.sectionTitle}>{t('settings.securitySection')}</Text>

          <View style={styles.switchRow}>
            <View style={styles.flex}>
              <Text style={styles.fieldLabel}>{t('settings.pinProtection')}</Text>
              <Text style={styles.helperText}>
                {t('settings.pinProtectionDescription')}
              </Text>
            </View>
            <Switch
              value={pinEnabled}
              onValueChange={(val) => void handleTogglePinProtection(val)}
              trackColor={{ false: colors.neutralSoft, true: colors.primary }}
              thumbColor={colors.white}
            />
          </View>

          <Pressable
            onPress={handleConfigureOrChangePin}
            style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.secondaryButtonText}>
              {pinConfigured ? t('settings.changePin') : t('settings.configurePin')}
            </Text>
          </Pressable>

          {pinEnabled ? (
            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <Text style={styles.fieldLabel}>{t('settings.biometricsLabel')}</Text>
                {!biometricsSupported ? (
                  <Text style={styles.helperText}>
                    {t('settings.biometricsUnavailable')}
                  </Text>
                ) : null}
              </View>
              <Switch
                value={biometricsEnabled && biometricsSupported}
                onValueChange={(val) => void handleToggleBiometrics(val)}
                disabled={!biometricsSupported}
                trackColor={{ false: colors.neutralSoft, true: colors.primary }}
                thumbColor={colors.white}
              />
            </View>
          ) : null}
        </GlassCard>
      </ScrollView>

      <PinPromptModal
        visible={pinModal.visible}
        mode={pinModal.mode}
        allowBiometrics={pinModal.mode === 'verify' && biometricsEnabled}
        onSuccess={() => void handlePinModalSuccess()}
        onCancel={() => setPinModal((prev) => ({ ...prev, visible: false }))}
      />

      {/* Currency Picker Modal */}
      <Modal
        visible={currencyPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCurrencyPickerVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setCurrencyPickerVisible(false)}
        >
          <Pressable
            style={styles.modalCard}
            onPress={(event) => event.stopPropagation()}
          >
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>{t('settings.selectCurrencyTitle')}</Text>
              <Pressable
                onPress={() => setCurrencyPickerVisible(false)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
              >
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.currencyList}>
              {SUPPORTED_CURRENCIES.map((code) => {
                const active = currencyCode === code;
                return (
                  <Pressable
                    key={code}
                    onPress={() => {
                      void handleCurrencyChange(code);
                      setCurrencyPickerVisible(false);
                    }}
                    style={[styles.currencyRow, active && styles.currencyRowActive]}
                    accessibilityRole="button"
                  >
                    <View style={styles.flex}>
                      <Text
                        style={[
                          styles.currencyLabel,
                          active && styles.currencyLabelActive,
                        ]}
                      >
                        {t(`currencies.${code}`)}
                      </Text>
                      <Text style={styles.currencyPreview}>
                        {formatCents(SAMPLE_CENTS, code)}
                      </Text>
                    </View>
                    <Ionicons
                      name={active ? 'radio-button-on' : 'radio-button-off'}
                      size={20}
                      color={active ? colors.primary : colors.textSecondary}
                    />
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screenPadding,
    paddingVertical: spacing.sm,
  },
  headerIconButton: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: radii.pill,
    backgroundColor: colors.glassAndroid,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...typography.title,
    color: colors.textPrimary,
  },
  headerSpacer: {
    width: layout.minTouchTarget,
  },
  scrollContent: {
    paddingHorizontal: spacing.screenPadding,
    paddingBottom: spacing.lg * 2,
    gap: spacing.md,
  },
  sectionCard: {
    gap: spacing.sm,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.title,
    color: colors.textPrimary,
  },
  sectionTitleFlex: {
    flex: 1,
    flexShrink: 1,
  },
  badgeWrapper: {
    flexShrink: 0,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.modalBackdrop,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.screenPadding,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: radii.card,
    backgroundColor: colors.white,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
    padding: spacing.md,
    gap: spacing.sm,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  optionPill: {
    flex: 1,
    minHeight: layout.minTouchTarget,
    borderRadius: radii.control,
    backgroundColor: colors.white,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  optionPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  optionPillText: {
    ...typography.captionStrong,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  optionPillTextActive: {
    color: colors.white,
  },
  syncAccountBlock: {
    gap: spacing.xs,
  },
  authForm: {
    gap: spacing.sm,
  },
  textInput: {
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.white,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
    ...typography.body,
    color: colors.textPrimary,
  },
  syncButtonsRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  primaryButton: {
    minHeight: layout.minTouchTarget,
    borderRadius: radii.control,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  primaryButtonText: {
    ...typography.captionStrong,
    color: colors.white,
  },
  secondaryButton: {
    minHeight: layout.minTouchTarget,
    borderRadius: radii.control,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  secondaryButtonText: {
    ...typography.captionStrong,
    color: colors.primary,
  },
  dangerOutlineButton: {
    minHeight: layout.minTouchTarget,
    borderRadius: radii.control,
    backgroundColor: colors.debtSoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  dangerOutlineText: {
    ...typography.captionStrong,
    color: colors.debt,
  },
  errorText: {
    ...typography.caption,
    color: colors.debt,
  },
  currencyList: {
    gap: spacing.xs,
  },
  currencyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.control,
    backgroundColor: colors.white,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
  },
  currencyRowActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  currencyLabel: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
  },
  currencyLabelActive: {
    color: colors.primary,
  },
  currencyPreview: {
    ...typography.caption,
    color: colors.textSecondary,
    fontVariant: [...typography.tabularVariant],
  },
  fieldLabel: {
    ...typography.captionStrong,
    color: colors.textPrimary,
  },
  countryInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.white,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
    gap: 4,
  },
  plusPrefix: {
    ...typography.title,
    color: colors.textSecondary,
  },
  countryInput: {
    flex: 1,
    ...typography.bodyStrong,
    color: colors.textPrimary,
    fontVariant: [...typography.tabularVariant],
  },
  helperText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  pressed: {
    opacity: 0.82,
  },
});
