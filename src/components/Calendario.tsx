"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CalendarCheck,
  CalendarDots,
  CaretDown,
  CaretLeft,
  CaretRight,
  CheckSquare,
  Coins,
  Drop,
  Folder,
  GraduationCap,
  Leaf,
  Note,
  Plus,
  Receipt,
  MOOD_FACES,
  Smiley,
  Target,
  Warning,
} from "./icons";
import { accentVars, type Accent, type AppIcon } from "./icons";
import { toggleTask, upsertCheckin } from "@/lib/actions";
import {
  addDays,
  addMonths,
  brl,
  hourMinuteNow,
  isDateStr,
  longDate,
  monthName,
  monthTitle,
  monthOf,
  parseMoneyToCents,
  shortDate,
  todayStr,
  weekStart,
  weekTitle,
  weekdayLong,
  weekdayShort,
} from "@/lib/dates";
import {
  agendaDaysToShow,
  daySheetVisibility,
  daySummary,
  monthCellMarkers,
  visibleCalendarEntries,
  type DayBill,
  type VisibleCalendarEntry,
  type VisibleCalendarKind,
} from "@/lib/day-summary";
import { monthRange } from "@/lib/month-calendar";
import { dayAddKinds, type DayAddKind } from "@/lib/v22";
import { PLANNED_DURATIONS, plannedMinutesOf } from "@/lib/foco-planejado";
import { inferCategoryFromDescription } from "@/lib/finance-categories";
import {
  categoriesForKind,
  defaultCategoryForKind,
  uid,
  type BillKind,
  type EventRecurrence,
  type Priority,
  type StudyItemKind,
  type TxKind,
} from "@/lib/types";
import { useData } from "./DataContext";
import { RevisaoMes, RevisaoSemana } from "./Semana";
import { toggleBillPayment } from "@/lib/v30";
import { ChoiceChips, Sheet } from "./Sheet";
import { DateField, Field, NotebookSelect, PageHeader, TimeField, type AppTab } from "./ui";
import { CELL_STYLE, GRID_STYLE, MonthCalendar } from "./MonthCalendar";

export type CalendarioNavigate = (tab: AppTab, itemId?: string) => void;

const VISIBLE_KINDS: VisibleCalendarKind[] = [
  "evento", "tarefa", "conta", "estudo", "meta", "projeto",
];
const KIND_LABEL: Record<VisibleCalendarKind, string> = {
  evento: "Compromisso", tarefa: "Tarefa", conta: "Conta", estudo: "Foco",
  meta: "Meta", projeto: "Projeto",
};
const KIND_COLOR: Record<VisibleCalendarKind, string> = {
  evento: "var(--viz-5)", tarefa: "var(--viz-3)", conta: "var(--viz-4)",
  estudo: "var(--viz-2)", meta: "var(--viz-1)", projeto: "var(--viz-6)",
};
const KIND_ACCENT: Record<VisibleCalendarKind, Accent> = {
  evento: "blue", tarefa: "mint", conta: "butter", estudo: "lavender",
  meta: "pink", projeto: "peach",
};
const KIND_ICON: Record<VisibleCalendarKind, AppIcon> = {
  evento: CalendarDots, tarefa: CheckSquare, conta: Receipt,
  estudo: GraduationCap, meta: Target, projeto: Folder,
};
const KIND_SHAPE_LABEL: Record<VisibleCalendarKind, string> = {
  evento: "círculo", tarefa: "quadrado", conta: "losango",
  estudo: "triângulo", meta: "estrela", projeto: "hexágono",
};
const KIND_SHAPE_POINTS: Partial<Record<VisibleCalendarKind, string>> = {
  conta: "5,0.9 9.1,5 5,9.1 0.9,5",
  estudo: "5,1.1 9.1,8.9 0.9,8.9",
  meta: "5,0.7 6.2,3.6 9.3,3.7 6.9,5.7 7.8,8.8 5,7 2.2,8.8 3.1,5.7 0.7,3.7 3.8,3.6",
  projeto: "2.6,1.1 7.4,1.1 9.4,5 7.4,8.9 2.6,8.9 0.6,5",
};
const KIND_TAB: Record<VisibleCalendarKind, AppTab> = {
  evento: "calendario", tarefa: "tarefas", conta: "financas",
  estudo: "estudos", meta: "metas", projeto: "projetos",
};
const KIND_TAB_LABEL: Record<VisibleCalendarKind, string> = {
  evento: "Calendário", tarefa: "Tarefas", conta: "Finanças",
  estudo: "Foco", meta: "Metas", projeto: "Projetos",
};
const STUDY_KIND_LABEL: Record<StudyItemKind, string> = {
  atividade: "Atividade", prova: "Prova", entrega: "Entrega", aula: "Aula",
};
const MOOD_LABELS = ["", "Péssimo", "Ruim", "Ok", "Bom", "Ótimo"];
const MOOD_BY_VALUE: (AppIcon | null)[] = [null, ...MOOD_FACES];

function KindShape({ kind, size = 10 }: { kind: VisibleCalendarKind; size?: number }) {
  const common = {
    fill: KIND_COLOR[kind],
    stroke: "var(--pencil)",
    strokeWidth: 0.9,
    strokeLinejoin: "round" as const,
  };
  return (
    <svg
      aria-hidden
      className="block shrink-0"
      width={size}
      height={size}
      viewBox="0 0 10 10"
      focusable="false"
    >
      {kind === "evento" ? (
        <circle cx="5" cy="5" r="4" {...common} />
      ) : kind === "tarefa" ? (
        <rect x="1.1" y="1.1" width="7.8" height="7.8" rx="1.6" {...common} />
      ) : (
        <polygon points={KIND_SHAPE_POINTS[kind]} {...common} />
      )}
    </svg>
  );
}

function DayMarkers({
  entries,
  selected,
}: {
  entries: VisibleCalendarEntry[];
  selected: boolean;
}) {
  const { kinds, overflow } = monthCellMarkers(entries);
  return (
    <span
      className="month-day-markers"
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "center",
        gap: "0.25rem",
        width: "100%",
        minWidth: 0,
        maxWidth: "100%",
        overflow: "hidden",
        boxSizing: "border-box",
      }}
      aria-hidden
    >
      {kinds.map((k) => (
        <KindShape key={k} kind={k} size={9} />
      ))}
      {overflow > 0 && (
        <span
          className="num"
          style={{
            fontSize: "0.875rem",
            lineHeight: "0.625rem",
            color: selected ? "var(--marker-ink)" : "var(--muted)",
          }}
        >
          +{overflow}
        </span>
      )}
    </span>
  );
}

function calendarDayAriaLabel(
  day: string,
  entries: VisibleCalendarEntry[],
  today: string,
  selected: string,
): string {
  const head = `${longDate(day)}${day === today ? ", hoje" : ""}${selected === day ? ", selecionado" : ""}`;
  if (entries.length === 0) return `${head}, sem itens. Toque para abrir o dia.`;
  const shown = entries
    .slice(0, 3)
    .map((e) => `${e.title} (${KIND_LABEL[e.kind]})`)
    .join(", ");
  const rest = entries.length > 3 ? ` e mais ${entries.length - 3}` : "";
  return `${head}: ${entries.length} ${entries.length === 1 ? "item" : "itens"}: ${shown}${rest}. Toque para abrir o dia.`;
}

function entityId(entry: VisibleCalendarEntry): string {
  const rest = entry.id.slice(entry.kind.length + 1);
  // evento/conta têm sufixo de data/mês: <uuid>-YYYY-MM-DD | <uuid>-YYYY-MM
  return rest.replace(/-\d{4}-\d{2}(-\d{2})?$/, "");
}

function sortEntries(entries: VisibleCalendarEntry[]): VisibleCalendarEntry[] {
  return [...entries].sort((a, b) => {
    if (a.time && b.time) return a.time.localeCompare(b.time) || a.title.localeCompare(b.title);
    if (a.time) return -1;
    if (b.time) return 1;
    return a.title.localeCompare(b.title);
  });
}

function dayLabel(date: string, today: string): string {
  if (date === today) return "hoje";
  if (date === addDays(today, 1)) return "amanhã";
  return weekdayLong(date);
}

