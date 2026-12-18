import { addDays } from "./dates";
import type { AppData, StudyItem } from "./types";

export const PLANNED_DURATIONS = [15, 25, 50] as const;
export const DEFAULT_PLANNED_MINUTES = 25;

export function plannedMinutesOf(item: Pick<StudyItem, "plannedMinutes">): number {
  const m = item.plannedMinutes;
  return typeof m === "number" && Number.isFinite(m) && m >= 1
    ? Math.min(120, Math.round(m))
    : DEFAULT_PLANNED_MINUTES;
}

export function plannedStudyItems(
  data: Pick<AppData, "studyItems">,
  today: string,
  opts: { pastDays?: number; futureDays?: number | null; limit?: number } = {},
): StudyItem[] {
  const from = addDays(today, -(opts.pastDays ?? 7));
  const to = opts.futureDays == null ? null : addDays(today, opts.futureDays);
  const items = data.studyItems
    .filter((i) => !i.done && i.date && i.date >= from && (to == null || i.date <= to))
    // hora sem zero à esquerda ("9:00") não pode vir depois de "15:00"
    .sort((a, b) =>
      `${a.date}${(a.time ?? "").padStart(5, "0")}`.localeCompare(
        `${b.date}${(b.time ?? "").padStart(5, "0")}`,
      ),
    );
  return opts.limit != null ? items.slice(0, Math.max(0, opts.limit)) : items;
}

export interface FocusSeed {
  studyItemId: string;
  goal: string;
  minutes: number;
}

export function focusSeedFor(item: StudyItem): FocusSeed {
  return { studyItemId: item.id, goal: item.title, minutes: plannedMinutesOf(item) };
}

export function completePlannedStudy(
  data: AppData,
  input: { studyItemId: string; minutes: number; date: string; logId: string; createdAt: string; goal?: string },
): boolean {
  if (!Number.isFinite(input.minutes) || input.minutes < 1) return false;
  const item = data.studyItems.find((i) => i.id === input.studyItemId);
  if (item) item.done = true;
  if (data.focusLogs.some((l) => l.studyItemId === input.studyItemId)) return false;
  data.focusLogs.push({
    id: input.logId,
    date: input.date,
    minutes: Math.round(input.minutes),
    taskId: null,
    subjectId: item?.subjectId ?? null,
    goal: (input.goal?.trim() || item?.title || "").trim() || null,
    studyItemId: input.studyItemId,
    createdAt: input.createdAt,
  });
  return true;
}
