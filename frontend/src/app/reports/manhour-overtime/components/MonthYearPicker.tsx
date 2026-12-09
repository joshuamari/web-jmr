'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import styles from '../report.module.css';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

type Clock = { year: number; monthIndex: number };

type MonthYearPickerProps = {
  id: string;
  labelledBy?: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
};

export function currentReportMonth(now = readClock()): string {
  return toMonthValue(now.year, now.monthIndex);
}

export function formatReportMonth(value: string): string {
  const parsed = parseReportMonth(value);
  if (!parsed) return value;
  return `${FULL_MONTHS[parsed.monthIndex]} ${parsed.year}`;
}

export function MonthYearPicker({ id, labelledBy, value, disabled, onChange }: MonthYearPickerProps) {
  const parsed = parseReportMonth(value);
  const [open, setOpen] = useState(false);
  const [clock, setClock] = useState<Clock | null>(null);
  const [viewYear, setViewYear] = useState(parsed?.year ?? 1);
  const [focusIndex, setFocusIndex] = useState(parsed?.monthIndex ?? 0);
  const currentYear = clock?.year ?? parsed?.year ?? 1;
  const currentMonthIndex = clock?.monthIndex ?? parsed?.monthIndex ?? 0;
  const rootRef = useRef<HTMLDivElement>(null);
  const monthRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const popoverId = useId();
  if (disabled && open) setOpen(false);

  useEffect(() => {
    setClock(readClock());
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    monthRefs.current[focusIndex]?.focus();
  }, [open, focusIndex, viewYear]);

  function openPicker() {
    const current = readClock();
    setClock(current);
    const year = parsed?.year ?? current.year;
    const monthIndex = parsed?.monthIndex ?? current.monthIndex;
    setViewYear(year);
    setFocusIndex(enabledIndex(year, monthIndex, current.year, current.monthIndex));
    setOpen(true);
  }

  function showYear(year: number) {
    if (year > currentYear || year < 1) return;
    setViewYear(year);
    setFocusIndex((current) => enabledIndex(year, current, currentYear, currentMonthIndex));
  }

  function moveFocus(delta: number) {
    const absolute = viewYear * 12 + focusIndex + delta;
    if (absolute < 0) return;
    const year = Math.floor(absolute / 12);
    const monthIndex = absolute % 12;
    if (isFutureMonth(year, monthIndex, currentYear, currentMonthIndex)) return;
    setViewYear(year);
    setFocusIndex(monthIndex);
  }

  function choose(year: number, monthIndex: number) {
    if (isFutureMonth(year, monthIndex, currentYear, currentMonthIndex)) return;
    const next = toMonthValue(year, monthIndex);
    setOpen(false);
    if (next !== value) onChange(next);
  }

  function onGridKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowRight') moveFocus(1);
    else if (event.key === 'ArrowLeft') moveFocus(-1);
    else if (event.key === 'ArrowDown') moveFocus(3);
    else if (event.key === 'ArrowUp') moveFocus(-3);
    else if (event.key === 'Home') setFocusIndex(0);
    else if (event.key === 'End') setFocusIndex(lastEnabledIndex(viewYear, currentYear, currentMonthIndex));
    else if (event.key === 'PageUp') showYear(viewYear - 1);
    else if (event.key === 'PageDown') showYear(viewYear + 1);
    else if (event.key === 'Enter' || event.key === ' ') choose(viewYear, focusIndex);
    else return;
    event.preventDefault();
  }

  const rows = [0, 1, 2, 3].map((row) => [0, 1, 2].map((column) => row * 3 + column));

  return (
    <div className={styles.monthControl} ref={rootRef}>
      <button
        type="button"
        id={id}
        className={styles.monthButton}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={popoverId}
        aria-labelledby={labelledBy ? `${labelledBy} ${id}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openPicker())}
      >
        <Calendar size={14} strokeWidth={1.75} aria-hidden="true" className={styles.monthIcon} />
        <span className={styles.monthButtonLabel}>{formatReportMonth(value)}</span>
        <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" className={open ? styles.chevronOpen : styles.chevron} />
      </button>
      {open ? (
        <div className={styles.monthPopover} id={popoverId} role="dialog" aria-label="Choose month">
          <div className={styles.monthYearBar}>
            <button type="button" className={styles.monthNav} aria-label="Previous year" disabled={viewYear <= 1} onClick={() => showYear(viewYear - 1)}>
              <ChevronLeft size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <span className={styles.monthYear}>{viewYear}</span>
            <button
              type="button"
              className={styles.monthNav}
              aria-label="Next year"
              disabled={viewYear >= currentYear}
              onClick={() => showYear(viewYear + 1)}
            >
              <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
          <div
            className={styles.monthGrid}
            role="grid"
            aria-label={`Months in ${viewYear}`}
            onKeyDown={onGridKeyDown}
          >
            {rows.map((row) => (
              <div className={styles.monthRow} role="row" key={row[0]}>
                {row.map((monthIndex) => {
                  const future = isFutureMonth(viewYear, monthIndex, currentYear, currentMonthIndex);
                  const selected = parsed?.year === viewYear && parsed.monthIndex === monthIndex;
                  return (
                    <button
                      key={monthIndex}
                      ref={(node) => { monthRefs.current[monthIndex] = node; }}
                      type="button"
                      role="gridcell"
                      className={selected ? `${styles.monthCell} ${styles.monthCellSelected}` : styles.monthCell}
                      aria-label={monthButtonLabel(viewYear, monthIndex)}
                      aria-selected={selected}
                      aria-disabled={future}
                      disabled={future}
                      tabIndex={monthIndex === focusIndex ? 0 : -1}
                      onClick={() => choose(viewYear, monthIndex)}
                    >
                      {MONTH_LABELS[monthIndex]}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <button type="button" className={styles.monthShortcut} onClick={() => choose(currentYear, currentMonthIndex)}>
            Current Month
          </button>
        </div>
      ) : null}
    </div>
  );
}

function parseReportMonth(value: string): { year: number; monthIndex: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (!Number.isInteger(year) || monthIndex < 0 || monthIndex > 11) return null;
  return { year, monthIndex };
}

function toMonthValue(year: number, monthIndex: number): string {
  return `${String(year).padStart(4, '0')}-${String(monthIndex + 1).padStart(2, '0')}`;
}

function isFutureMonth(year: number, monthIndex: number, currentYear: number, currentMonthIndex: number): boolean {
  return year > currentYear || (year === currentYear && monthIndex > currentMonthIndex);
}

function lastEnabledIndex(year: number, currentYear: number, currentMonthIndex: number): number {
  if (year < currentYear) return 11;
  if (year > currentYear) return 0;
  return currentMonthIndex;
}

function enabledIndex(year: number, monthIndex: number, currentYear: number, currentMonthIndex: number): number {
  if (!isFutureMonth(year, monthIndex, currentYear, currentMonthIndex)) return monthIndex;
  return lastEnabledIndex(year, currentYear, currentMonthIndex);
}

function readClock(): Clock {
  const now = new Date();
  return { year: now.getFullYear(), monthIndex: now.getMonth() };
}

function monthButtonLabel(year: number, monthIndex: number): string {
  return `${FULL_MONTHS[monthIndex]} ${year}`;
}