function validDate(s: string | null | undefined): s is string {
  return isDateStr(s);
}

function EntryRow({
  entry,
  onOpen,
}: {
  entry: VisibleCalendarEntry;
  onOpen: (e: VisibleCalendarEntry) => void;
}) {
  const detail = entry.kind === "conta" || entry.kind === "estudo" ? entry.detail : null;
  return (
    <li>
      <button
        onClick={() => onOpen(entry)}
        className="flex min-h-11 w-full items-center gap-2.5 [border-radius:225px_12px_255px_12px/12px_255px_12px_225px] px-2 py-1.5 text-left text-sm hover:bg-[var(--surface)]"
        aria-label={`Abrir ${entry.title} (${KIND_LABEL[entry.kind]})${entry.time ? ` às ${entry.time}` : ""}`}
      >
        <span
          className="w-14 shrink-0 text-center text-[13px] font-bold"
          style={{ color: entry.time ? "var(--ink)" : "var(--muted)" }}
          aria-hidden
        >
          {entry.time ?? "sem hora"}
        </span>
        <KindShape kind={entry.kind} size={9} />
        <span className="min-w-0 flex-1">
          <span className={`block break-words font-semibold ${entry.done ? "line-through text-[var(--muted)]" : ""}`}>
            {entry.title}
          </span>
          {detail && (
            <span className="block break-words text-[13px] font-semibold text-[var(--muted)]">
              {detail}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

function DaysList({
  days,
  byDate,
  today,
  omitEmpty = false,
  onOpenDay,
  onOpenEntry,
}: {
  days: string[];
  byDate: Map<string, VisibleCalendarEntry[]>;
  today: string;
  omitEmpty?: boolean;
  onOpenDay: (day: string) => void;
  onOpenEntry: (e: VisibleCalendarEntry) => void;
}) {
  const shown = omitEmpty
    ? agendaDaysToShow(days, new Set(byDate.keys()), today)
    : days;
  if (shown.length === 0) {
    return (
      <div className="py-2">
        <p className="text-sm font-semibold text-[var(--muted)]">
          Nada marcado neste período.
        </p>
        <button
          className="btn-ghost mt-2 min-h-11 px-3 text-sm"
          onClick={() => onOpenDay(days[0] ?? today)}
          aria-haspopup="dialog"
        >
          Adicionar em {days[0] === today || !days[0] ? "hoje" : shortDate(days[0])}
        </button>
      </div>
    );
  }
  return (
    <div>
      {shown.map((day) => {
        const dayEntries = sortEntries(byDate.get(day) ?? []);
        const isToday = day === today;
        if (dayEntries.length === 0) {
          const short = weekdayShort(day);
          return (
            <button
              key={day}
              onClick={() => onOpenDay(day)}
              aria-haspopup="dialog"
              aria-label={`Abrir ${longDate(day)}${isToday ? " (hoje)" : ""}, nada marcado, para adicionar`}
              className="flex min-h-11 w-full items-center gap-2 px-2 text-left text-sm font-semibold text-[var(--muted)]"
            >
              <span className={`font-bold text-[var(--ink)] ${isToday ? "marker" : ""}`}>
                {isToday ? "hoje" : short} {Number(day.slice(8))}
              </span>
              <span aria-hidden>·</span>
              <span className="flex-1">nada marcado</span>
              <Plus size={15} aria-hidden className="opacity-60" />
            </button>
          );
        }
        return (
          <section
            key={day}
            aria-label={`${longDate(day)}${isToday ? ", hoje" : ""}`}
            className="border-t border-dashed border-[var(--pencil)] py-1.5 first:border-t-0"
          >
            <button
              onClick={() => onOpenDay(day)}
              className="flex min-h-11 w-full items-center gap-2.5 px-2 text-left"
              aria-haspopup="dialog"
              aria-label={`Abrir ${longDate(day)}${isToday ? " (hoje)" : ""} para ver e adicionar`}
            >
              <span
                className={`num inline-flex h-7 min-w-7 items-center justify-center px-1 text-base text-[var(--ink)] ${isToday ? "marker" : ""}`}
                aria-hidden
              >
                {Number(day.slice(8))}
              </span>
              <span className="font-bold">{dayLabel(day, today)}</span>
              <span className="num text-[15px] text-[var(--muted)]">{shortDate(day)}</span>
            </button>
            <ul className="divide-y divide-dashed divide-[var(--line)]">
              {dayEntries.map((e) => (
                <EntryRow key={e.id} entry={e} onOpen={onOpenEntry} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

type CalendarView = "mes" | "semana" | "agenda";

function WeekGrid({
  days,
  byDate,
  today,
  selected,
  onOpenDay,
}: {
  days: string[];
  byDate: Map<string, VisibleCalendarEntry[]>;
  today: string;
  selected: string;
  onOpenDay: (day: string) => void;
}) {
  return (
    <div className="max-sm:[&_.month-day]:!min-h-11 max-sm:[&_.month-day]:!items-center max-sm:[&_.month-day]:!px-0.5 max-sm:[&_.month-day]:!py-1">
      <div
        className="month-weekdays text-[13px] font-bold text-[var(--muted)]"
        style={GRID_STYLE}
        aria-hidden
      >
        {days.map((day) => (
          <span key={day} className="min-w-0 py-1 text-center">
            <span className={weekdayShort(day) === "sáb" || weekdayShort(day) === "dom" ? "marker" : undefined}>
              {weekdayShort(day)}
            </span>
          </span>
        ))}
      </div>
      <div
        className="month-grid"
        style={{ ...GRID_STYLE, gap: "0.125rem" }}
        role="group"
        aria-label={`Semana de ${longDate(days[0])} a ${longDate(days[6])}`}
      >
        {days.map((day) => {
          const dayEntries = sortEntries(byDate.get(day) ?? []);
          const isToday = day === today;
          const isSelected = selected === day;
          return (
            <button
              key={day}
              type="button"
              data-date={day}
              aria-pressed={isSelected}
              aria-current={isToday ? "date" : undefined}
              aria-haspopup="dialog"
              aria-label={calendarDayAriaLabel(day, dayEntries, today, selected)}
              onClick={() => onOpenDay(day)}
              data-variant="month"
              data-selected={isSelected || undefined}
              data-today={isToday || undefined}
              className="month-day pressable"
              style={CELL_STYLE}
            >
              <span className={`month-day-number ${isToday && !isSelected ? "marker" : ""}`}>
                {Number(day.slice(8))}
              </span>
              <DayMarkers entries={dayEntries} selected={isSelected} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Calendario({
  onNavigate,
  openDate,
  onConsumeItem,
  vista,
  onVista,
}: {
  onNavigate?: (tab: AppTab, itemId?: string) => void;
  openDate?: string | null;
  onConsumeItem?: (id: string) => void;
  vista?: string | null;
  onVista?: (vista: string) => void;
}) {
  const { data } = useData();
  const today = todayStr();
  const weekDeep = openDate?.startsWith("semana-") ? openDate.slice(7) : null;
  const start = validDate(weekDeep) ? weekDeep : validDate(openDate) ? openDate : today;
  const vistaInicial = vista === "semana" || vista === "agenda" || vista === "mes" ? vista : null;
  const [view, setView] = useState<CalendarView>(validDate(weekDeep) ? "semana" : vistaInicial ?? "mes");
  const [month, setMonth] = useState(monthOf(start));
  const [selected, setSelected] = useState(start);
  const [weekAnchor, setWeekAnchor] = useState(start);
  const [agendaStart, setAgendaStart] = useState(today);
  const [daySheet, setDaySheet] = useState<string | null>(
    validDate(openDate) ? openDate : null,
  );
  const [detail, setDetail] = useState<VisibleCalendarEntry | null>(null);
  const [showLegend, setShowLegend] = useState(false);

  useEffect(() => {
    if (validDate(weekDeep)) {
      setView("semana");
      setSelected(weekDeep);
      setMonth(monthOf(weekDeep));
      setWeekAnchor(weekDeep);
      setDaySheet(null);
      if (openDate) onConsumeItem?.(openDate);
      return;
    }
    if (!validDate(openDate)) {
      // item que não é data não fica pendurado pra próxima visita
      if (openDate) onConsumeItem?.(openDate);
      return;
    }
    setSelected(openDate);
    setMonth(monthOf(openDate));
    setWeekAnchor(openDate);
    setAgendaStart(openDate);
    setDaySheet(openDate);
    onConsumeItem?.(openDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openDate]);

  const days = useMemo(() => {
    if (view === "semana") {
      const first = weekStart(weekAnchor);
      return Array.from({ length: 7 }, (_, i) => addDays(first, i));
    }
    return Array.from({ length: 30 }, (_, i) => addDays(agendaStart, i));
  }, [view, weekAnchor, agendaStart]);
  const rangeFrom = view === "mes" ? monthRange(month).from : days[0];
  const rangeTo = view === "mes" ? monthRange(month).to : days[days.length - 1];

  const entries = useMemo(() => {
    const billById = new Map(data.bills.map((b) => [b.id, b]));
    return visibleCalendarEntries(data, rangeFrom, rangeTo).map((e) => {
      if (e.kind !== "conta") return e;
      const bill = billById.get(entityId(e));
      if (!bill) return e;
      const base = bill.direction === "entrada" ? "entrada prevista" : "conta a pagar";
      const state = e.done ? (bill.direction === "entrada" ? " · recebida" : " · paga") : "";
      return { ...e, detail: `${base} · ${brl(bill.amountCents)}${state}` };
    });
  }, [data, rangeFrom, rangeTo]);
  const byDate = useMemo(() => {
    const map = new Map<string, VisibleCalendarEntry[]>();
    for (const e of entries) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return map;
  }, [entries]);

  function move(delta: number) {
    if (view === "mes") setMonth(addMonths(month, delta));
    else if (view === "semana") setWeekAnchor(addDays(weekAnchor, delta * 7));
    else setAgendaStart(addDays(agendaStart, delta * 30));
  }

  function changeView(next: CalendarView) {
    if (next === view) return;
    if (next === "semana" && view === "mes") {
      setWeekAnchor(
        monthOf(selected) === month
          ? selected
          : month === monthOf(today)
            ? today
            : `${month}-01`,
      );
    }
    if (next === "mes" && view === "semana") {
      setMonth(monthOf(weekAnchor));
    }
    setView(next);
  }

  useEffect(() => { onVista?.(view); }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (validDate(weekDeep)) return;
    if ((vista === "mes" || vista === "semana" || vista === "agenda") && vista !== view) changeView(vista);
  }, [vista]); // eslint-disable-line react-hooks/exhaustive-deps

  function openDay(day: string) {
    setSelected(day);
    setDaySheet(day);
  }

  function goToday() {
    setSelected(today);
    setMonth(monthOf(today));
    setWeekAnchor(today);
    setAgendaStart(today);
  }

  const viewEntries = entries.filter((e) =>
    view === "mes" ? monthOf(e.date) === month : days.includes(e.date),
  );
  const nextEntry = [...viewEntries]
    .filter((e) => !e.done && e.date >= today
      && !(e.kind === "evento" && e.date === today && e.time && e.time < hourMinuteNow()))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "99").localeCompare(b.time ?? "99"))[0];
  const viewPhrase =
    viewEntries.length === 0
      ? "nada marcado"
      : `${viewEntries.length} ${viewEntries.length === 1 ? "item" : "itens"} ${
          view === "mes" ? "neste mês" : view === "semana" ? "nesta semana" : "neste período"
        }`;

  const periodTitle =
    view === "mes"
      ? monthTitle(month, today)
      : view === "semana"
        ? weekTitle(days[0], days[6], today)
        : agendaStart === today
          ? "Próximos 30 dias"
          : `${shortDate(agendaStart)} a ${shortDate(addDays(agendaStart, 29))}`;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <PageHeader title="Calendário" subtitle={view === "mes" ? "Toque num dia pra ver ou adicionar." : view === "semana" ? "Toque num dia pra ver ou adicionar. Revisão da semana abaixo." : "Próximos dias em lista. Toque num dia pra ver ou adicionar."} />
      <section className="card">
        <div className="mb-3 flex items-center justify-start gap-2 sm:justify-end">
          <div
            className="flex flex-nowrap gap-1 overflow-x-auto px-0.5 py-0.5 sm:gap-1.5"
            role="tablist"
            aria-label="Visão do calendário"
            onKeyDown={(e) => {
              if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(e.key)) return;
              const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[role='tab']"));
              const current = tabs.indexOf(document.activeElement as HTMLElement);
              if (current < 0) return;
              e.preventDefault();
              const next = e.key === "Home" ? 0
                : e.key === "End" ? tabs.length - 1
                : e.key === "ArrowRight" || e.key === "ArrowDown" ? (current + 1) % tabs.length
                : (current - 1 + tabs.length) % tabs.length;
              tabs[next]?.click();
              requestAnimationFrame(() => tabs[next]?.focus());
            }}
          >
            {(
              [
                ["mes", "Mês"],
                ["semana", "Semana"],
                ["agenda", "Agenda"],
              ] as [CalendarView, string][]
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                role="tab"
                className="subtab inline-flex shrink-0 items-center gap-1 whitespace-nowrap max-sm:!px-2.5 max-sm:!text-[15px] sm:gap-1.5"
                aria-selected={view === v}
                tabIndex={view === v ? 0 : -1}
                onClick={() => changeView(v)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="mb-3 flex flex-nowrap items-center justify-between gap-1.5 sm:gap-2">
          <button
            className="btn-ghost !h-10 !w-10 !min-h-11 !min-w-11 shrink-0 !p-0 sm:!h-11 sm:!w-11 sm:!min-h-11 sm:!min-w-11"
            style={{ borderRadius: "12px 9px 13px 9px / 9px 13px 9px 12px" }}
            onClick={() => move(-1)}
            aria-label={view === "mes" ? "Mês anterior" : view === "semana" ? "Semana anterior" : "Período anterior"}
          >
            <CaretLeft size={18} aria-hidden />
          </button>
          <h2 className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-center"><span className="marker num text-[19px] max-sm:text-[17px]">{periodTitle}</span></h2>
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {(view === "mes" ? month !== monthOf(today) : view === "semana" ? !days.includes(today) : agendaStart !== today) && (
              <button
                className="btn-ghost !min-h-11 shrink-0 whitespace-nowrap !px-2.5 !text-[13px] sm:!min-h-11 sm:!px-3.5"
                style={{ borderRadius: "13px 10px 14px 10px / 10px 14px 10px 13px" }}
                onClick={goToday}
              >
                Ir para hoje
              </button>
            )}
            <button
              className="btn-ghost !h-10 !w-10 !min-h-11 !min-w-11 shrink-0 !p-0 sm:!h-11 sm:!w-11 sm:!min-h-11 sm:!min-w-11"
              style={{ borderRadius: "9px 12px 9px 13px / 12px 9px 13px 9px" }}
              onClick={() => move(1)}
              aria-label={view === "mes" ? "Próximo mês" : view === "semana" ? "Próxima semana" : "Próximo período"}
            >
              <CaretRight size={18} aria-hidden />
            </button>
          </div>
        </div>
        <p className="font-hand mb-2 px-1 text-[19px] leading-snug" aria-live="polite">
          <span className="marker">{viewEntries.length === 0 ? viewPhrase : <><span className="num">{viewEntries.length}</span>{viewPhrase.slice(String(viewEntries.length).length)}</>}</span>
          {nextEntry && (
            <span className="text-[var(--muted)]">
              {" "}· próximo: {nextEntry.title},{" "}
              {nextEntry.date === today ? "hoje" : <>{weekdayShort(nextEntry.date)}, <span className="num">{shortDate(nextEntry.date)}</span></>}
              {nextEntry.time ? <> às <span className="num">{nextEntry.time}</span></> : ""}
            </span>
          )}
        </p>
        {view === "agenda" ? (
          <DaysList
            days={days}
            byDate={byDate}
            today={today}
            omitEmpty
            onOpenDay={openDay}
            onOpenEntry={setDetail}
          />
        ) : view === "semana" ? (
          <WeekGrid
            days={days}
            byDate={byDate}
            today={today}
            selected={selected}
            onOpenDay={openDay}
          />
        ) : (
          <MonthCalendar
            variant="month"
            value={selected}
            today={today}
            onPick={openDay}
            month={month}
            onMonthChange={setMonth}
            showHeader={false}
            ariaLabel="Calendário do mês: use as setas para ver outro mês, toque num dia para abrir"
            dayAriaLabel={(day) =>
              calendarDayAriaLabel(day, sortEntries(byDate.get(day) ?? []), today, selected)
            }
            renderDayExtra={(day) => (
              <DayMarkers
                entries={sortEntries(byDate.get(day) ?? [])}
                selected={selected === day}
              />
            )}
          />
        )}
        <div className="mt-2">
          <button
            type="button"
            className="btn-ghost min-h-11 px-3 text-sm"
            aria-expanded={showLegend}
            onClick={() => setShowLegend((v) => !v)}
          >
            {showLegend ? "Fechar legenda" : "Legenda"}
            <CaretDown
              size={15}
              aria-hidden
              style={{ transform: showLegend ? "rotate(180deg)" : undefined }}
            />
          </button>
          {showLegend && (
            <ul
              className="animate-rise mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1.5 px-1 text-[13px] font-semibold text-[var(--muted)]"
              aria-label="Legenda do calendário: forma e cor por tipo"
            >
              {VISIBLE_KINDS.filter((k) =>
                k === "conta" ? data.settings.modules.financas
                : k === "estudo" ? data.settings.modules.estudos
                : k === "projeto" ? data.settings.modules.projetos
                : true,
              ).map((k) => (
                <li key={k} className="flex items-center gap-1.5">
                  <KindShape kind={k} size={11} />
                  {KIND_LABEL[k]} ({KIND_SHAPE_LABEL[k]})
                </li>
              ))}
              <li className="flex items-center gap-1.5">
                <span className="num text-[15px] leading-none text-[var(--ink)]">+N</span>
                mais itens no dia além das formas mostradas
              </li>
            </ul>
          )}
        </div>
      </section>

      {view === "semana" && (
        <RevisaoSemana key={days[0]} weekStartDate={days[0]} />
      )}
      {/* key por mês: wrapped aberto/passo não vazam pro mês vizinho */}
      {view === "mes" && <RevisaoMes key={month} month={month} />}

      {daySheet && (
        <DaySheet
          key={daySheet}
          date={daySheet}
          onClose={() => setDaySheet(null)}
          onNavigate={onNavigate}
        />
      )}
      {detail && (
        <EntryDetailSheet entry={detail} onClose={() => setDetail(null)} onNavigate={onNavigate} />
      )}
    </div>
  );
}

function MoodDiaryBlock({
  mood,
  diary,
  diaryDirty,
  future,
  onPickMood,
  onDiaryChange,
  onSaveDiary,
}: {
  mood: number | null;
  diary: string;
  diaryDirty: boolean;
  future: boolean;
  onPickMood: (m: number) => void;
  onDiaryChange: (v: string) => void;
  onSaveDiary: () => void;
}) {
  if (future) {
    return (
      <p className="flex items-start gap-2 text-sm font-semibold text-[var(--muted)]" role="note">
        <Warning size={18} aria-hidden className="mt-0.5 shrink-0" />
        Humor e diário só até hoje.
      </p>
    );
  }
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Como foi o humor neste dia?">
        {[1, 2, 3, 4, 5].map((m) => {
          const Face = MOOD_BY_VALUE[m] ?? Smiley;
          const selected = mood === m;
          return (
            <button
              key={m}
              type="button"
              aria-pressed={selected}
              aria-label={`Humor ${MOOD_LABELS[m]} (${m} de 5)${selected ? " (salvo; toque de novo para apagar)" : ""}`}
              onClick={() => onPickMood(m)}
              className="choice-chip inline-flex min-h-11 items-center gap-1.5"
            >
              <Face size={18} aria-hidden /> {MOOD_LABELS[m]}
            </button>
          );
        })}
      </div>
      <Field label="Diário do dia">
        <textarea
          className="input min-h-24"
          placeholder="Como foi o dia?"
          value={diary}
          onChange={(e) => onDiaryChange(e.target.value)}
          aria-label="Diário do dia"
        />
      </Field>
      {diaryDirty && (
        <button
          type="button"
          className="btn min-h-11 px-4 text-sm"
          onClick={onSaveDiary}
        >
          Salvar diário
        </button>
      )}
    </div>
  );
}

type AddKind = DayAddKind;

const ADD_OPTIONS: { id: AddKind; label: string; icon: AppIcon; accent: Accent }[] = [
  { id: "compromisso", label: "Compromisso", icon: CalendarDots, accent: "blue" },
  { id: "tarefa", label: "Tarefa", icon: CheckSquare, accent: "mint" },
  { id: "lancamento", label: "Gasto / entrada", icon: Coins, accent: "butter" },
  { id: "conta-fixa", label: "Conta fixa", icon: Receipt, accent: "butter" },
  { id: "estudo", label: "Estudo planejado", icon: GraduationCap, accent: "lavender" },
  { id: "nota", label: "Nota rápida", icon: Note, accent: "cream" },
  { id: "humor", label: "Humor", icon: Smiley, accent: "rose" },
];

function SummaryLine({
  icon: Icon,
  label,
  text,
  onClick,
  expanded,
}: {
  icon: AppIcon;
  label: string;
  text: string;
  onClick?: () => void;
  expanded?: boolean;
}) {
  const inner = (
    <>
      <span className="shrink-0 text-[var(--muted)]" aria-hidden>
        <Icon size={18} />
      </span>
      <span className="shrink-0 font-bold">{label}</span>
      <span className="min-w-0 flex-1 break-words font-semibold leading-snug text-[var(--muted)]">{text}</span>
      {onClick && expanded !== undefined ? (
        <CaretDown
          size={15}
          aria-hidden
          className="shrink-0 text-[var(--muted)]"
          style={{ transform: expanded ? "rotate(180deg)" : undefined }}
        />
      ) : onClick ? (
        <ArrowRight size={15} aria-hidden className="shrink-0 text-[var(--muted)]" />
      ) : null}
    </>
  );
  if (!onClick) {
    return <div className="flex min-h-11 items-center gap-2 px-2 text-sm">{inner}</div>;
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      aria-label={`${label}: ${text}. Toque para abrir.`}
      className="flex min-h-11 w-full items-center gap-2 [border-radius:225px_12px_255px_12px/12px_255px_12px_225px] px-2 text-left text-sm hover:bg-[var(--surface)]"
    >
      {inner}
    </button>
  );
}

export function DaySheet({
  date,
  onClose,
  onNavigate,
}: {
  date: string;
  onClose: () => void;
  onNavigate?: CalendarioNavigate;
}) {
  const { data, update } = useData();
  const today = todayStr();
  const future = date > today;
  const summary = useMemo(() => daySummary(data, date), [data, date]);
  const vis = daySheetVisibility(summary);
  const [detail, setDetail] = useState<VisibleCalendarEntry | null>(null);
  const [addKind, setAddKind] = useState<AddKind | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showMood, setShowMood] = useState(false);
  const [diary, setDiary] = useState(summary.checkin?.diary ?? "");
  const diaryDirty = diary.trim() !== (summary.checkin?.diary ?? "");
  // fechar a folha sem tocar em "Salvar diário" não perde o texto
  const pendingDiary = useRef<string | null>(null);
  pendingDiary.current = diaryDirty && !future ? diary.trim() : null;
  useEffect(
    () => () => {
      const pending = pendingDiary.current;
      if (pending != null) {
        update((d) => upsertCheckin(d, date, { diary: pending }));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const goTo = (tab: AppTab, itemId?: string) => {
    onClose();
    onNavigate?.(tab, itemId);
  };

  if (detail) {
    return (
      <EntryDetailSheet
        entry={detail}
        onClose={() => setDetail(null)}
        onBack={() => setDetail(null)}
        onNavigate={onNavigate ? goTo : undefined}
      />
    );
  }

  const agenda = [
    ...summary.events.map((e) => ({ key: e.id, time: e.time, title: e.title, event: e, task: null })),
    ...summary.tasks.map((t) => ({
      key: `tarefa-${t.id}`,
      time: t.dueTime,
      title: t.title,
      event: null,
      task: t,
    })),
  ].sort((a, b) => {
    if (a.time && b.time) return a.time.localeCompare(b.time) || a.title.localeCompare(b.title);
    if (a.time) return -1;
    if (b.time) return 1;
    return a.title.localeCompare(b.title);
  });

  const doneHabits = summary.habits.filter((h) => h.done);
  const txText =
    summary.transactions.length === 1
      ? `${summary.transactions[0].description} · ${summary.transactions[0].kind === "entrada" ? "+" : "−"} ${brl(summary.transactions[0].amountCents)}`
      : [
          summary.expenseCents > 0 ? `saídas ${brl(summary.expenseCents)}` : "",
          summary.incomeCents > 0 ? `entradas ${brl(summary.incomeCents)}` : "",
          `saldo ${brl(summary.balanceCents)}`,
        ]
          .filter(Boolean)
          .join(" · ");
  const moodText = summary.checkin?.mood
    ? `${MOOD_LABELS[summary.checkin.mood]} (${summary.checkin.mood}/5)${summary.checkin.diary ? ` · ${summary.checkin.diary}` : ""}`
    : (summary.checkin?.diary ?? "");
  const moodEditor = (
    <MoodDiaryBlock
      mood={summary.checkin?.mood ?? null}
      diary={diary}
      diaryDirty={diaryDirty}
      future={future}
      onPickMood={(m) =>
        summary.checkin?.mood === m
          ? update((d) => upsertCheckin(d, date, { mood: null }), "Humor apagado")
          : update((d) => upsertCheckin(d, date, { mood: m }), `Humor salvo: ${MOOD_LABELS[m]}`)
      }
      onDiaryChange={setDiary}
      onSaveDiary={() => {
        update((d) => upsertCheckin(d, date, { diary: diary.trim() }), "Diário salvo");
        setDiary(diary.trim());
      }}
    />
  );

  return (
    <Sheet title={`${longDate(date)}${date === today ? " (hoje)" : ""}`} onClose={onClose}>
      {vis.empty ? (
        <p className="py-1 text-sm font-semibold text-[var(--muted)]">Nada neste dia.</p>
      ) : (
        <div>
          {agenda.length > 0 && (
            <ul className="divide-y divide-dashed divide-[var(--line)]">
              {agenda.map(({ key, time, event: e, task: t }) =>
                e ? (
                  <li key={key}>
                    <button
                      type="button"
                      className="flex min-h-11 w-full items-center gap-2.5 [border-radius:225px_12px_255px_12px/12px_255px_12px_225px] px-2 py-1.5 text-left text-sm hover:bg-[var(--surface)]"
                      onClick={() => setDetail(e)}
                      aria-label={`Abrir compromisso ${e.title}${e.time ? ` às ${e.time}` : ""}`}
                    >
                      <span
                        className="w-14 shrink-0 text-center text-[13px] font-bold"
                        style={{ color: e.time ? "var(--ink)" : "var(--muted)" }}
                        aria-hidden
                      >
                        {e.time ?? "sem hora"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block break-words font-semibold">{e.title}</span>
                        {e.detail.includes("recorrente") && (
                          <span className="block text-[13px] font-semibold text-[var(--muted)]">
                            repete
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ) : t ? (
                  <li key={key} className="flex min-h-11 items-center gap-1 px-2 py-0.5 text-sm">
                    <label className="-ml-1 flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--mint-soft)]">
                      <input
                        type="checkbox"
                        className="check-note"
                        checked={t.done}
                        aria-label={`${t.done ? "Reabrir" : "Concluir"} tarefa ${t.title}`}
                        onChange={() =>
                          update(
                            (d) => toggleTask(d, t.id),
                            t.done ? "Tarefa reaberta" : "Tarefa concluída",
                          )
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 [border-radius:225px_12px_255px_12px/12px_255px_12px_225px] text-left hover:bg-[var(--surface)]"
                      onClick={() =>
                        setDetail({
                          id: `tarefa-${t.id}`,
                          date,
                          time: t.dueTime,
                          title: t.title,
                          kind: "tarefa",
                          detail: "tarefa",
                          done: t.done,
                        })
                      }
                      aria-label={`Abrir tarefa ${t.title}`}
                    >
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block break-words font-semibold ${t.done ? "line-through text-[var(--muted)]" : ""}`}
                        >
                          {t.title}
                        </span>
                        {(time || t.priority === "alta") && (
                          <span className="block text-[13px] font-semibold text-[var(--muted)]">
                            {[time, t.priority === "alta" ? "prioridade alta" : ""]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ) : null,
              )}
            </ul>
          )}

          {summary.bills.length > 0 && (
            <ul className="mt-1 divide-y divide-dashed divide-[var(--line)]">
              {summary.bills.map((b) => (
                <BillRow
                  key={b.billId}
                  bill={b}
                  date={date}
                  onNavigate={onNavigate ? () => goTo("financas", b.billId) : undefined}
                />
              ))}
            </ul>
          )}

          {vis.transactions && (
            <SummaryLine
              icon={Coins}
              label="Lançamentos"
              text={txText}
              onClick={onNavigate ? () => goTo("financas") : undefined}
            />
          )}

          {summary.studyItems.length > 0 && (
            <ul className="mt-1 divide-y divide-dashed divide-[var(--line)]">
              {summary.studyItems.map(({ item, subjectName }) => (
                <li key={item.id} className="flex min-h-11 items-center gap-1 px-2 py-0.5 text-sm">
                  <label className="-ml-1 flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--sky-soft)]">
                    <input
                      type="checkbox"
                      className="check-note"
                      checked={item.done}
                      aria-label={`${item.done ? "Reabrir" : "Concluir"} ${item.title}`}
                      onChange={() =>
                        update(
                          (d) => {
                            const x = d.studyItems.find((y) => y.id === item.id);
                            if (x) x.done = !x.done;
                          },
                          item.done ? "Atividade reaberta" : "Atividade concluída",
                        )
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="flex min-h-11 min-w-0 flex-1 basis-40 items-center gap-2 [border-radius:225px_12px_255px_12px/12px_255px_12px_225px] text-left hover:bg-[var(--surface)]"
                    onClick={() =>
                      setDetail({
                        id: `estudo-${item.id}`,
                        date,
                        time: item.time,
                        title: item.title,
                        kind: "estudo",
                        detail: `${STUDY_KIND_LABEL[item.kind]}${subjectName ? ` · ${subjectName}` : ""}`,
                        done: item.done,
                      })
                    }
                    aria-label={`Abrir ${item.title} (${STUDY_KIND_LABEL[item.kind]})`}
                  >
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block break-words font-semibold ${item.done ? "line-through text-[var(--muted)]" : ""}`}
                      >
                        {item.title}
                      </span>
                      <span className="block text-[13px] font-semibold text-[var(--muted)]">
                        {STUDY_KIND_LABEL[item.kind]}
                        {subjectName ? ` · ${subjectName}` : ""}
                        {item.time ? ` · ${item.time}` : ""} · {plannedMinutesOf(item)} min
                      </span>
                    </span>
                    <KindShape kind="estudo" size={9} />
                  </button>
                  {!item.done && onNavigate && (
                    <button type="button" className="btn-ghost min-h-11 shrink-0 px-3 text-sm"
                      aria-label={`Estudar agora no foco: ${item.title}`}
                      onClick={() => { onClose(); onNavigate("estudos", item.id); }}>
                      Estudar
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {(summary.goalDeadlines.length > 0 || summary.projectDeadlines.length > 0) && (
            <ul className="mt-1 divide-y divide-dashed divide-[var(--line)]">
              {summary.goalDeadlines.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    disabled={!onNavigate}
                    onClick={() => goTo("metas", g.id)}
                    aria-label={`Prazo da meta ${g.title}${onNavigate ? ". Toque para abrir em Metas." : ""}`}
                    className="flex min-h-11 w-full items-center gap-2.5 [border-radius:225px_12px_255px_12px/12px_255px_12px_225px] px-2 py-1.5 text-left text-sm enabled:hover:bg-[var(--surface)]"
                  >
                    <KindShape kind="meta" size={10} />
                    <span className="min-w-0 flex-1 break-words font-semibold">{g.title}</span>
                    <span className="shrink-0 text-[13px] font-semibold text-[var(--muted)]">
                      prazo da meta
                    </span>
                  </button>
                </li>
              ))}
              {summary.projectDeadlines.map((pr) => (
                <li key={pr.id}>
                  <button
                    type="button"
                    disabled={!onNavigate}
                    onClick={() => goTo("projetos", pr.id)}
                    aria-label={`Prazo do projeto ${pr.name}${onNavigate ? ". Toque para abrir em Projetos." : ""}`}
                    className="flex min-h-11 w-full items-center gap-2.5 [border-radius:225px_12px_255px_12px/12px_255px_12px_225px] px-2 py-1.5 text-left text-sm enabled:hover:bg-[var(--surface)]"
                  >
                    <KindShape kind="projeto" size={10} />
                    <span className="min-w-0 flex-1 break-words font-semibold">{pr.name}</span>
                    <span className="shrink-0 text-[13px] font-semibold text-[var(--muted)]">
                      prazo do projeto
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {vis.focus && (
            <SummaryLine
              icon={GraduationCap}
              label="Foco"
              text={`${summary.focusMinutes} min · ${summary.focusSessions.map((f) => `${f.goal} (${f.minutes} min)`).join(" · ")}`}
              onClick={onNavigate ? () => goTo("estudos") : undefined}
            />
          )}
          {vis.habits && (
            <SummaryLine
              icon={Leaf}
              label="Hábitos"
              text={doneHabits
                .map((h) => (h.habit.kind === "negativo" ? `${h.habit.name} (recaída)` : h.habit.name))
                .join(" · ")}
              onClick={onNavigate ? () => goTo("habitos") : undefined}
            />
          )}
          {vis.water && (
            <SummaryLine
              icon={Drop}
              label="Água"
              text={`${summary.water.cups} de ${summary.water.goal} copos`}
              onClick={onNavigate ? () => goTo("habitos") : undefined}
            />
          )}
          {vis.mood && (
            <>
              <SummaryLine
                icon={Smiley}
                label="Humor"
                text={moodText}
                expanded={showMood}
                onClick={() => setShowMood((v) => !v)}
              />
              {showMood && <div className="animate-rise px-2 pb-2">{moodEditor}</div>}
            </>
          )}
        </div>
      )}

      <div className="mt-3">
        <button
          type="button"
          className="btn-ghost min-h-11 px-3 text-sm"
          aria-expanded={showAdd}
          aria-label="Adicionar neste dia"
          onClick={() => {
            setShowAdd((v) => !v);
            if (showAdd) setAddKind(null);
          }}
        >
           Adicionar neste dia
        </button>
        {showAdd && (
          <div className="animate-rise mt-2 space-y-3">
            {future && (
              <p className="text-[13px] font-semibold text-[var(--muted)]">
                Em dia futuro dá pra planejar. Humor e lançamento só quando o dia chegar.
              </p>
            )}
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="O que adicionar neste dia">
              {ADD_OPTIONS.filter((opt) => {
                if (!dayAddKinds(date, today).includes(opt.id)) return false;
                const m = data.settings.modules;
                if (opt.id === "humor") return m.humor && !vis.mood;
                if (opt.id === "lancamento" || opt.id === "conta-fixa") return m.financas;
                if (opt.id === "estudo") return m.estudos;
                if (opt.id === "nota") return m.notas;
                return true;
              }).map((opt) => {
                const OptIcon = opt.icon;
                const active = addKind === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setAddKind(active ? null : opt.id)}
                    className="choice-chip inline-flex items-center gap-1.5"
                  >
                    <OptIcon size={16} aria-hidden />
                    {future && opt.id === "conta-fixa" ? "Conta a vencer" : opt.label}
                  </button>
                );
              })}
            </div>
            {addKind === "compromisso" && (
              <AddEventoForm date={date} onDone={() => setAddKind(null)} />
            )}
            {addKind === "tarefa" && (
              <AddTarefaForm date={date} onDone={() => setAddKind(null)} />
            )}
            {addKind === "lancamento" && !future && (
              <AddLancamentoForm date={date} onDone={() => setAddKind(null)} />
            )}
            {addKind === "conta-fixa" && (
              <AddContaFixaForm date={date} onDone={() => setAddKind(null)} />
            )}
            {addKind === "estudo" && (
              <AddEstudoForm date={date} onDone={() => setAddKind(null)} />
            )}
            {addKind === "nota" && <AddNotaForm date={date} onDone={() => setAddKind(null)} />}
            {addKind === "humor" && !future && moodEditor}
          </div>
        )}
      </div>
    </Sheet>
  );
}

function BillRow({
  bill,
  date,
  onNavigate,
}: {
  bill: DayBill;
  date: string;
  onNavigate?: () => void;
}) {
  const { update } = useData();
  const month = monthOf(date);
  const entrada = bill.direction === "entrada";
  const nameBlock = (
    <>
      <span className={`block break-words font-semibold ${bill.paid ? "line-through text-[var(--muted)]" : ""}`}>
        {bill.name}
      </span>
      <span className="block text-[13px] font-semibold text-[var(--muted)]">
        {entrada ? "entrada prevista" : "conta a pagar"}
        {bill.kind === "parcela" && bill.installment && bill.installmentsTotal
          ? ` · parcela ${bill.installment}/${bill.installmentsTotal}`
          : bill.kind === "assinatura"
            ? " · assinatura"
            : ""}
        {bill.paid ? (entrada ? " · recebida" : " · paga") : ""}
      </span>
    </>
  );
  return (
    <li className="flex min-h-11 flex-wrap items-center gap-2 px-2 py-1 text-sm">
      <KindShape kind="conta" size={9} />
      {onNavigate ? (
        <button
          type="button"
          className="min-h-11 min-w-0 flex-1 basis-40 [border-radius:225px_12px_255px_12px/12px_255px_12px_225px] text-left hover:bg-[var(--surface)]"
          onClick={onNavigate}
          aria-label={`Abrir a conta ${bill.name} em Finanças`}
        >
          {nameBlock}
        </button>
      ) : (
        <span className="min-w-0 flex-1">{nameBlock}</span>
      )}
      <span className="shrink-0">{brl(bill.amountCents)}</span>
      <button
        type="button"
        className="btn-ghost min-h-11 px-3 text-sm"
        aria-label={
          bill.paid
            ? `Desfazer ${entrada ? "recebimento" : "pagamento"} de ${bill.name}`
            : `Marcar ${bill.name} como ${entrada ? "recebida" : "paga"}`
        }
        onClick={() =>
          update(
            (d) => toggleBillPayment(d, bill.billId, month, todayStr(), new Date().toISOString()),
            bill.paid
              ? entrada
                ? "Recebimento desfeito"
                : "Pagamento desfeito"
              : entrada
                ? "Entrada recebida"
                : "Conta paga",
          )
        }
      >
        {bill.paid ? "Desfazer" : entrada ? "Receber" : "Pagar"}
      </button>
    </li>
  );
}

function MoneyField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Field label={label}>
      <span className="relative block">
        <span
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-[var(--muted)]"
          aria-hidden
        >
          R$
        </span>
        <input
          className="input"
          style={{ paddingLeft: "2.7rem" }}
          inputMode="decimal"
          autoComplete="off"
          placeholder="Ex.: 45,90"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
        />
      </span>
    </Field>
  );
}

function AddEventoForm({ date, onDone }: { date: string; onDone: () => void }) {
  const { update } = useData();
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [recurrence, setRecurrence] = useState<EventRecurrence>("nenhuma");
  return (
    <form
      className="space-y-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        update(
          (d) =>
            d.events.push({
              id: uid(),
              title: title.trim(),
              date,
              time: time || null,
              createdAt: new Date().toISOString(),
              recurrence,
            }),
          "Compromisso criado",
        );
        onDone();
      }}
    >
      <Field label="Novo compromisso">
        <input
          className="input"
          placeholder="Ex.: dentista"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Título do compromisso"
        />
      </Field>
      <div className="grid gap-2 sm:grid-cols-2">
        <TimeField label="Hora (opcional, 24h)" value={time} onChange={setTime} />
        <Field label="Repetição">
          <NotebookSelect
            value={recurrence}
            label="Repetição"
            onChange={(v) => setRecurrence(v as EventRecurrence)}
            options={[
              { value: "nenhuma", label: "Não repete" },
              { value: "semanal", label: "Toda semana" },
              { value: "mensal", label: "Todo mês" },
            ]}
          />
        </Field>
      </div>
      <button className="btn w-full justify-center" type="submit" disabled={!title.trim()}>
         Adicionar compromisso em {shortDate(date)}
      </button>
    </form>
  );
}

function AddTarefaForm({ date, onDone }: { date: string; onDone: () => void }) {
  const { update } = useData();
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [priority, setPriority] = useState<Priority>("media");
  return (
    <form
      className="space-y-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        update(
          (d) =>
            d.tasks.push({
              id: uid(),
              title: title.trim(),
              done: false,
              priority,
              dueDate: date,
              dueTime: time || null,
              pinned: false,
              list: "geral",
              recurrence: "nenhuma",
              completedAt: null,
              createdAt: new Date().toISOString(),
              subtasks: [],
              notes: "",
              sortOrder: 0,
              snoozed: false,
              projectId: null,
              tags: [],
            }),
          "Tarefa criada",
        );
        onDone();
      }}
    >
      <Field label="Nova tarefa">
        <input
          className="input"
          placeholder="Ex.: relatório"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Título da tarefa"
        />
      </Field>
      <div className="grid gap-2 sm:grid-cols-2">
        <TimeField label="Hora (opcional, 24h)" value={time} onChange={setTime} />
        <div>
          <span className="field-label">Prioridade</span>
          <ChoiceChips
            label="Prioridade da tarefa"
            options={[
              { id: "baixa", label: "Baixa" },
              { id: "media", label: "Média" },
              { id: "alta", label: "Alta" },
            ]}
            value={priority}
            onChange={setPriority}
          />
        </div>
      </div>
      <button className="btn w-full justify-center" type="submit" disabled={!title.trim()}>
         Adicionar tarefa em {shortDate(date)}
      </button>
    </form>
  );
}

function AddLancamentoForm({ date, onDone }: { date: string; onDone: () => void }) {
  const { update } = useData();
  const [kind, setKind] = useState<TxKind>("gasto");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>("Mercado");
  const [txDate, setTxDate] = useState(date);
  const cents = parseMoneyToCents(amount);
  const valid = cents != null && cents > 0 && description.trim().length > 0 && !!txDate && txDate <= todayStr();
  return (
    <form
      className="space-y-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid || cents == null) return;
        update(
          (d) =>
            d.transactions.push({
              id: uid(),
              kind,
              description: description.trim(),
              category,
              amountCents: cents,
              date: txDate,
              createdAt: new Date().toISOString(),
            }),
          kind === "entrada" ? "Entrada lançada" : "Gasto lançado",
        );
        onDone();
      }}
    >
      <ChoiceChips
        label="Tipo do lançamento"
        options={[
          { id: "gasto", label: "Saída (gasto)" },
          { id: "entrada", label: "Entrada" },
        ]}
        value={kind}
        onChange={(k) => {
          setKind(k);
          if (!(categoriesForKind(k) as readonly string[]).includes(category)) {
            setCategory(defaultCategoryForKind(k));
          }
        }}
      />
      <div className="grid gap-2 sm:grid-cols-2">
        <MoneyField label="Valor" value={amount} onChange={setAmount} />
        <DateField label="Data" value={txDate} onChange={setTxDate} required max={todayStr()} />
      </div>
      <Field label="Descrição">
        <input
          className="input"
          placeholder={kind === "entrada" ? "Ex.: freela, salário" : "Ex.: mercado, farmácia"}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          aria-label="Descrição do lançamento"
        />
      </Field>
      <Field label="Categoria">
        <NotebookSelect
          value={category}
          label="Categoria do lançamento"
          onChange={setCategory}
          options={categoriesForKind(kind).map((c) => ({ value: c, label: c }))}
        />
      </Field>
      <button className="btn w-full justify-center" type="submit" disabled={!valid}>
         Lançar {kind === "entrada" ? "entrada" : "gasto"}
      </button>
    </form>
  );
}

function AddContaFixaForm({ date, onDone }: { date: string; onDone: () => void }) {
  const { update } = useData();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState<TxKind>("gasto");
  const [kind, setKind] = useState<BillKind>("fixa");
  const [installments, setInstallments] = useState("12");
  const dueDay = Number(date.slice(8));
  const cents = parseMoneyToCents(amount);
  const valid = cents != null && cents > 0 && name.trim().length > 0;
  return (
    <form
      className="space-y-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid || cents == null) return;
        update(
          (d) =>
            d.bills.push({
              id: uid(),
              name: name.trim(),
              category: inferCategoryFromDescription(name, direction)?.category ?? defaultCategoryForKind(direction),
              amountCents: cents,
              dueDay,
              active: true,
              createdAt: new Date().toISOString(),
              kind,
              direction,
              startMonth: monthOf(date),
              installmentsTotal:
                kind === "parcela"
                  ? Math.min(120, Math.max(1, Math.round(Number(installments)) || 1))
                  : null,
              cardId: null,
            }),
          kind === "parcela" ? "Parcela adicionada" : "Conta fixa adicionada",
        );
        onDone();
      }}
    >
      <ChoiceChips
        label="Tipo da conta fixa"
        options={[
          { id: "gasto", label: "A pagar" },
          { id: "entrada", label: "A receber" },
        ]}
        value={direction}
        onChange={setDirection}
      />
      <Field label="Nome da conta">
        <input
          className="input"
          placeholder="Ex.: Aluguel, Netflix"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Nome da conta fixa"
        />
      </Field>
      <div className="grid gap-2 sm:grid-cols-2">
        <MoneyField label="Valor mensal" value={amount} onChange={setAmount} />
        <Field label="Tipo">
          <NotebookSelect
            value={kind}
            label="Tipo de conta"
            onChange={(v) => setKind(v as BillKind)}
            options={[
              { value: "fixa", label: "Conta fixa (todo mês)" },
              { value: "assinatura", label: "Assinatura" },
              { value: "parcela", label: "Parcela (meses contados)" },
            ]}
          />
        </Field>
      </div>
      {kind === "parcela" && (
        <Field label="Número de parcelas">
          <input
            className="input"
            type="number"
            min={1}
            max={120}
            value={installments}
            onChange={(e) => setInstallments(e.target.value)}
            aria-label="Número de parcelas"
          />
        </Field>
      )}
      <p className="text-[13px] font-semibold text-[var(--muted)]">
        Vence todo dia {dueDay}
        {dueDay > 28 ? " (no último dia nos meses mais curtos)" : ""}, a partir de{" "}
        {monthName(monthOf(date))}.
      </p>
      <button className="btn w-full justify-center" type="submit" disabled={!valid}>
         Adicionar conta fixa
      </button>
    </form>
  );
}

function AddEstudoForm({ date, onDone }: { date: string; onDone: () => void }) {
  const { update } = useData();
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [minutes, setMinutes] = useState(25);
  const valid = title.trim().length > 0;
  return (
    <form
      className="space-y-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        update(
          (d) => {
            /* subjectId é legado; item guarda só o que estudar */
            let sid = d.subjects[0]?.id;
            if (!sid) {
              sid = uid();
              d.subjects.push({
                id: sid, name: "Estudo", color: "#a78bfa",
                status: "em-andamento", description: "",
                createdAt: new Date().toISOString(),
              });
            }
            d.studyItems.push({
              id: uid(), subjectId: sid, title: title.trim(),
              kind: "atividade", date, time: time || null,
              done: false, notes: "", plannedMinutes: minutes, createdAt: new Date().toISOString(),
            });
          },
          "Estudo planejado",
        );
        onDone();
      }}
    >
      <Field label="O que você vai estudar?">
        <input
          className="input"
          placeholder="Ex.: revisar frações"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="O que você vai estudar"
        />
      </Field>
      <TimeField label="Hora (opcional, 24h)" value={time} onChange={setTime} />
      <div>
        <span className="field-label">Duração do foco</span>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Duração planejada">
          {PLANNED_DURATIONS.map((m) => (
            <button key={m} type="button" className="choice-chip min-h-11 px-3.5"
              aria-pressed={minutes === m} onClick={() => setMinutes(m)}>
              {m} min
            </button>
          ))}
        </div>
        <p className="mt-1 text-[13px] font-semibold text-[var(--muted)]">
          Aparece no Foco e na Hoje.
        </p>
      </div>
      <button className="btn w-full justify-center" type="submit" disabled={!valid}>
         Planejar estudo em {shortDate(date)}
      </button>
    </form>
  );
}

function AddNotaForm({ date, onDone }: { date: string; onDone: () => void }) {
  const { update } = useData();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const valid = title.trim().length > 0 || body.trim().length > 0;
  return (
    <form
      className="space-y-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        const now = new Date().toISOString();
        update(
          (d) =>
            d.notes.push({
              id: uid(),
              title:
                title.trim() ||
                body.trim().split("\n")[0].slice(0, 80) ||
                `Nota de ${shortDate(date)}`,
              body: body.trim(),
              pinned: false,
              tags: [],
              createdAt: now,
              updatedAt: now,
            }),
          "Nota criada",
        );
        onDone();
      }}
    >
      <Field label="Título (opcional)">
        <input
          className="input"
          placeholder={`Ex.: ideias de ${shortDate(date)}`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Título da nota"
        />
      </Field>
      <Field label="Texto da nota">
        <textarea
          className="input min-h-24"
          placeholder="Escreva aqui"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          aria-label="Texto da nota"
        />
      </Field>
      <button className="btn w-full justify-center" type="submit" disabled={!valid}>
         Salvar nota rápida
      </button>
    </form>
  );
}

function EntryDetailSheet({
  entry,
  onClose,
  onBack,
  onNavigate,
}: {
  entry: VisibleCalendarEntry;
  onClose: () => void;
  onBack?: () => void;
  onNavigate?: CalendarioNavigate;
}) {
  const { data, update } = useData();
  const id = entityId(entry);
  const event = entry.kind === "evento" ? data.events.find((x) => x.id === id) : null;
  const task = entry.kind === "tarefa" ? data.tasks.find((x) => x.id === id) : null;
  const bill = entry.kind === "conta" ? data.bills.find((x) => x.id === id) : null;
  const [title, setTitle] = useState(event?.title ?? task?.title ?? entry.title);
  const [date, setDate] = useState(event?.date ?? task?.dueDate ?? entry.date);
  const [time, setTime] = useState(event?.time ?? task?.dueTime ?? "");
  const month = monthOf(entry.date);

  const { strong, soft } = accentVars(KIND_ACCENT[entry.kind]);
  const KindIcon = KIND_ICON[entry.kind];
  const detail = bill
    ? `${bill.direction === "entrada" ? "entrada prevista" : "conta a pagar"} · ${brl(bill.amountCents)}${entry.done ? (bill.direction === "entrada" ? " · recebida" : " · paga") : ""}`
    : entry.detail;

  return (
    <Sheet
      title={KIND_LABEL[entry.kind]}
      subtitle={`${longDate(entry.date)}${entry.time ? ` · ${entry.time}` : ""}`}
      onClose={onClose}
    >
      {onBack && (
        <button className="btn-ghost mb-3 min-h-11 px-3.5 text-sm" onClick={onBack}>
           Voltar ao dia
        </button>
      )}
      <div className="mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <span className="icon-chip text-[var(--ink)] opacity-75" aria-hidden>
          <KindIcon size={24} />
        </span>
        <p className={`min-w-0 flex-1 basis-40 break-words font-bold ${entry.done ? "line-through text-[var(--muted)]" : ""}`}>
          {entry.title}
        </p>
        {detail && detail.toLowerCase() !== KIND_LABEL[entry.kind].toLowerCase() && (
          <span className="marker min-w-0 break-words text-sm font-semibold" style={{ background: `linear-gradient(100deg, transparent 1%, ${soft} 6%, ${soft} 94%, transparent 99%)`, color: strong }}>
            {detail}
          </span>
        )}
      </div>

      {(event || task) && (
        <form
          className="space-y-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim() || !date) return;
            update((d) => {
              if (event) {
                const x = d.events.find((y) => y.id === id);
                if (x) Object.assign(x, { title: title.trim(), date, time: time || null });
              } else if (task) {
                const x = d.tasks.find((y) => y.id === id);
                if (x) Object.assign(x, { title: title.trim(), dueDate: date, dueTime: time || null });
              }
            }, "Alterações salvas");
            onClose();
          }}
        >
          <Field label="Título">
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-label="Título"
              required
            />
          </Field>
          <div className="grid gap-2 sm:grid-cols-2">
            <DateField label="Data" value={date} onChange={setDate} required />
            <TimeField label="Hora (opcional, 24h)" value={time} onChange={setTime} />
          </div>
          {event && event.recurrence !== "nenhuma" && (
            <p className="text-[13px] font-semibold text-[var(--muted)]">
              Editar muda todos os compromissos da série.
            </p>
          )}
          <button className="btn w-full justify-center" type="submit" disabled={!title.trim() || !date}>
             Salvar alterações
          </button>
        </form>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn min-h-11 px-5 text-sm" onClick={onClose}>
          Fechar
        </button>
        {task && (
          <button
            className="btn-ghost min-h-11 px-4 text-sm"
            onClick={() => {
              update((d) => toggleTask(d, id), task.done ? "Tarefa reaberta" : "Tarefa concluída");
              onClose();
            }}
          >
            
            {task.done ? "Reabrir tarefa" : "Concluir tarefa"}
          </button>
        )}
        {entry.kind === "conta" && (
          <button
            className="btn-ghost min-h-11 px-4 text-sm"
            onClick={() => {
              update(
                (d) => toggleBillPayment(d, id, month, todayStr(), new Date().toISOString()),
                entry.done
                  ? "Pagamento desfeito"
                  : bill?.direction === "entrada"
                    ? "Entrada recebida"
                    : "Conta paga",
              );
              onClose();
            }}
          >
            
            {entry.done
              ? "Desfazer"
              : bill?.direction === "entrada"
                ? "Marcar como recebida"
                : "Marcar como paga"}
          </button>
        )}
        {entry.kind === "estudo" && (
          <button
            className="btn-ghost min-h-11 px-4 text-sm"
            onClick={() => {
              update(
                (d) => {
                  const x = d.studyItems.find((y) => y.id === id);
                  if (x) x.done = !x.done;
                },
                entry.done ? "Atividade reaberta" : "Atividade concluída",
              );
              onClose();
            }}
          >
            
            {entry.done ? "Reabrir" : "Concluir"}
          </button>
        )}
        {entry.kind === "estudo" && !entry.done && onNavigate && (
          <button
            className="btn min-h-11 px-4 text-sm"
            onClick={() => { onClose(); onNavigate("estudos", id); }}
          >
            Estudar no Foco
          </button>
        )}
        {(event || task) && (
          <button
            className="btn-danger min-h-11 px-4 text-sm"
            onClick={() => {
              update(
                (d) => {
                  if (event) d.events = d.events.filter((x) => x.id !== id);
                  else d.tasks = d.tasks.filter((x) => x.id !== id);
                },
                event ? "Compromisso excluído" : "Tarefa excluída",
              );
              onClose();
            }}
          >
            {event ? "Excluir compromisso" : "Excluir tarefa"}
          </button>
        )}
        {onNavigate && entry.kind !== "evento" && (
          <button
            className="btn-ghost min-h-11 px-4 text-sm"
            onClick={() => onNavigate(KIND_TAB[entry.kind], id)}
          >
            Abrir em {KIND_TAB_LABEL[entry.kind]}
          </button>
        )}
        {!event && !task && entry.kind !== "conta" && entry.kind !== "estudo" && !onNavigate && (
          <p className="flex items-center gap-2 text-sm font-semibold text-[var(--muted)]">
            <CalendarCheck size={18} aria-hidden className="shrink-0" />
            Esse prazo é de {KIND_LABEL[entry.kind].toLowerCase()}. Edite na seção dele.
          </p>
        )}
      </div>
    </Sheet>
  );
}
