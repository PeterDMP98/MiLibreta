import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AmountDisplay } from '../../components/AmountDisplay';
import { GlassCard } from '../../components/GlassCard';
import { PhotoViewerModal } from '../../components/PhotoViewerModal';
import { PinPromptModal } from '../../components/PinPromptModal';
import { ScreenBackground } from '../../components/ScreenBackground';
import {
  countPendingSyncRecords,
  getDebtorById,
  softDeleteDebtor,
} from '../../db/debtorRepo';
import {
  listTransactionsByDebtor,
  softDeleteTransaction,
} from '../../db/transactionRepo';
import { resolveLocalPhotoUri } from '../../services/photoService';
import {
  ensureTransactionPhotoLocalUri,
  triggerBackgroundSync,
} from '../../services/syncEngine';
import { openWhatsAppSummary } from '../../services/whatsappService';
import { useAppStore } from '../../store/useAppStore';
import { colors, glass, layout, radii, spacing, typography } from '../../theme/tokens';
import type { DebtorWithBalance, Transaction } from '../../types/models';
import { formatCents } from '../../utils/currency';
import { formatMovementDateTime } from '../../utils/date';

export default function DebtorDetailScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const debtorId = typeof params.id === 'string' ? params.id : '';

  const language = useAppStore((state) => state.language);
  const currencyCode = useAppStore((state) => state.currencyCode);
  const defaultCountryCode = useAppStore((state) => state.defaultCountryCode);
  const syncEnabled = useAppStore((state) => state.syncEnabled);
  const pinEnabled = useAppStore((state) => state.pinEnabled);
  const biometricsEnabled = useAppStore((state) => state.biometricsEnabled);
  const dataVersion = useAppStore((state) => state.dataVersion);
  const bumpDataVersion = useAppStore((state) => state.bumpDataVersion);
  const setSyncStatus = useAppStore((state) => state.setSyncStatus);

  const [debtor, setDebtor] = useState<DebtorWithBalance | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const [debtorActionsVisible, setDebtorActionsVisible] = useState(false);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [viewerPhoto, setViewerPhoto] = useState<{ uri: string; caption: string } | null>(
    null,
  );
  const [pendingProtectedAction, setPendingProtectedAction] = useState<
    (() => void) | null
  >(null);

  const runProtectedAction = (action: () => void) => {
    if (!pinEnabled) {
      action();
      return;
    }
    setPendingProtectedAction(() => action);
  };

  const loadDebtorData = useCallback(
    async (isRefresh = false) => {
      if (!debtorId) {
        setLoading(false);
        return;
      }
      if (isRefresh) {
        setRefreshing(true);
      }
      setLoadError(false);
      try {
        const [foundDebtor, history] = await Promise.all([
          getDebtorById(debtorId),
          listTransactionsByDebtor(debtorId),
        ]);
        setDebtor(foundDebtor);
        setTransactions(history);
      } catch {
        setLoadError(true);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [debtorId],
  );

  useFocusEffect(
    useCallback(() => {
      void loadDebtorData(false);
    }, [dataVersion, loadDebtorData]),
  );

  const refreshPendingBadge = async () => {
    const pendingCount = await countPendingSyncRecords();
    setSyncStatus({
      badgeState: syncEnabled ? (pendingCount > 0 ? 'pending' : 'synced') : 'local',
      pendingCount,
    });
  };

  const handleDeleteDebtor = () => {
    if (!debtor) {
      return;
    }
    setDebtorActionsVisible(false);

    runProtectedAction(() => {
      const message =
        debtor.balance > 0
          ? t('debtor.deleteDebtorWithBalanceMessage', {
              balance: formatCents(debtor.balance, currencyCode),
            })
          : debtor.balance < 0
            ? t('debtor.deleteDebtorWithCreditMessage', {
                balance: formatCents(debtor.balance, currencyCode, { absolute: true }),
              })
            : t('debtor.deleteDebtorMessage');

      Alert.alert(t('debtor.deleteDebtorTitle'), message, [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                await softDeleteDebtor(debtor.id);
                await refreshPendingBadge();
                bumpDataVersion();
                triggerBackgroundSync();
                router.back();
              } catch {
                Alert.alert(t('common.appName'), t('errors.generic'));
              }
            })();
          },
        },
      ]);
    });
  };

  const handleEditDebtor = () => {
    if (!debtor) {
      return;
    }
    setDebtorActionsVisible(false);
    runProtectedAction(() => {
      router.push({ pathname: '/debtor/form', params: { id: debtor.id } });
    });
  };

  const handleEditTransaction = () => {
    if (!selectedTx) {
      return;
    }
    const txId = selectedTx.id;
    const currentDebtorId = debtor?.id ?? '';
    setSelectedTx(null);
    runProtectedAction(() => {
      router.push({
        pathname: '/modal/transaction',
        params: { transactionId: txId, debtorId: currentDebtorId },
      });
    });
  };

  const handleDeleteTransaction = () => {
    if (!selectedTx) {
      return;
    }
    const target = selectedTx;
    setSelectedTx(null);

    runProtectedAction(() => {
      Alert.alert(
        t('debtor.deleteTransactionTitle'),
        t('debtor.deleteTransactionMessage', {
          amount: formatCents(target.amount, currencyCode),
        }),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('common.delete'),
            style: 'destructive',
            onPress: () => {
              void (async () => {
                try {
                  await softDeleteTransaction(target.id);
                  await refreshPendingBadge();
                  bumpDataVersion();
                  triggerBackgroundSync();
                  await loadDebtorData(false);
                } catch {
                  Alert.alert(t('common.appName'), t('errors.generic'));
                }
              })();
            },
          },
        ],
      );
    });
  };

  const handleWhatsAppPress = async () => {
    if (!debtor) {
      return;
    }
    const opened = await openWhatsAppSummary({
      debtor,
      transactions,
      currencyCode,
      language,
      defaultCountryCode,
    });
    if (!opened) {
      Alert.alert(t('debtor.whatsapp'), t('whatsapp.openError'));
    }
  };

  const handleOpenTransactionPhoto = async (tx: Transaction) => {
    const localUri = resolveLocalPhotoUri(tx.photo_local_uri);
    if (localUri) {
      setViewerPhoto({ uri: localUri, caption: tx.detail });
      return;
    }

    if (tx.photo_remote_path) {
      try {
        const downloadedUri = await ensureTransactionPhotoLocalUri(tx);
        if (downloadedUri) {
          setViewerPhoto({ uri: downloadedUri, caption: tx.detail });
          void loadDebtorData(false);
          return;
        }
      } catch {
        // Fall through to error alert
      }
      Alert.alert(t('photo.viewerTitle'), t('photo.loadError'));
    }
  };

  const renderTransactionItem = ({ item }: { item: Transaction }) => {
    const isDebt = item.type === 'debt';
    const dateLabel = formatMovementDateTime(item.occurred_at, language, {
      today: t('common.today'),
      yesterday: t('common.yesterday'),
    });
    const photoUri = resolveLocalPhotoUri(item.photo_local_uri);
    const hasRemoteOnlyPhoto = !photoUri && Boolean(item.photo_remote_path);

    return (
      <Pressable
        onPress={() => setSelectedTx(item)}
        style={({ pressed }) => [styles.txPressable, pressed && styles.pressed]}
        accessibilityRole="button"
      >
        <GlassCard disableBlur contentStyle={styles.txCardContent}>
          <View style={styles.txTopRow}>
            <View
              style={[
                styles.typeBadge,
                { backgroundColor: isDebt ? colors.debtSoft : colors.paymentSoft },
              ]}
            >
              <Ionicons
                name={isDebt ? 'arrow-up-outline' : 'arrow-down-outline'}
                size={12}
                color={isDebt ? colors.debt : colors.payment}
              />
              <Text
                style={[
                  styles.typeBadgeText,
                  { color: isDebt ? colors.debt : colors.payment },
                ]}
              >
                {isDebt ? t('debtor.debtTag') : t('debtor.paymentTag')}
              </Text>
            </View>

            <AmountDisplay
              amountCents={isDebt ? item.amount : -item.amount}
              tone={isDebt ? 'debt' : 'payment'}
              size="title"
              showSign
            />
          </View>

          <View style={styles.txBodyRow}>
            <View style={styles.txTextCol}>
              <Text style={styles.txDetail}>{item.detail}</Text>
              <Text style={styles.txDate}>{dateLabel}</Text>
            </View>

            {photoUri ? (
              <Pressable
                onPress={(event) => {
                  event.stopPropagation();
                  void handleOpenTransactionPhoto(item);
                }}
                style={({ pressed }) => [
                  styles.txThumbWrapper,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={t('photo.viewerTitle')}
              >
                <Image
                  source={{ uri: photoUri }}
                  style={styles.txThumb}
                  resizeMode="cover"
                />
              </Pressable>
            ) : hasRemoteOnlyPhoto ? (
              <Pressable
                onPress={(event) => {
                  event.stopPropagation();
                  void handleOpenTransactionPhoto(item);
                }}
                style={({ pressed }) => [
                  styles.txThumbWrapper,
                  styles.remoteThumbPlaceholder,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={t('photo.viewerTitle')}
              >
                <Ionicons
                  name="cloud-download-outline"
                  size={20}
                  color={colors.primary}
                />
              </Pressable>
            ) : null}
          </View>
        </GlassCard>
      </Pressable>
    );
  };

  if (loading) {
    return (
      <ScreenBackground>
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
        <PhotoViewerModal
        uri={viewerPhoto?.uri ?? null}
        caption={viewerPhoto?.caption}
        onClose={() => setViewerPhoto(null)}
      />

      <PinPromptModal
        visible={pendingProtectedAction !== null}
        mode="verify"
        allowBiometrics={biometricsEnabled}
        onSuccess={() => {
          const action = pendingProtectedAction;
          setPendingProtectedAction(null);
          action?.();
        }}
        onCancel={() => setPendingProtectedAction(null)}
      />
    </ScreenBackground>
    );
  }

  if (loadError) {
    return (
      <ScreenBackground>
        <View style={styles.centerState}>
          <Text style={styles.emptyTitle}>{t('errors.generic')}</Text>
          <Pressable
            style={styles.primaryPillButton}
            onPress={() => void loadDebtorData(false)}
          >
            <Text style={styles.primaryPillButtonText}>{t('common.retry')}</Text>
          </Pressable>
        </View>
        <PhotoViewerModal
        uri={viewerPhoto?.uri ?? null}
        caption={viewerPhoto?.caption}
        onClose={() => setViewerPhoto(null)}
      />

      <PinPromptModal
        visible={pendingProtectedAction !== null}
        mode="verify"
        allowBiometrics={biometricsEnabled}
        onSuccess={() => {
          const action = pendingProtectedAction;
          setPendingProtectedAction(null);
          action?.();
        }}
        onCancel={() => setPendingProtectedAction(null)}
      />
    </ScreenBackground>
    );
  }

  if (!debtor) {
    return (
      <ScreenBackground>
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            style={styles.headerIconButton}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
          >
            <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
          </Pressable>
        </View>
        <View style={styles.centerState}>
          <Text style={styles.emptyTitle}>{t('debtor.notFound')}</Text>
        </View>
        <PhotoViewerModal
        uri={viewerPhoto?.uri ?? null}
        caption={viewerPhoto?.caption}
        onClose={() => setViewerPhoto(null)}
      />

      <PinPromptModal
        visible={pendingProtectedAction !== null}
        mode="verify"
        allowBiometrics={biometricsEnabled}
        onSuccess={() => {
          const action = pendingProtectedAction;
          setPendingProtectedAction(null);
          action?.();
        }}
        onCancel={() => setPendingProtectedAction(null)}
      />
    </ScreenBackground>
    );
  }

  const balanceCaption =
    debtor.balance > 0
      ? t('debtor.currentBalance')
      : debtor.balance < 0
        ? t('debtor.creditLabel')
        : t('debtor.settledLabel');

  return (
    <ScreenBackground>
      {/* Top Navigation */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.headerIconButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
        >
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </Pressable>

        <Text style={styles.headerTitle} numberOfLines={1}>
          {t('debtor.detailTitle')}
        </Text>

        <Pressable
          onPress={() => setDebtorActionsVisible(true)}
          style={({ pressed }) => [styles.headerIconButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={t('debtor.actionsTitle')}
        >
          <Ionicons name="ellipsis-horizontal" size={22} color={colors.textPrimary} />
        </Pressable>
      </View>

      <FlatList
        data={transactions}
        keyExtractor={(item) => item.id}
        renderItem={renderTransactionItem}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              triggerBackgroundSync();
              void loadDebtorData(true);
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListHeaderComponent={
          <View style={styles.listHeader}>
            {/* Debtor Summary Glass Card */}
            <GlassCard contentStyle={styles.summaryContent}>
              <View style={styles.summaryIdentity}>
                <Text style={styles.debtorName}>{debtor.name}</Text>
                {debtor.nickname ? (
                  <Text style={styles.debtorMeta}>{debtor.nickname}</Text>
                ) : null}
                {debtor.phone ? (
                  <View style={styles.phoneRow}>
                    <Ionicons name="call-outline" size={14} color={colors.textSecondary} />
                    <Text style={styles.debtorMeta}>{debtor.phone}</Text>
                  </View>
                ) : null}
                {debtor.notes ? (
                  <Text style={styles.debtorNotes}>
                    {t('debtor.notesLabel')}: {debtor.notes}
                  </Text>
                ) : null}
              </View>

              <View style={styles.balanceDivider} />

              <View style={styles.balanceBlock}>
                <Text style={styles.balanceCaption}>{balanceCaption}</Text>
                <AmountDisplay
                  amountCents={debtor.balance}
                  size="hero"
                  tone="auto"
                  absolute={debtor.balance < 0}
                />
              </View>
            </GlassCard>

            {/* Quick Action Buttons (3 uniform 48dp+ buttons) */}
            <View style={styles.actionsRow}>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/modal/transaction',
                    params: { debtorId: debtor.id, type: 'debt' },
                  })
                }
                style={({ pressed }) => [
                  styles.actionButton,
                  styles.debtActionButton,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.solidActionText}>{t('debtor.addDebt')}</Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/modal/transaction',
                    params: { debtorId: debtor.id, type: 'payment' },
                  })
                }
                style={({ pressed }) => [
                  styles.actionButton,
                  styles.paymentActionButton,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.solidActionText}>{t('debtor.addPayment')}</Text>
              </Pressable>

              <Pressable
                onPress={() => void handleWhatsAppPress()}
                style={({ pressed }) => [
                  styles.actionButton,
                  styles.whatsappActionButton,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                <Ionicons name="logo-whatsapp" size={18} color={colors.payment} />
                <Text style={styles.whatsappActionText}>{t('debtor.whatsapp')}</Text>
              </Pressable>
            </View>

            <Text style={styles.sectionTitle}>{t('debtor.historyTitle')}</Text>
          </View>
        }
        ListEmptyComponent={
          <GlassCard disableBlur contentStyle={styles.emptyHistoryContent}>
            <Ionicons name="receipt-outline" size={28} color={colors.textSecondary} />
            <Text style={styles.emptyHistoryText}>{t('debtor.emptyHistory')}</Text>
          </GlassCard>
        }
      />

      {/* Debtor Actions Sheet */}
      <Modal
        visible={debtorActionsVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setDebtorActionsVisible(false)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setDebtorActionsVisible(false)}
        >
          <View style={styles.sheetCard}>
            <Text style={styles.sheetTitle}>{t('debtor.actionsTitle')}</Text>
            <Pressable
              style={({ pressed }) => [styles.sheetRow, pressed && styles.pressed]}
              onPress={handleEditDebtor}
            >
              <Ionicons name="create-outline" size={20} color={colors.primary} />
              <Text style={styles.sheetRowText}>{t('common.edit')}</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.sheetRow, pressed && styles.pressed]}
              onPress={handleDeleteDebtor}
            >
              <Ionicons name="trash-outline" size={20} color={colors.debt} />
              <Text style={[styles.sheetRowText, { color: colors.debt }]}>
                {t('common.delete')}
              </Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.sheetCancel, pressed && styles.pressed]}
              onPress={() => setDebtorActionsVisible(false)}
            >
              <Text style={styles.sheetCancelText}>{t('common.cancel')}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* Transaction Actions Sheet */}
      <Modal
        visible={selectedTx !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedTx(null)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setSelectedTx(null)}>
          <View style={styles.sheetCard}>
            <Text style={styles.sheetTitle}>{t('debtor.transactionActionsTitle')}</Text>
            {selectedTx ? (
              <Text style={styles.sheetSubtitle} numberOfLines={2}>
                {selectedTx.detail} · {formatCents(selectedTx.amount, currencyCode)}
              </Text>
            ) : null}
            <Pressable
              style={({ pressed }) => [styles.sheetRow, pressed && styles.pressed]}
              onPress={handleEditTransaction}
            >
              <Ionicons name="create-outline" size={20} color={colors.primary} />
              <Text style={styles.sheetRowText}>{t('common.edit')}</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.sheetRow, pressed && styles.pressed]}
              onPress={handleDeleteTransaction}
            >
              <Ionicons name="trash-outline" size={20} color={colors.debt} />
              <Text style={[styles.sheetRowText, { color: colors.debt }]}>
                {t('common.delete')}
              </Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.sheetCancel, pressed && styles.pressed]}
              onPress={() => setSelectedTx(null)}
            >
              <Text style={styles.sheetCancelText}>{t('common.cancel')}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
      <PhotoViewerModal
        uri={viewerPhoto?.uri ?? null}
        caption={viewerPhoto?.caption}
        onClose={() => setViewerPhoto(null)}
      />

      <PinPromptModal
        visible={pendingProtectedAction !== null}
        mode="verify"
        allowBiometrics={biometricsEnabled}
        onSuccess={() => {
          const action = pendingProtectedAction;
          setPendingProtectedAction(null);
          action?.();
        }}
        onCancel={() => setPendingProtectedAction(null)}
      />
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screenPadding,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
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
    flex: 1,
    textAlign: 'center',
  },
  listContent: {
    paddingHorizontal: spacing.screenPadding,
    paddingBottom: spacing.lg * 2,
    gap: spacing.sm,
  },
  listHeader: {
    gap: spacing.md,
    marginBottom: spacing.xs,
  },
  summaryContent: {
    gap: spacing.sm,
  },
  summaryIdentity: {
    gap: 4,
  },
  debtorName: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  debtorMeta: {
    ...typography.body,
    color: colors.textSecondary,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  debtorNotes: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  balanceDivider: {
    height: 1,
    backgroundColor: colors.neutralSoft,
  },
  balanceBlock: {
    gap: 2,
  },
  balanceCaption: {
    ...typography.captionStrong,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  actionButton: {
    flex: 1,
    minHeight: layout.minTouchTarget,
    borderRadius: radii.control,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.xs,
  },
  debtActionButton: {
    backgroundColor: colors.debt,
  },
  paymentActionButton: {
    backgroundColor: colors.payment,
  },
  whatsappActionButton: {
    backgroundColor: colors.glassAndroid,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
  },
  solidActionText: {
    ...typography.captionStrong,
    color: colors.white,
  },
  whatsappActionText: {
    ...typography.captionStrong,
    color: colors.payment,
  },
  sectionTitle: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  txPressable: {
    borderRadius: radii.card,
  },
  txCardContent: {
    gap: spacing.xs,
  },
  txTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  typeBadgeText: {
    ...typography.micro,
  },
  txBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  txTextCol: {
    flex: 1,
    gap: 2,
  },
  txDetail: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
  },
  txDate: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  txThumbWrapper: {
    width: layout.thumbnailSize,
    height: layout.thumbnailSize,
    borderRadius: radii.thumbnail,
    overflow: 'hidden',
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
  },
  txThumb: {
    width: layout.thumbnailSize,
    height: layout.thumbnailSize,
  },
  remoteThumbPlaceholder: {
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyHistoryContent: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
    gap: spacing.xs,
  },
  emptyHistoryText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
  emptyTitle: {
    ...typography.title,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  primaryPillButton: {
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.control,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryPillButtonText: {
    ...typography.bodyStrong,
    color: colors.white,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: colors.modalBackdrop,
    justifyContent: 'flex-end',
    padding: spacing.screenPadding,
  },
  sheetCard: {
    borderRadius: radii.card,
    backgroundColor: colors.white,
    padding: spacing.md,
    gap: spacing.xs,
  },
  sheetTitle: {
    ...typography.title,
    color: colors.textPrimary,
    paddingHorizontal: spacing.xs,
    paddingBottom: 2,
  },
  sheetSubtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.xs,
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.control,
  },
  sheetRowText: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
  },
  sheetCancel: {
    marginTop: spacing.xs,
    minHeight: layout.minTouchTarget,
    borderRadius: radii.control,
    backgroundColor: colors.backgroundStart,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetCancelText: {
    ...typography.bodyStrong,
    color: colors.textSecondary,
  },
  pressed: {
    opacity: 0.82,
  },
});
