import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { GlassCard } from '../../components/GlassCard';
import { ScreenBackground } from '../../components/ScreenBackground';
import {
  countPendingSyncRecords,
  createDebtor,
  getDebtorById,
  updateDebtor,
} from '../../db/debtorRepo';
import { triggerBackgroundSync } from '../../services/syncEngine';
import { useAppStore } from '../../store/useAppStore';
import { colors, glass, layout, radii, spacing, typography } from '../../theme/tokens';

export default function DebtorFormModal() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const debtorId = typeof params.id === 'string' && params.id.length > 0 ? params.id : null;
  const isEditing = debtorId !== null;

  const businessId = useAppStore((state) => state.businessId);
  const syncEnabled = useAppStore((state) => state.syncEnabled);
  const bumpDataVersion = useAppStore((state) => state.bumpDataVersion);
  const setSyncStatus = useAppStore((state) => state.setSyncStatus);

  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!debtorId) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const existing = await getDebtorById(debtorId);
        if (!cancelled && existing) {
          setName(existing.name);
          setNickname(existing.nickname ?? '');
          setPhone(existing.phone ?? '');
          setNotes(existing.notes ?? '');
        }
      } catch {
        if (!cancelled) {
          Alert.alert(t('common.appName'), t('errors.generic'));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [debtorId, t]);

  const handleSave = async () => {
    if (!name.trim()) {
      setNameError(t('debtorForm.nameRequiredError'));
      return;
    }

    setNameError(null);
    setSaving(true);
    try {
      if (debtorId) {
        await updateDebtor(debtorId, {
          name,
          nickname,
          phone,
          notes,
        });
      } else {
        await createDebtor({
          name,
          nickname,
          phone,
          notes,
          business_id: businessId,
        });
      }

      const pendingCount = await countPendingSyncRecords();
      setSyncStatus({
        badgeState: syncEnabled ? (pendingCount > 0 ? 'pending' : 'synced') : 'local',
        pendingCount,
      });
      bumpDataVersion();
      triggerBackgroundSync();
      router.back();
    } catch {
      Alert.alert(t('common.appName'), t('errors.generic'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenBackground edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Modal Header */}
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
          >
            <Ionicons name="close" size={22} color={colors.textPrimary} />
          </Pressable>
          <Text style={styles.headerTitle}>
            {isEditing ? t('debtorForm.editTitle') : t('debtorForm.createTitle')}
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <GlassCard contentStyle={styles.formCard}>
              {/* Name */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>{t('debtorForm.nameLabel')} *</Text>
                <TextInput
                  value={name}
                  onChangeText={(value) => {
                    setName(value);
                    if (nameError) {
                      setNameError(null);
                    }
                  }}
                  placeholder={t('debtorForm.namePlaceholder')}
                  placeholderTextColor={colors.textSecondary}
                  style={[styles.input, nameError ? styles.inputError : null]}
                  autoFocus={!isEditing}
                  autoCapitalize="words"
                  returnKeyType="next"
                />
                {nameError ? <Text style={styles.errorText}>{nameError}</Text> : null}
              </View>

              {/* Nickname */}
              <View style={styles.fieldGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>{t('debtorForm.nicknameLabel')}</Text>
                  <Text style={styles.optionalTag}>{t('common.optional')}</Text>
                </View>
                <TextInput
                  value={nickname}
                  onChangeText={setNickname}
                  placeholder={t('debtorForm.nicknamePlaceholder')}
                  placeholderTextColor={colors.textSecondary}
                  style={styles.input}
                  autoCapitalize="sentences"
                  returnKeyType="next"
                />
              </View>

              {/* Phone */}
              <View style={styles.fieldGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>{t('debtorForm.phoneLabel')}</Text>
                  <Text style={styles.optionalTag}>{t('common.optional')}</Text>
                </View>
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  placeholder={t('debtorForm.phonePlaceholder')}
                  placeholderTextColor={colors.textSecondary}
                  style={styles.input}
                  keyboardType="phone-pad"
                  returnKeyType="next"
                />
              </View>

              {/* Notes */}
              <View style={styles.fieldGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>{t('debtorForm.notesLabel')}</Text>
                  <Text style={styles.optionalTag}>{t('common.optional')}</Text>
                </View>
                <TextInput
                  value={notes}
                  onChangeText={setNotes}
                  placeholder={t('debtorForm.notesPlaceholder')}
                  placeholderTextColor={colors.textSecondary}
                  style={[styles.input, styles.notesInput]}
                  multiline
                  textAlignVertical="top"
                />
              </View>
            </GlassCard>

            <Pressable
              onPress={() => void handleSave()}
              disabled={saving}
              style={({ pressed }) => [
                styles.saveButton,
                (pressed || saving) && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              {saving ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.saveButtonText}>{t('common.save')}</Text>
              )}
            </Pressable>
          </ScrollView>
        )}
      </KeyboardAvoidingView>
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
  closeButton: {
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
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: spacing.screenPadding,
    paddingBottom: spacing.lg * 2,
    gap: spacing.lg,
  },
  formCard: {
    gap: spacing.md,
  },
  fieldGroup: {
    gap: spacing.xs,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    ...typography.captionStrong,
    color: colors.textPrimary,
  },
  optionalTag: {
    ...typography.micro,
    color: colors.textSecondary,
  },
  input: {
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.control,
    backgroundColor: colors.white,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
    ...typography.body,
    color: colors.textPrimary,
  },
  inputError: {
    borderColor: colors.debt,
  },
  notesInput: {
    minHeight: 96,
  },
  errorText: {
    ...typography.caption,
    color: colors.debt,
  },
  saveButton: {
    minHeight: layout.minTouchTarget + 4,
    borderRadius: radii.control,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    ...typography.bodyStrong,
    color: colors.white,
  },
  pressed: {
    opacity: 0.85,
  },
});
