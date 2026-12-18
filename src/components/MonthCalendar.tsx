"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { CaretLeft, CaretRight } from "./icons";
import {
  addMonths, longDate, monthName, monthTitle, monthOf, todayStr, WEEKDAY_SHORT,
} from "@/lib/dates";
import {
  canGoToMonth,
  clampDate,
  initialPickerMonth,
  keyboardDateTarget,
  outOfRange,
  rovingTabbableDate,
  trimmedMonthCells,
} from "@/lib/month-calendar";

const WEEKDAYS = [...WEEKDAY_SHORT.slice(1), WEEKDAY_SHORT[0]];

// geometria inline: CSS antigo do SW esticava o hoje.
export const GRID_STYLE = {
  display: "grid",
  gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
  width: "100%",
  maxWidth: "100%",
  boxSizing: "border-box",
} as const;
export const CELL_STYLE = {
  width: "100%",
  minWidth: 0,
  maxWidth: "100%",
  boxSizing: "border-box",
  overflow: "hidden",
} as const;

export function MonthCalendar({
  value,
  today = todayStr(),
  min,
  max,
  onPick,
  month: controlledMonth,
  onMonthChange,
  showHeader = true,
  variant = "picker",
  renderDayExtra,
  dayAriaLabel,
  ariaLabel = "Calendário",
  className = "",
}: {
  value?: string;
  today?: string;
  min?: string;
  max?: string;
  onPick: (iso: string) => void;
  month?: string;
  onMonthChange?: (month: string) => void;
  showHeader?: boolean;
  variant?: "picker" | "month";
  renderDayExtra?: (iso: string) => ReactNode;
  dayAriaLabel?: (iso: string) => string;
  ariaLabel?: string;
  className?: string;
}) {
  const [ownMonth, setOwnMonth] = useState(() =>
    initialPickerMonth({ value, today, min, max }),
  );
  const month = controlledMonth ?? ownMonth;
  const [focusedDate, setFocusedDate] = useState<string>(() =>
    clampDate(value || today, min, max),
  );
  const gridRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<string | null>(null);

  function goToMonth(next: string) {
    if (controlledMonth === undefined) setOwnMonth(next);
    onMonthChange?.(next);
  }

  useEffect(() => {
    if (!pendingFocus.current) return;
    const el = gridRef.current?.querySelector<HTMLElement>(
      `[data-date="${pendingFocus.current}"]`,
    );
    if (el) {
      el.focus({ preventScroll: true });
      pendingFocus.current = null;
    }
  }, [month, focusedDate]);

  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const from = (e.target as HTMLElement).dataset?.date;
    if (!from) return;
    const target = keyboardDateTarget(from, e.key, {
      today,
      min,
      max,
      shiftKey: e.shiftKey,
    });
    if (!target) return;
    e.preventDefault();
    if (target === from) return;
    setFocusedDate(target);
    pendingFocus.current = target;
    if (monthOf(target) !== month) goToMonth(monthOf(target));
    else {
      requestAnimationFrame(() => {
        if (pendingFocus.current !== target) return;
        gridRef.current
          ?.querySelector<HTMLElement>(`[data-date="${target}"]`)
          ?.focus({ preventScroll: true });
        pendingFocus.current = null;
      });
    }
  }

  const monthVariant = variant === "month";
  const tabbableDate = rovingTabbableDate({
    month,
    focused: focusedDate,
    value: value || undefined,
    today,
    min,
    max,
  });

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`${className} ${monthVariant ? "max-sm:[&_.month-day]:!min-h-11 max-sm:[&_.month-day]:!items-center max-sm:[&_.month-day]:!px-0.5 max-sm:[&_.month-day]:!py-1" : ""}`}
    >
      {showHeader && (
        <div className="mb-1.5 flex flex-nowrap items-center justify-between gap-1.5 sm:gap-2">
          <button
            type="button"
            className="btn-ghost !h-10 !w-10 !min-h-11 !min-w-11 shrink-0 !p-0 sm:!h-11 sm:!w-11 sm:!min-h-11 sm:!min-w-11"
            style={{ borderRadius: "12px 9px 13px 9px / 9px 13px 9px 12px" }}
            disabled={!canGoToMonth(month, -1, min, max)}
            onClick={() => goToMonth(addMonths(month, -1))}
            aria-label="Mês anterior"
          >
            <CaretLeft size={18} aria-hidden />
          </button>
          <p className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-center" aria-live="polite">
            <span className="marker num text-base leading-tight min-[380px]:text-lg sm:text-xl">
              {monthTitle(month, today)}
            </span>
          </p>
          <button
            type="button"
            className="btn-ghost !h-10 !w-10 !min-h-11 !min-w-11 shrink-0 !p-0 sm:!h-11 sm:!w-11 sm:!min-h-11 sm:!min-w-11"
            style={{ borderRadius: "9px 12px 9px 13px / 12px 9px 13px 9px" }}
            disabled={!canGoToMonth(month, 1, min, max)}
            onClick={() => goToMonth(addMonths(month, 1))}
            aria-label="Próximo mês"
          >
            <CaretRight size={18} aria-hidden />
          </button>
        </div>
      )}
      <div
        className="month-weekdays text-[13px] font-bold text-[var(--muted)]"
        style={GRID_STYLE}
        aria-hidden
      >
        {WEEKDAYS.map((d) => (
          <span key={d} className="min-w-0 py-1 text-center leading-none">
            <span className={d === "sáb" || d === "dom" ? "marker" : undefined}>{d}</span>
          </span>
        ))}
      </div>
      <div
        ref={gridRef}
        className="month-grid"
        style={{ ...GRID_STYLE, gap: "0.125rem" }}
        role="group"
        aria-label={`Dias de ${monthName(month)}`}
        onKeyDown={handleKeyDown}
      >
        {trimmedMonthCells(month).map((cell) => {
          if (!cell.inMonth) return <span key={cell.iso} className="month-day-blank" style={CELL_STYLE} aria-hidden />;
          const selected = value === cell.iso;
          const isToday = cell.iso === today;
          const disabled = outOfRange(cell.iso, min, max);
          return (
            <button
              key={cell.iso}
              type="button"
              data-date={cell.iso}
              disabled={disabled}
              tabIndex={tabbableDate === cell.iso ? 0 : -1}
              aria-pressed={selected}
              aria-current={isToday ? "date" : undefined}
              aria-label={
                dayAriaLabel?.(cell.iso)
                ?? `${longDate(cell.iso)}${isToday ? " (hoje)" : ""}${selected ? " (selecionado)" : ""}`
              }
              onClick={() => {
                setFocusedDate(cell.iso);
                onPick(cell.iso);
              }}
              onFocus={() => setFocusedDate(cell.iso)}
              data-variant={monthVariant ? "month" : "picker"}
              data-selected={selected || undefined}
              data-today={isToday || undefined}
              className="month-day pressable"
              style={CELL_STYLE}
            >
              <span
                className={`month-day-number ${isToday && !selected ? "marker" : ""}`}
              >
                {cell.day}
              </span>
              {monthVariant && renderDayExtra?.(cell.iso)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
