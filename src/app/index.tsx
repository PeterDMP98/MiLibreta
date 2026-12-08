import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AmountDisplay } from '../components/AmountDisplay';
import { GlassCard } from '../components/GlassCard';
import { ScreenBackground } from '../components/ScreenBackground';
import { SyncStatusBadge } from '../components/SyncStatusBadge';
import { getGlobalBalanceSummary, listDebtors } from '../db/debtorRepo';
import { triggerBackgroundSync } from '../services/syncEngine';
import { useAppStore } from '../store/useAppStore';
import { colors, glass, layout, radii, spacing, typography } from '../theme/tokens';
import type {
  DebtorFilter,
  DebtorWithBalance,
  GlobalBalanceSummary,
} from '../types/models';
import { formatRelativeDate } from '../utils/date';

const FILTERS: { key: DebtorFilter; labelKey: string }[] = [
  { key: 'all', labelKey: 'home.filters.all' },
  { key: 'with_debt', labelKey: 'home.filters.withDebt' },
  { key: 'settled', labelKey: 'home.filters.settled' },
];

export default function HomeScreen() {
  const { t } = useTranslation();
  const router = useRouter();

  const searchQuery = useAppStore((state) => state.searchQuery);
  const debtorFilter = useAppStore((state) => state.debtorFilter);
  const language = useAppStore((state) => state.language);
  const dataVersion = useAppStore((state) => state.dataVersion);
  const setSearchQuery = useAppStore((state) => state.setSearchQuery);
  const setDebtorFilter = useAppStore((state) => state.setDebtorFilter);

  const [debtors, setDebtors] = useState<DebtorWithBalance[]>([]);
  const [summary, setSummary] = useState<GlobalBalanceSummary>({
    totalReceivable: 0,
    debtorsWithDebtCount: 0,
    totalDebtorsCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      }
      setLoadError(false);
      try {
        const [rows, globalSummary] = await Promise.all([
          listDebtors({ search: searchQuery, filter: debtorFilter }),
          getGlobalBalanceSummary(),
        ]);
        setDebtors(rows);
        setSummary(globalSummary);
      } catch {
        setLoadError(true);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [debtorFilter, searchQuery],
  );

  useFocusEffect(
    useCallback(() => {
      void loadData(false);
    }, [dataVersion, loadData]),
  );

  const handleNewTransaction = () => {
    setFabOpen(false);
    if (summary.totalDebtorsCount === 0) {
      Alert.alert(t('common.appName'), t('home.noDebtorsForTransaction'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('home.fabNewDebtor'),
          onPress: () => router.push('/debtor/form'),
        },
      ]);
      return;
    }
    router.push('/modal/transaction');
  };

  const handleNewDebtor = () => {
    setFabOpen(false);
    router.push('/debtor/form');
  };

  const renderDebtorItem = ({ item }: { item: DebtorWithBalance }) => {
    const lastMovementLabel = item.last_transaction_at
      ? t('home.lastMovement', {
          date: formatRelativeDate(item.last_transaction_at, language, {
            today: t('common.today'),
            yesterday: t('common.yesterday'),
          }),
        })
      : t('home.noMovementsYet');

    const isCredit = item.balance < 0;
    const isSettled = item.balance === 0;

    return (
      <Pressable
        onPress={() => router.push({ pathname: '/debtor/[id]', params: { id: item.id } })}
        style={({ pressed }) => [styles.cardPressable, pressed && styles.cardPressed]}
        accessibilityRole="button"
      >
        <GlassCard disableBlur contentStyle={styles.debtorRow}>
          <View style={styles.debtorInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.debtorName} numberOfLines={1}>
                {item.name}
              </Text>
              {item.nickname ? (
                <Text style={styles.debtorNickname} numberOfLines={1}>
                  · {item.nickname}
                </Text>
              ) : null}
            </View>
            <Text style={styles.lastMovementText} numberOfLines={1}>
              {lastMovementLabel}
            </Text>
          </View>

          <View style={styles.debtorAmountCol}>
            <AmountDisplay
              amountCents={item.balance}
              size="title"
              tone="auto"
              absolute={isCredit}
            />
            {isCredit ? (
              <View style={styles.statusChipPayment}>
                <Text style={styles.statusChipPaymentText}>{t('home.creditBadge')}</Text>
              </View>
            ) : isSettled ? (
              <View style={styles.statusChipPayment}>
                <Text style={styles.statusChipPaymentText}>{t('home.settledBadge')}</Text>
              </View>
            ) : null}
          </View>
        </GlassCard>
      </Pressable>
    );
  };

  const renderEmptyState = () => {
    if (loading) {
      return (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      );
    }

    if (loadError) {
      return (
        <GlassCard style={styles.emptyCard} contentStyle={styles.emptyCardContent}>
          <Ionicons name="alert-circle-outline" size={32} color={colors.debt} />
          <Text style={styles.emptyTitle}>{t('errors.generic')}</Text>
          <Pressable
            style={styles.emptyCtaButton}
            onPress={() => void loadData(false)}
            accessibilityRole="button"
          >
            <Text style={styles.emptyCtaText}>{t('common.retry')}</Text>
          </Pressable>
        </GlassCard>
      );
    }

    const isFiltered = searchQuery.trim().length > 0 || debtorFilter !== 'all';

    if (isFiltered && summary.totalDebtorsCount > 0) {
      return (
        <GlassCard style={styles.emptyCard} contentStyle={styles.emptyCardContent}>
          <Ionicons name="search-outline" size={32} color={colors.textSecondary} />
          <Text style={styles.emptyTitle}>{t('home.noResultsTitle')}</Text>
          <Text style={styles.emptySubtitle}>{t('home.noResultsSubtitle')}</Text>
        </GlassCard>
      );
    }

    return (
      <GlassCard style={styles.emptyCard} contentStyle={styles.emptyCardContent}>
        <Ionicons name="book-outline" size={36} color={colors.primary} />
        <Text style={styles.emptyTitle}>{t('home.emptyTitle')}</Text>
        <Text style={styles.emptySubtitle}>{t('home.emptySubtitle')}</Text>
        <Pressable
          style={styles.emptyCtaButton}
          onPress={handleNewDebtor}
          accessibilityRole="button"
        >
          <Ionicons name="person-add-outline" size={18} color={colors.white} />
          <Text style={styles.emptyCtaText}>{t('home.fabNewDebtor')}</Text>
        </Pressable>
      </GlassCard>
    );
  };

  return (
    <ScreenBackground>
      <View style={styles.container}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <Text style={styles.brandTitle}>{t('common.appName')}</Text>
          <View style={styles.topBarRight}>
            <SyncStatusBadge onPress={() => router.push('/settings')} />
            <Pressable
              onPress={() => router.push('/settings')}
              style={({ pressed }) => [styles.iconButton, pressed && styles.cardPressed]}
              accessibilityRole="button"
              accessibilityLabel={t('settings.title')}
            >
              <Ionicons name="settings-outline" size={22} color={colors.textPrimary} />
            </Pressable>
          </View>
        </View>

        {/* Global Balance Glass Card */}
        <GlassCard style={styles.balanceCard} contentStyle={styles.balanceCardContent}>
          <Text style={styles.balanceLabel}>{t('home.totalReceivable')}</Text>
          <AmountDisplay
            amountCents={summary.totalReceivable}
            size="hero"
            tone={summary.totalReceivable > 0 ? 'debt' : 'payment'}
          />
          <Text style={styles.balanceSubtitle}>
            {summary.debtorsWithDebtCount > 0
              ? t('home.debtorsWithDebt', { count: summary.debtorsWithDebtCount })
              : t('home.noPendingDebtors')}
          </Text>
        </GlassCard>

        {/* Instant Search */}
        <View style={styles.searchContainer}>
          <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t('home.searchPlaceholder')}
            placeholderTextColor={colors.textSecondary}
            style={styles.searchInput}
            returnKeyType="search"
            autoCorrect={false}
          />
          {searchQuery.length > 0 ? (
            <Pressable
              onPress={() => setSearchQuery('')}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t('common.clear')}
            >
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        {/* Pill Filters */}
        <View style={styles.filterRow}>
          {FILTERS.map((filterItem) => {
            const active = debtorFilter === filterItem.key;
            return (
              <Pressable
                key={filterItem.key}
                onPress={() => setDebtorFilter(filterItem.key)}
                style={[styles.filterPill, active && styles.filterPillActive]}
                accessibilityRole="button"
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {t(filterItem.labelKey)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Debtors List */}
        <FlatList
          data={debtors}
          keyExtractor={(item) => item.id}
          renderItem={renderDebtorItem}
          ListEmptyComponent={renderEmptyState}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                triggerBackgroundSync();
                void loadData(true);
              }}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
        />
      </View>

      {/* FAB Speed-Dial Backdrop & Actions */}
      {fabOpen ? (
        <Pressable
          style={styles.fabBackdrop}
          onPress={() => setFabOpen(false)}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        >
          <View style={styles.fabMenu}>
            <Pressable
              onPress={handleNewTransaction}
              style={({ pressed }) => [styles.fabOption, pressed && styles.cardPressed]}
              accessibilityRole="button"
            >
              <View style={[styles.fabOptionIcon, { backgroundColor: colors.primarySoft }]}>
                <Ionicons name="swap-vertical-outline" size={20} color={colors.primary} />
              </View>
              <Text style={styles.fabOptionText}>{t('home.fabNewTransaction')}</Text>
            </Pressable>

            <Pressable
              onPress={handleNewDebtor}
              style={({ pressed }) => [styles.fabOption, pressed && styles.cardPressed]}
              accessibilityRole="button"
            >
              <View style={[styles.fabOptionIcon, { backgroundColor: colors.paymentSoft }]}>
                <Ionicons name="person-add-outline" size={20} color={colors.payment} />
              </View>
              <Text style={styles.fabOptionText}>{t('home.fabNewDebtor')}</Text>
            </Pressable>
          </View>
        </Pressable>
      ) : null}

      {/* Floating Action Button (+) */}
      <Pressable
        onPress={() => setFabOpen((prev) => !prev)}
        style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
        accessibilityRole="button"
        accessibilityLabel={fabOpen ? t('common.close') : t('home.fabNewTransaction')}
      >
        <Ionicons
          name={fabOpen ? 'close' : 'add'}
          size={28}
          color={colors.white}
        />
      </Pressable>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: spacing.screenPadding,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  brandTitle: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  iconButton: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: radii.pill,
    backgroundColor: colors.glassAndroid,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balanceCard: {
    marginBottom: spacing.md,
  },
  balanceCardContent: {
    gap: spacing.xs,
  },
  balanceLabel: {
    ...typography.captionStrong,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  balanceSubtitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.glassAndroid,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
    marginBottom: spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.textPrimary,
    paddingVertical: spacing.xs,
  },
  filterRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  filterPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.glassAndroid,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
  },
  filterPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: {
    ...typography.captionStrong,
    color: colors.textSecondary,
  },
  filterTextActive: {
    color: colors.white,
  },
  listContent: {
    paddingBottom: 108,
    gap: spacing.sm,
  },
  cardPressable: {
    borderRadius: radii.card,
  },
  cardPressed: {
    opacity: 0.85,
  },
  debtorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  debtorInfo: {
    flex: 1,
    gap: 4,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  debtorName: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  debtorNickname: {
    ...typography.caption,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  lastMovementText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  debtorAmountCol: {
    alignItems: 'flex-end',
    gap: 4,
    maxWidth: '42%',
  },
  statusChipPayment: {
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.paymentSoft,
  },
  statusChipPaymentText: {
    ...typography.micro,
    color: colors.payment,
  },
  centerState: {
    paddingVertical: spacing.lg * 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    marginTop: spacing.md,
  },
  emptyCardContent: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  emptyTitle: {
    ...typography.title,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  emptySubtitle: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  emptyCtaButton: {
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.control,
    backgroundColor: colors.primary,
  },
  emptyCtaText: {
    ...typography.bodyStrong,
    color: colors.white,
  },
  fabBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.modalBackdrop,
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
    paddingRight: spacing.screenPadding,
    paddingBottom: 92,
  },
  fabMenu: {
    gap: spacing.sm,
    alignItems: 'flex-end',
  },
  fabOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: layout.minTouchTarget,
    paddingLeft: spacing.sm,
    paddingRight: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: glass.borderWidth,
    borderColor: colors.glassBorder,
    shadowColor: colors.glassShadow,
    shadowOffset: glass.shadowOffset,
    shadowOpacity: glass.shadowOpacity,
    shadowRadius: glass.shadowRadius,
    elevation: 4,
  },
  fabOptionIcon: {
    width: 34,
    height: 34,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabOptionText: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
  },
  fab: {
    position: 'absolute',
    right: spacing.screenPadding,
    bottom: spacing.lg,
    width: 56,
    height: 56,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.glassShadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 16,
    elevation: 5,
  },
  fabPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.96 }],
  },
});
