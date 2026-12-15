import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, glass, layout, radii, spacing, typography } from '../theme/tokens';
import type { SupportedLanguage } from '../types/models';

const LOCALE_MAP: Record<SupportedLanguage, string> = {
  es: 'es-CO',
  en: 'en-US',
};

const WEEKDAYS: Record<SupportedLanguage, readonly string[]> = {
  es: ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sa', 'Do'],
  en: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
};

export interface DatePickerModalProps {
  visible: boolean;
  valueIso: string;
  language: SupportedLanguage;
  onSelect: (nextIso: string) => void;
  onClose: () => void;
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function mergeDayWithTime(year: number, month: number, day: number, referenceIso: string): string {
  const ref = new Date(referenceIso);
  const now = new Date();
  const base = Number.isNaN(ref.getTime()) ? now : ref;
  const merged = new Date(
    year,
    month,
    day,
    base.getHours(),
    base.getMinutes(),
    base.getSeconds(),
    base.getMilliseconds(),
  );
  return merged.toISOString();
}

export function DatePickerModal({
  visible,
  valueIso,
  language,
  onSelect,
  onClose,
}: DatePickerModalProps) {
  const { t } = useTranslation();

  const selectedDate = useMemo(() => {
    const parsed = new Date(valueIso);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  }, [valueIso]);

  const [displayYear, setDisplayYear] = useState(selectedDate.getFullYear());
  const [displayMonth, setDisplayMonth] = useState(selectedDate.getMonth());

  useEffect(() => {
    if (visible) {
      setDisplayYear(selectedDate.getFullYear());
      setDisplayMonth(selectedDate.getMonth());
    }
  }, [selectedDate, visible]);

  const today = useMemo(() => startOfLocalDay(new Date()), []);
  const yesterday = useMemo(() => {
    const d = new Date(today);
    d.setDate(today.getDate() - 1);
    return d;
  }, [today]);

  const canGoNextMonth =
    displayYear < today.getFullYear() ||
    (displayYear === today.getFullYear() && displayMonth < today.getMonth());

  const monthLabel = useMemo(() => {
    const d = new Date(displayYear, displayMonth, 1);
    const formatted = new Intl.DateTimeFormat(LOCALE_MAP[language], {
      month: 'long',
      year: 'numeric',
    }).format(d);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }, [displayMonth, displayYear, language]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(displayYear, displayMonth, 1);
    // Monday-first index (0 = Mon ... 6 = Sun)
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(displayYear, displayMonth + 1, 0).getDate();

    const cells: (number | null)[] = [];
    for (let i = 0; i < startOffset; i += 1) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push(day);
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  }, [displayMonth, displayYear]);

