import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/design-system';
import { CopyIconButton } from './CopyIconButton';
import {
  buildMonthCalendarCells,
  diffDaysBetween,
  formatIsoDateLocal,
  formatVietnameseFullDate,
  parseIsoDateLocal,
} from './utilityDrawerHelpers';
import styles from './CoordinatorUtilityDrawer.module.css';

const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function formatShortDdMmYyyy(iso: string): string {
  const parsed = parseIsoDateLocal(iso);
  if (!parsed) return iso;
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${parsed.getFullYear()}`;
}

interface DateCalculatorToolProps {
  onUse?: () => void;
}

/**
 * Standalone calendar date picker showing day difference from today to selected date.
 */
export const DateCalculatorTool: React.FC<DateCalculatorToolProps> = ({
  onUse,
}) => {
  const todayIso = useMemo(() => formatIsoDateLocal(new Date()), []);
  const initialDate = useMemo(() => new Date(), []);

  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [selectedIso, setSelectedIso] = useState(todayIso);

  const calendarCells = useMemo(
    () => buildMonthCalendarCells(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const dayDiff = diffDaysBetween(todayIso, selectedIso);
  const absDays = dayDiff !== null ? Math.abs(dayDiff) : null;
  const weeks = absDays !== null ? Math.floor(absDays / 7) : 0;
  const remainderDays = absDays !== null ? absDays % 7 : 0;

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const jumpToday = () => {
    onUse?.();
    const now = new Date();
    const iso = formatIsoDateLocal(now);
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedIso(iso);
  };

  const handleCalendarDayClick = (iso: string) => {
    onUse?.();
    setSelectedIso(iso);
  };

  const monthLabel = `Tháng ${viewMonth + 1}, ${viewYear}`;

  return (
    <section className={styles.toolCard} aria-label="Lịch tháng">
      <div className={styles.calendarHeader}>
        <Button
          size="small"
          variant="secondary"
          onClick={() => shiftMonth(-1)}
          aria-label="Tháng trước"
        >
          <ChevronLeft size={14} aria-hidden="true" />
        </Button>
        <span className={styles.calendarMonthTitle}>{monthLabel}</span>
        <div style={{ display: 'inline-flex', gap: 4 }}>
          <Button size="small" variant="secondary" onClick={jumpToday}>
            Hôm nay
          </Button>
          <Button
            size="small"
            variant="secondary"
            onClick={() => shiftMonth(1)}
            aria-label="Tháng sau"
          >
            <ChevronRight size={14} aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className={styles.calendarGrid} role="grid" aria-label={monthLabel}>
        {WEEKDAY_HEADERS.map((wd, idx) => {
          const isWeekend = idx >= 5;
          return (
            <div
              key={wd}
              className={`${styles.calendarWeekday} ${
                isWeekend ? styles.calendarWeekdayWeekend : ''
              }`.trim()}
            >
              {wd}
            </div>
          );
        })}
        {calendarCells.map((cell, idx) => {
          const isToday = cell.iso === todayIso;
          const isSelected = cell.iso === selectedIso;
          const isWeekend = idx % 7 >= 5;
          const classNames = [
            styles.calendarDayBtn,
            isWeekend && !isSelected ? styles.calendarDayWeekend : '',
            !cell.inCurrentMonth ? styles.calendarDayMuted : '',
            isToday && !isSelected ? styles.calendarDayToday : '',
            isSelected ? styles.calendarDaySelected : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <button
              key={cell.iso}
              type="button"
              className={classNames}
              onClick={() => handleCalendarDayClick(cell.iso)}
              aria-label={formatVietnameseFullDate(cell.iso)}
              aria-pressed={isSelected}
            >
              {cell.day}
            </button>
          );
        })}
      </div>

      <div className={styles.resultBox}>
        <div>
          <div className={styles.resultPrimaryText}>
            {dayDiff !== null ? `${dayDiff} ngày` : 'Ngày không hợp lệ'}
          </div>
          {absDays !== null && (
            <div className={styles.resultSubText}>
              {formatShortDdMmYyyy(todayIso)} → {formatShortDdMmYyyy(selectedIso)} • {weeks} tuần{' '}
              {remainderDays} ngày
            </div>
          )}
        </div>
        <CopyIconButton
          text={dayDiff !== null ? `${dayDiff} ngày` : ''}
          ariaLabel="Sao chép số ngày chênh lệch"
          disabled={dayDiff === null}
        />
      </div>
    </section>
  );
};
