import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  authenticateWithBiometrics,
  isBiometricsAvailable,
  isValidPinFormat,
  saveAppPin,
  verifyAppPin,
} from '../services/securityService';
import { colors, glass, layout, radii, spacing, typography } from '../theme/tokens';

export type PinPromptMode = 'verify' | 'setup';

export interface PinPromptModalProps {
  visible: boolean;
  mode: PinPromptMode;
  allowBiometrics?: boolean;
  onSuccess: () => void;
  onCancel: () => void;
}

export function PinPromptModal({
  visible,
  mode,
  allowBiometrics = false,
  onSuccess,
  onCancel,
}: PinPromptModalProps) {
  const { t } = useTranslation();

  const [step, setStep] = useState<'enter' | 'confirm'>('enter');
  const [firstPin, setFirstPin] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [biometricsReady, setBiometricsReady] = useState(false);

  const handleBiometricUnlock = useCallback(async () => {
    setBusy(true);
    try {
      const ok = await authenticateWithBiometrics(
        t('security.biometricsPrompt'),
        t('common.cancel'),
      );
      if (ok) {
        onSuccess();
      }
    } finally {
      setBusy(false);
    }
  }, [onSuccess, t]);

  useEffect(() => {
    if (!visible) {
      setStep('enter');
      setFirstPin('');
      setPinInput('');
      setErrorMessage(null);
      setBusy(false);
      return;
    }

    if (mode === 'verify' && allowBiometrics) {
      let cancelled = false;
      void isBiometricsAvailable().then((available) => {
        if (!cancelled) {
          setBiometricsReady(available);
          if (available) {
            void handleBiometricUnlock();
          }
        }
      });
      return () => {
        cancelled = true;
      };
    }

    setBiometricsReady(false);
    return undefined;
  }, [allowBiometrics, handleBiometricUnlock, mode, visible]);

  const handlePinTextChange = (raw: string) => {
    const digitsOnly = raw.replace(/[^\d]/g, '').slice(0, 6);
    setPinInput(digitsOnly);
    if (errorMessage) {
      setErrorMessage(null);
    }
  };

  const handleSubmit = async () => {
    if (!isValidPinFormat(pinInput)) {
      setErrorMessage(t('security.pinLengthError'));
      return;
    }

    if (mode === 'verify') {
      setBusy(true);
      try {
        const valid = await verifyAppPin(pinInput);
        if (valid) {
          setPinInput('');
          onSuccess();
        } else {
          setPinInput('');
          setErrorMessage(t('security.wrongPin'));
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    // Setup mode: step 1 (create) -> step 2 (confirm)
    if (step === 'enter') {
      setFirstPin(pinInput);
      setPinInput('');
      setStep('confirm');
      return;
    }

    if (pinInput !== firstPin) {
      setPinInput('');
      setErrorMessage(t('security.mismatchPin'));
      return;
    }

    setBusy(true);
    try {
      await saveAppPin(pinInput);
      setPinInput('');
      setFirstPin('');
      onSuccess();
    } catch {
      setErrorMessage(t('errors.generic'));
    } finally {
      setBusy(false);
    }
  };

  const title =
    mode === 'verify'
      ? t('security.enterPinTitle')
      : step === 'enter'
        ? t('security.createPinTitle')
        : t('security.confirmPinTitle');

  const subtitle =
    mode === 'verify'
      ? t('security.enterPinSubtitle')
      : step === 'enter'
        ? t('security.createPinSubtitle')
        : t('security.confirmPinSubtitle');

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Ionicons name="lock-closed-outline" size={24} color={colors.primary} />
          </View>

          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>

          <TextInput
            value={pinInput}
            onChangeText={handlePinTextChange}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            autoFocus
            placeholder="••••"
            placeholderTextColor={colors.textSecondary}
            style={[styles.pinInput, errorMessage ? styles.pinInputError : null]}
            onSubmitEditing={() => void handleSubmit()}
          />

          {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

          <View style={styles.actionsRow}>
            <Pressable
              onPress={onCancel}
              style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <Text style={styles.cancelButtonText}>{t('common.cancel')}</Text>
            </Pressable>

            <Pressable
              onPress={() => void handleSubmit()}
              disabled={busy}
              style={({ pressed }) => [
                styles.confirmButton,
                (pressed || busy) && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              {busy ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.confirmButtonText}>{t('common.confirm')}</Text>
              )}
            </Pressable>
          </View>

          {mode === 'verify' && allowBiometrics && biometricsReady ? (
            <Pressable
              onPress={() => void handleBiometricUnlock()}
              disabled={busy}
              style={({ pressed }) => [styles.bioButton, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <Ionicons name="finger-print-outline" size={20} color={colors.primary} />
              <Text style={styles.bioButtonText}>{t('security.useBiometrics')}</Text>
            </Pressable>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.modalBackdrop,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.screenPadding,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: radii.card,
    backgroundColor: colors.white,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: radii.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  pinInput: {
    width: '100%',
    minHeight: layout.minTouchTarget + 4,
    borderRadius: radii.control,
    backgroundColor: colors.backgroundStart,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
    textAlign: 'center',
    ...typography.heading,
    letterSpacing: 10,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  pinInputError: {
    borderColor: colors.debt,
  },
  errorText: {
    ...typography.caption,
    color: colors.debt,
    textAlign: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    width: '100%',
    marginTop: spacing.xs,
  },
  cancelButton: {
    flex: 1,
    minHeight: layout.minTouchTarget,
    borderRadius: radii.control,
    backgroundColor: colors.backgroundStart,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    ...typography.bodyStrong,
    color: colors.textSecondary,
  },
  confirmButton: {
    flex: 1,
    minHeight: layout.minTouchTarget,
    borderRadius: radii.control,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmButtonText: {
    ...typography.bodyStrong,
    color: colors.white,
  },
  bioButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: layout.minTouchTarget,
    width: '100%',
    borderRadius: radii.control,
    backgroundColor: colors.primarySoft,
    marginTop: 4,
  },
  bioButtonText: {
    ...typography.captionStrong,
    color: colors.primary,
  },
  pressed: {
    opacity: 0.82,
  },
});
