import { addDays, addMonths, daysInMonth, monthOf } from "./dates";
import { monthGrid, type DateCell } from "./v22";

export function outOfRange(iso: string, min?: string, max?: string): boolean {
  return Boolean((min && iso < min) || (max && iso > max));
}

export function clampDate(iso: string, min?: string, max?: string): string {
  if (min && iso < min) return min;
  if (max && iso > max) return max;
  return iso;
}

export function monthRange(month: string): { from: string; to: string } {
  return {
    from: `${month}-01`,
    to: `${month}-${String(daysInMonth(month)).padStart(2, "0")}`,
  };
}

export function monthWeeks(month: string): number {
  const grid = monthGrid(month);
  let end = grid.length;
  while (end > 7 && !grid[end - 1].inMonth) end -= 1;
  return Math.ceil(end / 7);
}

export function trimmedMonthCells(month: string): DateCell[] {
  return monthGrid(month).slice(0, monthWeeks(month) * 7);
}

export function canGoToMonth(
  month: string,
  delta: 1 | -1,
  min?: string,
  max?: string,
): boolean {
  const { from, to } = monthRange(addMonths(month, delta));
  if (max && from > max) return false;
  if (min && to < min) return false;
  return true;
}

export function initialPickerMonth(input: {
  value?: string;
  today: string;
  min?: string;
  max?: string;
}): string {
  const candidate = input.value || input.today;
  return monthOf(clampDate(candidate, input.min, input.max));
}

export function keyboardDateTarget(
  current: string,
  key: string,
  opts: { today: string; min?: string; max?: string; shiftKey?: boolean },
): string | null {
  let target: string | null = null;
  if (key === "ArrowLeft") target = addDays(current, -1);
  else if (key === "ArrowRight") target = addDays(current, 1);
  else if (key === "ArrowUp") target = addDays(current, -7);
  else if (key === "ArrowDown") target = addDays(current, 7);
  else if (key === "Home") target = opts.today;
  else if (key === "PageUp" || key === "PageDown") {
    const delta = (key === "PageDown" ? 1 : -1) * (opts.shiftKey ? 12 : 1);
    const month = addMonths(monthOf(current), delta);
    const day = Math.min(Number(current.slice(8)), daysInMonth(month));
    target = `${month}-${String(day).padStart(2, "0")}`;
  }
  if (!target) return null;
  return clampDate(target, opts.min, opts.max);
}

/** roving tabindex: um dia só na ordem de Tab */
export function rovingTabbableDate(input: {
  month: string;
  focused?: string;
  value?: string;
  today: string;
  min?: string;
  max?: string;
}): string | null {
  const usable = (iso?: string): iso is string =>
    Boolean(iso) && monthOf(iso as string) === input.month
    && !outOfRange(iso as string, input.min, input.max);
  if (usable(input.focused)) return input.focused;
  if (usable(input.value)) return input.value;
  if (usable(input.today)) return input.today;
  const { from, to } = monthRange(input.month);
  const first = clampDate(from, input.min, input.max);
  return first >= from && first <= to && !outOfRange(first, input.min, input.max)
    ? first
    : null;
}
