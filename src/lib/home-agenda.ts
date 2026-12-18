import { addDays } from "./dates";
import { calendarEntries, type CalendarEntry } from "./v4";
import type { AppData } from "./types";

export function upcomingAgendaEvents(
  data: AppData,
  today: string,
  days = 7,
): CalendarEntry[] {
  return calendarEntries(data, today, addDays(today, days))
    .filter((e) => e.kind === "evento")
    .sort((a, b) =>
      `${a.date}${a.time ?? "99:99"}${a.title}`.localeCompare(
        `${b.date}${b.time ?? "99:99"}${b.title}`,
      ),
    );
}

export function agendaStripEvents(
  data: AppData,
  today: string,
): CalendarEntry[] {
  return upcomingAgendaEvents(data, today, 1);
}

export function shouldShowAgendaStrip({
  calendarioOn,
  widgetRendered,
  stripEvents,
}: {
  calendarioOn: boolean;
  widgetRendered: boolean;
  stripEvents: CalendarEntry[];
}): boolean {
  return calendarioOn && !widgetRendered && stripEvents.length > 0;
}
