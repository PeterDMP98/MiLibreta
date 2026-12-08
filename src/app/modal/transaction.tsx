import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { GlassCard } from '../../components/GlassCard';
import { PhotoEvidencePicker } from '../../components/PhotoEvidencePicker';
import { PhotoViewerModal } from '../../components/PhotoViewerModal';
import { QuickDetailChips } from '../../components/QuickDetailChips';
import { ScreenBackground } from '../../components/ScreenBackground';
import {
  countPendingSyncRecords,
  getDebtorById,
  listDebtors,
} from '../../db/debtorRepo';
import {
  createTransaction,
  getTransactionById,
  updateTransaction,
} from '../../db/transactionRepo';
import { deleteLocalPhoto } from '../../services/photoService';
import { triggerBackgroundSync } from '../../services/syncEngine';
import { useAppStore } from '../../store/useAppStore';
import { colors, glass, layout, radii, spacing, typography } from '../../theme/tokens';
import type { DebtorWithBalance, TransactionType } from '../../types/models';
import {
  centsToEditableString,
  getCurrencyConfig,
  parseDisplayAmountToCents,
} from '../../utils/currency';
import { formatRelativeDate, isFutureDay, shiftIsoByDays } from '../../utils/date';
import { extractDigits, normalizeForSearch } from '../../utils/text';