  const handlePrevMonth = () => {
    if (displayMonth === 0) {
      setDisplayYear((y) => y - 1);
      setDisplayMonth(11);
    } else {
      setDisplayMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (!canGoNextMonth) {
      return;
    }
    if (displayMonth === 11) {
      setDisplayYear((y) => y + 1);
      setDisplayMonth(0);
    } else {
      setDisplayMonth((m) => m + 1);
    }
  };

  const handlePickDay = (day: number) => {
    const candidate = new Date(displayYear, displayMonth, day);
    if (candidate.getTime() > today.getTime()) {
      return;
    }
    onSelect(mergeDayWithTime(displayYear, displayMonth, day, valueIso));
    onClose();
  };

  const handleQuickPick = (target: Date) => {
    onSelect(
      mergeDayWithTime(
        target.getFullYear(),
        target.getMonth(),
        target.getDate(),
        valueIso,
      ),
    );
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title}>{t('transaction.datePickerTitle')}</Text>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
            >
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </Pressable>
          </View>

          {/* Quick Shortcuts: Hoy / Ayer */}
          <View style={styles.quickRow}>
            <Pressable
              onPress={() => handleQuickPick(today)}
              style={[
                styles.quickPill,
                isSameDay(selectedDate, today) && styles.quickPillActive,
              ]}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.quickPillText,
                  isSameDay(selectedDate, today) && styles.quickPillTextActive,
                ]}
              >
                {t('common.today')}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => handleQuickPick(yesterday)}
              style={[
                styles.quickPill,
                isSameDay(selectedDate, yesterday) && styles.quickPillActive,
              ]}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.quickPillText,
                  isSameDay(selectedDate, yesterday) && styles.quickPillTextActive,
                ]}
              >
                {t('common.yesterday')}
              </Text>
            </Pressable>
          </View>

          {/* Month Navigation */}
          <View style={styles.monthBar}>
            <Pressable
              onPress={handlePrevMonth}
              style={({ pressed }) => [styles.monthNavBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={t('transaction.datePrevMonth')}
            >
              <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
            </Pressable>

            <Text style={styles.monthTitle}>{monthLabel}</Text>

            <Pressable
              onPress={handleNextMonth}
              disabled={!canGoNextMonth}
              style={({ pressed }) => [
                styles.monthNavBtn,
                !canGoNextMonth && styles.disabledNav,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={t('transaction.dateNextMonth')}
            >
              <Ionicons
                name="chevron-forward"
                size={20}
                color={canGoNextMonth ? colors.textPrimary : colors.textSecondary}
              />
            </Pressable>
          </View>

          {/* Weekday Headers */}
          <View style={styles.weekRow}>
            {WEEKDAYS[language].map((dayName) => (
              <Text key={dayName} style={styles.weekdayLabel}>
                {dayName}
              </Text>
            ))}
          </View>

          {/* Days Grid */}
          <View style={styles.grid}>
            {calendarCells.map((day, idx) => {
              if (day === null) {
                return <View key={`empty-${idx}`} style={styles.dayCell} />;
              }

              const cellDate = new Date(displayYear, displayMonth, day);
              const isFuture = cellDate.getTime() > today.getTime();
              const isSelected = isSameDay(cellDate, selectedDate);
              const isTodayCell = isSameDay(cellDate, today);

              return (
                <Pressable
                  key={`day-${day}`}
                  onPress={() => handlePickDay(day)}
                  disabled={isFuture}
                  style={({ pressed }) => [
                    styles.dayCell,
                    isTodayCell && !isSelected && styles.dayCellToday,
                    isSelected && styles.dayCellSelected,
                    isFuture && styles.dayCellDisabled,
                    pressed && !isFuture && styles.pressed,
                  ]}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.dayText,
                      isTodayCell && !isSelected && styles.dayTextToday,
                      isSelected && styles.dayTextSelected,
                      isFuture && styles.dayTextDisabled,
                    ]}
                  >
                    {day}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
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
    padding: spacing.md,
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
  },
  quickRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  quickPill: {
    flex: 1,
    minHeight: 38,
    borderRadius: radii.pill,
    backgroundColor: colors.backgroundStart,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickPillActive: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  quickPillText: {
    ...typography.captionStrong,
    color: colors.textSecondary,
  },
  quickPillTextActive: {
    color: colors.primary,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  monthNavBtn: {
    width: layout.minTouchTarget - 8,
    height: layout.minTouchTarget - 8,
    borderRadius: radii.pill,
    backgroundColor: colors.backgroundStart,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledNav: {
    opacity: 0.35,
  },
  monthTitle: {
    ...typography.bodyStrong,
    color: colors.textPrimary,
  },
  weekRow: {
    flexDirection: 'row',
  },
  weekdayLabel: {
    flex: 1,
    textAlign: 'center',
    ...typography.micro,
    color: colors.textSecondary,
    paddingVertical: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
  },
  dayCellToday: {
    borderWidth: 1,
    borderColor: colors.primary,
  },
  dayCellSelected: {
    backgroundColor: colors.primary,
  },
  dayCellDisabled: {
    opacity: 0.3,
  },
  dayText: {
    ...typography.body,
    color: colors.textPrimary,
    fontVariant: [...typography.tabularVariant],
  },
  dayTextToday: {
    color: colors.primary,
    fontWeight: '600',
  },
  dayTextSelected: {
    color: colors.white,
    fontWeight: '700',
  },
  dayTextDisabled: {
    color: colors.textSecondary,
  },
  pressed: {
    opacity: 0.8,
  },
});