export default function QuickTransactionModal() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{
    debtorId?: string;
    type?: string;
    transactionId?: string;
  }>();

  const initialDebtorId =
    typeof params.debtorId === 'string' && params.debtorId.length > 0 ? params.debtorId : null;
  const transactionId =
    typeof params.transactionId === 'string' && params.transactionId.length > 0
      ? params.transactionId
      : null;
  const initialType: TransactionType = params.type === 'payment' ? 'payment' : 'debt';
  const isEditing = transactionId !== null;

  const language = useAppStore((state) => state.language);
  const currencyCode = useAppStore((state) => state.currencyCode);
  const businessId = useAppStore((state) => state.businessId);
  const syncEnabled = useAppStore((state) => state.syncEnabled);
  const bumpDataVersion = useAppStore((state) => state.bumpDataVersion);
  const setSyncStatus = useAppStore((state) => state.setSyncStatus);

  const currencyConfig = getCurrencyConfig(currencyCode);
  const amountInputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [selectedDebtorId, setSelectedDebtorId] = useState<string | null>(initialDebtorId);
  const [selectedDebtorName, setSelectedDebtorName] = useState<string>('');
  const [allDebtors, setAllDebtors] = useState<DebtorWithBalance[]>([]);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');

  const [type, setType] = useState<TransactionType>(initialType);
  const [amountText, setAmountText] = useState('');
  const [detail, setDetail] = useState('');
  const [occurredAt, setOccurredAt] = useState(() => new Date().toISOString());
  const [photoLocalUri, setPhotoLocalUri] = useState<string | null>(null);
  const [originalPhotoLocalUri, setOriginalPhotoLocalUri] = useState<string | null>(null);
  const [viewerUri, setViewerUri] = useState<string | null>(null);

  const [validationError, setValidationError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        if (transactionId) {
          const existingTx = await getTransactionById(transactionId);
          if (!cancelled && existingTx) {
            setSelectedDebtorId(existingTx.debtor_id);
            setType(existingTx.type);
            setAmountText(centsToEditableString(existingTx.amount, currencyCode));
            setDetail(existingTx.detail);
            setOccurredAt(existingTx.occurred_at);
            setPhotoLocalUri(existingTx.photo_local_uri);
            setOriginalPhotoLocalUri(existingTx.photo_local_uri);
            const owner = await getDebtorById(existingTx.debtor_id);
            if (!cancelled && owner) {
              setSelectedDebtorName(owner.name);
            }
          }
        } else if (initialDebtorId) {
          const owner = await getDebtorById(initialDebtorId);
          if (!cancelled && owner) {
            setSelectedDebtorName(owner.name);
          }
        } else {
          const debtors = await listDebtors();
          if (!cancelled) {
            setAllDebtors(debtors);
            if (debtors.length === 1 && debtors[0]) {
              setSelectedDebtorId(debtors[0].id);
              setSelectedDebtorName(debtors[0].name);
            }
          }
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
  }, [currencyCode, initialDebtorId, t, transactionId]);

  useEffect(() => {
    if (!loading && !isEditing && selectedDebtorId) {
      const timer = setTimeout(() => {
        amountInputRef.current?.focus();
      }, 150);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isEditing, loading, selectedDebtorId]);

  const filteredDebtors = useMemo(() => {
    const query = pickerSearch.trim();
    if (!query) {
      return allDebtors;
    }
    const normalizedQuery = normalizeForSearch(query);
    const queryDigits = extractDigits(query);

    return allDebtors.filter((item) => {
      const nameMatch = normalizeForSearch(item.name).includes(normalizedQuery);
      const nickMatch = normalizeForSearch(item.nickname ?? '').includes(normalizedQuery);
      const phoneMatch =
        normalizeForSearch(item.phone ?? '').includes(normalizedQuery) ||
        (queryDigits.length > 0 && extractDigits(item.phone ?? '').includes(queryDigits));
      return nameMatch || nickMatch || phoneMatch;
    });
  }, [allDebtors, pickerSearch]);

  const nextDayCandidate = shiftIsoByDays(occurredAt, 1);
  const canStepForward = !isFutureDay(nextDayCandidate);

  const formattedDate = formatRelativeDate(occurredAt, language, {
    today: t('common.today'),
    yesterday: t('common.yesterday'),
  });

  const activeAccentColor = type === 'debt' ? colors.debt : colors.payment;

  const handleSelectDebtor = (debtor: DebtorWithBalance) => {
    setSelectedDebtorId(debtor.id);
    setSelectedDebtorName(debtor.name);
    setPickerVisible(false);
    setPickerSearch('');
    setValidationError(null);
    setTimeout(() => {
      amountInputRef.current?.focus();
    }, 120);
  };

  const handleClose = () => {
    // Remove unsaved newly captured photo if the user cancels the modal
    if (photoLocalUri && photoLocalUri !== originalPhotoLocalUri) {
      deleteLocalPhoto(photoLocalUri);
    }
    router.back();
  };

  const handlePhotoChange = (nextRelativePath: string | null) => {
    if (
      photoLocalUri &&
      photoLocalUri !== originalPhotoLocalUri &&
      photoLocalUri !== nextRelativePath
    ) {
      deleteLocalPhoto(photoLocalUri);
    }
    setPhotoLocalUri(nextRelativePath);
  };

  const handleSave = async () => {
    if (!selectedDebtorId) {
      setValidationError(t('transaction.debtorRequiredError'));
      return;
    }

    const amountCents = parseDisplayAmountToCents(amountText, currencyCode);
    if (amountCents === null) {
      setValidationError(t('transaction.amountRequiredError'));
      return;
    }

    if (!detail.trim()) {
      setValidationError(t('transaction.detailRequiredError'));
      return;
    }

    setValidationError(null);
    setSaving(true);
    try {
      const photoChanged = photoLocalUri !== originalPhotoLocalUri;

      if (transactionId) {
        await updateTransaction(transactionId, {
          type,
          amount: amountCents,
          detail,
          occurred_at: occurredAt,
          photo_local_uri: photoLocalUri,
          ...(photoChanged ? { photo_remote_path: null } : {}),
        });
        if (photoChanged && originalPhotoLocalUri) {
          deleteLocalPhoto(originalPhotoLocalUri);
        }
      } else {
        await createTransaction({
          debtor_id: selectedDebtorId,
          type,
          amount: amountCents,
          detail,
          occurred_at: occurredAt,
          photo_local_uri: photoLocalUri,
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

  const saveLabel = isEditing
    ? t('transaction.saveChanges')
    : type === 'debt'
      ? t('transaction.saveDebt')
      : t('transaction.savePayment');

  return (
    <ScreenBackground edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Modal Header */}
        <View style={styles.header}>
          <Pressable
            onPress={handleClose}
            style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
          >
            <Ionicons name="close" size={22} color={colors.textPrimary} />
          </Pressable>
          <Text style={styles.headerTitle}>
            {isEditing ? t('transaction.editTitle') : t('transaction.createTitle')}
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
            {/* Conditional Debtor Selector */}
            {initialDebtorId || isEditing ? (
              <View style={styles.selectedDebtorBanner}>
                <Ionicons name="person-outline" size={16} color={colors.primary} />
                <Text style={styles.selectedDebtorText} numberOfLines={1}>
                  {selectedDebtorName}
                </Text>
              </View>
            ) : (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>{t('transaction.selectDebtorLabel')}</Text>
                <Pressable
                  onPress={() => setPickerVisible(true)}
                  style={({ pressed }) => [
                    styles.selectorButton,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                >
                  <Ionicons name="person-outline" size={18} color={colors.primary} />
                  <Text
                    style={[
                      styles.selectorText,
                      !selectedDebtorName && styles.selectorPlaceholder,
                    ]}
                    numberOfLines={1}
                  >
                    {selectedDebtorName || t('transaction.selectDebtorPlaceholder')}
                  </Text>
                  <Ionicons
                    name="chevron-down"
                    size={18}
                    color={colors.textSecondary}
                  />
                </Pressable>
              </View>
            )}

            {/* Type Selector: Deuda vs Abono */}
            <View style={styles.segmentedControl}>
              <Pressable
                onPress={() => setType('debt')}
                style={[
                  styles.segmentButton,
                  type === 'debt' && { backgroundColor: colors.debt },
                ]}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.segmentText,
                    type === 'debt' && styles.segmentTextActive,
                  ]}
                >
                  {t('transaction.typeDebt')}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setType('payment')}
                style={[
                  styles.segmentButton,
                  type === 'payment' && { backgroundColor: colors.payment },
                ]}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.segmentText,
                    type === 'payment' && styles.segmentTextActive,
                  ]}
                >
                  {t('transaction.typePayment')}
                </Text>
              </Pressable>
            </View>

            {/* Centered Large Numeric Amount */}
            <GlassCard contentStyle={styles.amountCard}>
              <Text style={styles.amountLabel}>{t('transaction.amountLabel')}</Text>
              <View style={styles.amountRow}>
                <Text style={[styles.currencySymbol, { color: activeAccentColor }]}>
                  {currencyConfig.symbol}
                </Text>
                <TextInput
                  ref={amountInputRef}
                  value={amountText}
                  onChangeText={(value) => {
                    setAmountText(value);
                    if (validationError) {
                      setValidationError(null);
                    }
                  }}
                  placeholder={t('transaction.amountPlaceholder')}
                  placeholderTextColor={colors.textSecondary}
                  keyboardType={
                    currencyConfig.decimals > 0 ? 'decimal-pad' : 'number-pad'
                  }
                  style={[styles.amountInput, { color: activeAccentColor }]}
                  returnKeyType="next"
                />
              </View>
              {/* Photo Evidence Picker */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>{t('photo.addEvidence')}</Text>
                <PhotoEvidencePicker
                  photoRelativePath={photoLocalUri}
                  onChangePhoto={handlePhotoChange}
                  onPreviewPress={(resolvedUri) => setViewerUri(resolvedUri)}
                />
              </View>
            </GlassCard>

            {/* Quick Chips + Free Detail + Optional Date */}
            <GlassCard contentStyle={styles.detailsCard}>
              <QuickDetailChips
                selectedDetail={detail}
                onSelect={(chipText) => {
                  setDetail(chipText);
                  if (validationError) {
                    setValidationError(null);
                  }
                }}
              />

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>{t('transaction.detailLabel')} *</Text>
                <TextInput
                  value={detail}
                  onChangeText={(value) => {
                    setDetail(value);
                    if (validationError) {
                      setValidationError(null);
                    }
                  }}
                  placeholder={t('transaction.detailPlaceholder')}
                  placeholderTextColor={colors.textSecondary}
                  style={styles.detailInput}
                  autoCapitalize="sentences"
                  returnKeyType="done"
                />
              </View>

              {/* Compact Date Adjuster (occurred_at) */}
              <View style={styles.dateRow}>
                <View style={styles.dateLabelGroup}>
                  <Ionicons
                    name="calendar-outline"
                    size={16}
                    color={colors.textSecondary}
                  />
                  <Text style={styles.label}>{t('transaction.dateLabel')}</Text>
                </View>

                <View style={styles.dateStepper}>
                  <Pressable
                    onPress={() => setOccurredAt((prev) => shiftIsoByDays(prev, -1))}
                    style={({ pressed }) => [
                      styles.dateStepButton,
                      pressed && styles.pressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={t('transaction.datePrevDay')}
                  >
                    <Ionicons
                      name="chevron-back"
                      size={18}
                      color={colors.textPrimary}
                    />
                  </Pressable>

                  <Text style={styles.dateValue}>{formattedDate}</Text>

                  <Pressable
                    onPress={() => {
                      if (canStepForward) {
                        setOccurredAt(nextDayCandidate);
                      }
                    }}
                    disabled={!canStepForward}
                    style={({ pressed }) => [
                      styles.dateStepButton,
                      !canStepForward && styles.disabledStep,
                      pressed && styles.pressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={t('transaction.dateNextDay')}
                  >
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={canStepForward ? colors.textPrimary : colors.textSecondary}
                    />
                  </Pressable>
                </View>
              </View>
              {/* Photo Evidence Picker */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>{t('photo.addEvidence')}</Text>
                <PhotoEvidencePicker
                  photoRelativePath={photoLocalUri}
                  onChangePhoto={handlePhotoChange}
                  onPreviewPress={(resolvedUri) => setViewerUri(resolvedUri)}
                />
              </View>
            </GlassCard>

            {validationError ? (
              <Text style={styles.errorBanner}>{validationError}</Text>
            ) : null}

            {/* Primary Save Button */}
            <Pressable
              onPress={() => void handleSave()}
              disabled={saving}
              style={({ pressed }) => [
                styles.saveButton,
                { backgroundColor: activeAccentColor },
                (pressed || saving) && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              {saving ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.saveButtonText}>{saveLabel}</Text>
              )}
            </Pressable>
          </ScrollView>
        )}
      </KeyboardAvoidingView>

      {/* Searchable Debtor Picker Modal */}
      <Modal
        visible={pickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerVisible(false)}
      >
        <View style={styles.pickerBackdrop}>
          <View style={styles.pickerCard}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>
                {t('transaction.selectDebtorLabel')}
              </Text>
              <Pressable
                onPress={() => setPickerVisible(false)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
              >
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.pickerSearchBox}>
              <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
              <TextInput
                value={pickerSearch}
                onChangeText={setPickerSearch}
                placeholder={t('transaction.searchDebtorPlaceholder')}
                placeholderTextColor={colors.textSecondary}
                style={styles.pickerSearchInput}
                autoFocus
              />
            </View>

            <FlatList
              data={filteredDebtors}
              keyExtractor={(item) => item.id}
              keyboardShouldPersistTaps="handled"
              style={styles.pickerList}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => handleSelectDebtor(item)}
                  style={({ pressed }) => [
                    styles.pickerItem,
                    item.id === selectedDebtorId && styles.pickerItemSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={styles.pickerItemName}>{item.name}</Text>
                    {item.nickname ? (
                      <Text style={styles.pickerItemSub}>{item.nickname}</Text>
                    ) : null}
                  </View>
                  {item.id === selectedDebtorId ? (
                    <Ionicons
                      name="checkmark-circle"
                      size={20}
                      color={colors.primary}
                    />
                  ) : null}
                </Pressable>
              )}
              ListEmptyComponent={
                <Text style={styles.pickerEmpty}>
                  {t('transaction.noDebtorsAvailable')}
                </Text>
              }
            />
          </View>
        </View>
      </Modal>
      <PhotoViewerModal
        uri={viewerUri}
        caption={detail || undefined}
        onClose={() => setViewerUri(null)}
      />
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
    gap: spacing.md,
  },
  selectedDebtorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.primarySoft,
  },
  selectedDebtorText: {
    ...typography.captionStrong,
    color: colors.primary,
  },
  fieldGroup: {
    gap: spacing.xs,
  },
  label: {
    ...typography.captionStrong,
    color: colors.textPrimary,
  },
  selectorButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.glassAndroid,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
  },
  selectorText: {
    flex: 1,
    ...typography.bodyStrong,
    color: colors.textPrimary,
  },
  selectorPlaceholder: {
    color: colors.textSecondary,
    fontWeight: '400',
  },
  segmentedControl: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: radii.control,
    backgroundColor: colors.glassAndroid,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
    gap: 4,
  },
  segmentButton: {
    flex: 1,
    minHeight: layout.minTouchTarget - 4,
    borderRadius: radii.control - 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    ...typography.bodyStrong,
    color: colors.textSecondary,
  },
  segmentTextActive: {
    color: colors.white,
  },
  amountCard: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.lg,
  },
  amountLabel: {
    ...typography.captionStrong,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    width: '100%',
  },
  currencySymbol: {
    ...typography.balanceHero,
  },
  amountInput: {
    ...typography.balanceHero,
    fontVariant: [...typography.tabularVariant],
    minWidth: 120,
    maxWidth: '80%',
    textAlign: 'center',
    paddingVertical: 4,
  },
  detailsCard: {
    gap: spacing.md,
  },
  detailInput: {
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.white,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
    ...typography.body,
    color: colors.textPrimary,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  dateLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  dateStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  dateStepButton: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledStep: {
    opacity: 0.4,
  },
  dateValue: {
    ...typography.captionStrong,
    color: colors.textPrimary,
    minWidth: 76,
    textAlign: 'center',
  },
  errorBanner: {
    ...typography.captionStrong,
    color: colors.debt,
    textAlign: 'center',
  },
  saveButton: {
    minHeight: layout.minTouchTarget + 4,
    borderRadius: radii.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    ...typography.bodyStrong,
    color: colors.white,
  },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: colors.modalBackdrop,
    justifyContent: 'center',
    padding: spacing.screenPadding,
  },
  pickerCard: {
    maxHeight: '75%',
    borderRadius: radii.card,
    backgroundColor: colors.white,
    padding: spacing.md,
    gap: spacing.sm,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerTitle: {
    ...typography.title,
    color: colors.textPrimary,
  },
  pickerSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.control,
    backgroundColor: colors.backgroundStart,
  },
  pickerSearchInput: {
    flex: 1,
    ...typography.body,
    color: colors.textPrimary,
  },
  pickerList: {
    maxHeight: 320,
  },
  pickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.control,
  },
  pickerItemSelected: {
    backgroundColor: colors.primarySoft,
  },
  pickerItemName: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
  },
  pickerItemSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  pickerEmpty: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
  pressed: {
    opacity: 0.82,
  },
});
