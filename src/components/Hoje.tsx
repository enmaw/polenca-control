"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { setWater, toggleHabit, toggleTask, upsertCheckin } from "@/lib/actions";
import {
  addDays, brl, dayMonthYear, daysInMonth, greeting, hourNow, lastNDays, longDate,
  monthName, monthTitle, monthOf, shortDate, todayStr, weekday, weekdayShort, weekStart, WEEKDAY_SHORT,
} from "@/lib/dates";
import { MOOD_BG, MOOD_NAMES } from "@/lib/humor";
import { homeSummary } from "@/lib/home-resumo";
import {
  agendaStripEvents, shouldShowAgendaStrip, upcomingAgendaEvents,
} from "@/lib/home-agenda";
import { computeReminders } from "@/lib/reminders";
import { pendingRecurring } from "@/lib/v30";
import {
  billsForMonth, dailySpendAllowance, dataLocal, dayScore, daysClean, focusMinutesOn, goalPace,
  goalProgress, groupSpendingByCategory, habitDoneOn, habitMustDoToday,
  habitStreak, monthIncomeCents, monthSpentCents, spendingByCategory, waterOn,
} from "@/lib/stats";
import {
  WIDGET_CATALOG, applyVisibleOrder, calendarEntries, normalizeWidgets,
  projectEffectiveProgress, projectTaskProgress, setWidgetSpan, snapSpan,
  toggleWidget, widgetKeyboardAction, widgetSpanLabel,
} from "@/lib/v4";
import type { AppTab, Navigate } from "./ui";
import {
  uid, type AppData, type WidgetId, type WidgetLayoutItem, type WidgetSpan,
} from "@/lib/types";
import { useData } from "./DataContext";
import { Onboarding } from "./Onboarding";
import { waterCounterEnabled } from "@/lib/v20";
import {
  habitSatisfiedToday,
  visibleHabits as visibleHabitsOf,
  waterProgress,
} from "@/lib/habits-v20";
import { noteTitle } from "@/lib/notes-v20";
import { focusStats } from "@/lib/v22";
import { completePlannedStudy, plannedMinutesOf, plannedStudyItems } from "@/lib/foco-planejado";
import { DaySheet } from "./Calendario";
import { OntemResumo, RecorrentesPendentes, RevisaoSemanaFaixa } from "./V30Hoje";

const Foco = dynamic(() => import("./Foco").then((m) => m.Foco), { ssr: false });
const HumorDaySheet = dynamic(
  () => import("./Humor").then((m) => m.HumorDaySheet), { ssr: false },
);
const Lembretes = dynamic(() => import("./Lembretes").then((m) => m.Lembretes), { ssr: false });

import {
  ArrowDownRight,
  ArrowRight,
  CalendarDots,
  Check,
  CheckSquare,
  Drop,
  Folder,
  Gauge,
  MOOD_FACES,
  Minus,
  Moon,
  Note,
  Pause,
  PencilSimple,
  Play,
  Plus,
  Sparkle,
  Star,
  Target,
  Timer,
  Wallet,
  Warning,
  X,
} from "./icons";
import { HabitIcon, type AppIcon } from "./icons";
import { Empty, NumeroGirando, ProgressBar } from "./ui";

const inkIcon = "shrink-0 text-[var(--ink)] opacity-75";

interface Span { w: WidgetSpan; h: WidgetSpan }
const isGrande = (s: Span) => s.w === 2 && s.h === 2;

function MiniDonut({ data, month }: { data: AppData; month: string }) {
  const parts = groupSpendingByCategory(spendingByCategory(data, month), 5);
  const total = parts.reduce((a, p) => a + p.cents, 0);
  if (total <= 0) {
    return (
      <p className="text-sm font-semibold text-[var(--muted)]">
        Sem gastos neste mês.
      </p>
    );
  }
  const r = 42;
  const circumference = 2 * Math.PI * r;
  let offset = 0;
  const label = parts
    .map((p) => `${p.category}: ${brl(p.cents)} (${Math.round((p.cents / total) * 100)}%)`)
    .join("; ");
  return (
    <div className="flex flex-wrap items-center gap-4">
      <svg viewBox="0 0 110 110" className="h-28 w-28 shrink-0 -rotate-90" role="img"
        aria-label={`Gastos por categoria: ${label}`}>
        <circle cx="55" cy="55" r={r} fill="none" stroke="var(--surface)" strokeWidth="16" />
        {parts.map((p, i) => {
          const frac = p.cents / total;
          const dash = `${frac * circumference} ${circumference}`;
          const el = (
            <circle key={p.category} cx="55" cy="55" r={r} fill="none"
              stroke={`var(--viz-${(i % 8) + 1})`} strokeWidth="16"
              strokeDasharray={dash} strokeDashoffset={-offset} />
          );
          offset += frac * circumference;
          return el;
        })}
      </svg>
      <ul className="min-w-0 flex-1 basis-40 space-y-1 text-sm">
        {parts.map((p, i) => (
          <li key={p.category} className="flex items-baseline gap-2">
            <span className="h-3 w-3 shrink-0 translate-y-0.5 rounded-full border border-[var(--pencil)]"
              style={{ background: `var(--viz-${(i % 8) + 1})` }} aria-hidden />
            <span className="min-w-0 flex-1 truncate font-semibold">{p.category}</span>
            <span className="shrink-0">{brl(p.cents)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CardShell({ title, icon: Icon, onTitle, sticker, className, children }: {
  title: string;
  icon?: AppIcon;
  onTitle?: () => void;
  sticker?: string;
  className?: string;
  children: ReactNode;
}) {
  const heading = (
    <>
      {Icon && <Icon size={19} className={inkIcon} aria-hidden />}
      <span className="marker min-w-0 truncate">{title}</span>
    </>
  );
  return (
    <section
      className={`${sticker ? "sticky-note -rotate-[0.3deg]" : "card widget-card"}${className ? ` ${className}` : ""}`}
      style={sticker ? { background: sticker } : undefined}
      aria-label={title}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="section-hand min-w-0">
          {onTitle ? (
            <button type="button" onClick={onTitle} aria-label={`Abrir ${title}`}
              title={`Abrir ${title}`}
              className="pressable flex min-h-11 max-w-full items-center gap-1.5 text-left underline-offset-4 decoration-[var(--pencil)] hover:underline">
              {heading}
            </button>
          ) : (
            <span className="flex min-h-11 items-center gap-1.5">{heading}</span>
          )}
        </h2>
      </div>
      {children}
    </section>
  );
}

function WaterStepper({ water, goal: goalSalva, onSet }: {
  water: number; goal: number; onSet: (n: number) => void;
}) {
  // meta zerada/quebrada vinda do sync não vira "0 de 0, meta batida"
  const goal = goalSalva > 0 ? goalSalva : 8;
  const done = water >= goal;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2">
      <span className="flex min-w-0 flex-wrap items-center justify-center gap-0.5" role="group" aria-label="Copos de água de hoje">
        <button type="button" disabled={water === 0}
          aria-label={`Tirar um copo de água (volta para ${Math.max(0, water - 1)} de ${goal})`}
          onClick={() => onSet(water - 1)}
          className="btn-ghost pressable flex min-h-11 min-w-11 items-center justify-center px-1">
          <Minus size={16} aria-hidden />
        </button>
        <span className="font-hand min-w-10 text-center text-lg leading-none num tabular-nums"
          role="status"
          aria-label={`${water} de ${goal} copos${done ? ", meta batida" : `, faltam ${goal - water}`}`}>
          <NumeroGirando valor={water} /> de {goal}
        </span>
        <button type="button" disabled={water >= 30}
          aria-label={water >= 30
            ? `Água de hoje no limite de 30 copos`
            : `Beber um copo de água (vai para ${water + 1} de ${goal})`}
          onClick={() => onSet(water + 1)}
          className="btn pressable flex min-h-11 min-w-11 items-center justify-center px-1">
          <Plus size={17} aria-hidden />
        </button>
      </span>
      <span className="order-3 min-w-0 basis-full" aria-hidden>
        <ProgressBar label="Progresso da água de hoje" ratio={goal > 0 ? water / goal : 0} color="var(--sky)" />
      </span>
      <span className="shrink-0 font-hand text-base text-[var(--muted)]" aria-hidden>
        {done ? "meta batida" : `faltam ${goal - water} ${goal - water === 1 ? "copo" : "copos"}`}
      </span>
    </div>
  );
}

function StudyPomodoro({ goal, studyItemId, plannedMinutes, onDone }: { goal: string; studyItemId: string; plannedMinutes: number; onDone: () => void }) {
  const { update } = useData();
  const [minutes, setMinutes] = useState(25);
  const [left, setLeft] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const endAt = useRef<number | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const mins = plannedMinutes;
    setMinutes(mins);
    setLeft(mins * 60);
    endAt.current = Date.now() + mins * 60 * 1000;
    setRunning(true);
  }, []);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      if (endAt.current == null) return;
      const secs = Math.max(0, Math.round((endAt.current - Date.now()) / 1000));
      setLeft(secs);
      if (secs <= 0) {
        setRunning(false);
        endAt.current = null;
        update(
          (d) => {
            completePlannedStudy(d, {
              studyItemId, minutes, date: todayStr(), logId: uid(),
              createdAt: new Date().toISOString(), goal,
            });
          },
          `Estudo cumprido: ${minutes} min · ${goal}`,
        );
        onDone();
      }
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  const mm = String(Math.floor((left ?? minutes * 60) / 60)).padStart(2, "0");
  const ss = String((left ?? minutes * 60) % 60).padStart(2, "0");
  return (
    <span className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
      <span className="chip bg-[var(--sky-soft)] num tabular-nums text-[var(--ink)]" role="timer"
        aria-label={`Sessão de foco ${goal}: faltam ${mm} minutos e ${ss} segundos`}>
        {mm}:{ss}
      </span>
      <button type="button" className="btn-ghost min-h-11 min-w-11 !px-2 text-xs" aria-pressed={running}
        aria-label={running ? `Pausar sessão ${goal}` : `Continuar sessão ${goal}`}
        onClick={() => {
          if (running) { setRunning(false); endAt.current = null; }
          else { endAt.current = Date.now() + (left ?? minutes * 60) * 1000; setRunning(true); }
        }}>
        {running ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
      </button>
      <button type="button" className="btn-ghost min-h-11 text-xs" onClick={onDone}
        aria-label={`Cancelar sessão ${goal} sem registrar`}>
        Cancelar
      </button>
    </span>
  );
}

function focoResumo(data: AppData, today: string) {
  const planned = plannedStudyItems(data, today, { futureDays: 1 });
  return { stats: focusStats(data, today), planned };
}

function FocoHojeCard({ onNavigate, span }: { onNavigate?: Navigate; span: Span }) {
  const { data } = useData();
  const [pomodoroKey, setPomodoroKey] = useState<string | null>(null);
  const today = todayStr();
  const go = onNavigate ? () => onNavigate("estudos") : undefined;
  const { stats, planned } = focoResumo(data, today);
  const shown = span.h === 2 ? 5 : 3;
  return (
    <CardShell title="Foco" icon={Timer} onTitle={go} sticker={span.w === 1 && span.h === 1 ? "var(--sky-soft)" : undefined}>
      <p className="text-sm font-semibold">
        {stats.todaySessions > 0
          ? <>{stats.todayMinutes} min hoje<span className="text-[var(--muted)]"> · {stats.weekMinutes} min na semana{stats.streakDays >= 2 ? ` · sequência de ${stats.streakDays} dias` : ""}</span></>
          : stats.weekSessions > 0
            ? <>{stats.weekMinutes} min nesta semana<span className="text-[var(--muted)]">{stats.streakDays >= 1 ? ` · sequência de ${stats.streakDays} ${stats.streakDays === 1 ? "dia" : "dias"}` : ""}</span></>
            : <span className="text-[var(--muted)]">Nenhuma sessão nesta semana.</span>}
      </p>
      {planned.length > 0 && (
        <ul className="mt-1.5 divide-y divide-dashed divide-[var(--line)]">
          {planned.slice(0, shown).map((item) => (
            <li key={item.id} className="flex min-h-11 flex-wrap items-center gap-2 py-1.5">
              <span className="min-w-0 flex-1 basis-36">
                <span className="block truncate font-semibold">{item.title}</span>
                <span className="block text-[13px] font-semibold text-[var(--muted)]">
                  {item.date === today ? "planejado para hoje" : item.date && item.date < today ? `atrasado (${shortDate(item.date)})` : "amanhã"}
                  {item.time ? ` · ${item.time}` : ""} · {plannedMinutesOf(item)} min
                </span>
              </span>
              {pomodoroKey === item.id ? (
                <StudyPomodoro goal={item.title} studyItemId={item.id} plannedMinutes={plannedMinutesOf(item)} onDone={() => setPomodoroKey(null)} />
              ) : (
                <button type="button" className="btn-ghost min-h-11 shrink-0 px-3 text-sm"
                  disabled={pomodoroKey !== null}
                  aria-label={pomodoroKey !== null
                    ? `Sessão de foco já rodando; termine ou cancele antes de começar ${item.title}`
                    : `Começar sessão de foco: ${item.title}`}
                  onClick={() => setPomodoroKey(item.id)}>
                   Estudar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {planned.length === 0 && go && (
        <button type="button" onClick={go} className="btn-ghost mt-1.5 min-h-11 px-3 text-sm">
           Começar uma sessão
        </button>
      )}
    </CardShell>
  );
}

function MoodToday({ onOpenExtras }: { onOpenExtras: () => void }) {
  const { data, update } = useData();
  const today = todayStr();
  const checkin = data.checkins.find((c) => c.date === today);
  if (!data.settings.modules.humor) return null;
  const extras = [
    checkin?.sleepHours != null
      ? `sono ${String(checkin.sleepHours).replace(".", ",")}h`
      : null,
    checkin?.energy != null ? `energia ${checkin.energy}/5` : null,
    checkin?.diary?.trim() ? "diário anotado" : null,
  ].filter(Boolean);
  return (
    <div className="mt-2 border-t border-dashed border-[var(--line)] pt-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-hand shrink-0 text-base leading-none" id="hoje-humor-label">
          <span className="marker">como você está hoje?</span>
        </span>
        <button type="button" onClick={onOpenExtras}
          className="pressable font-hand min-h-11 min-w-0 px-1 text-right text-base leading-none text-[var(--muted)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4 hover:text-[var(--ink)]"
          aria-label="Completar o dia: sono, energia e diário (opcional)">
          {extras.length ? `${extras.join(" · ")}…` : "sono, energia, diário…"}
        </button>
      </div>
      <span className="grid w-full max-w-md grid-cols-5 gap-1" role="radiogroup" aria-labelledby="hoje-humor-label"
        aria-describedby="hoje-humor-escala">
        <span className="sr-only" id="hoje-humor-escala">Escala de 1, péssimo, a 5, ótimo.</span>
        {MOOD_FACES.map((Face, i) => {
          const m = i + 1;
          const selected = checkin?.mood === m;
          return (
            <button key={m} type="button" role="radio" aria-checked={selected}
              aria-label={`Humor ${m} de 5, ${MOOD_NAMES[i]}${selected ? " (salvo hoje; toque de novo para apagar)" : ""}`}
              title={`Humor ${m}/5 · ${MOOD_NAMES[i]}`}
              className="face-note w-full min-w-0 flex-col gap-0 !min-h-11 !min-w-0 !px-0 !py-0.5"
              style={selected ? { background: MOOD_BG[i] } : undefined}
              onClick={() => selected
                ? update((d) => upsertCheckin(d, today, { mood: null }), "Humor de hoje apagado")
                : update((d) => upsertCheckin(d, today, { mood: m }), `Humor de hoje: ${m}/5`)}>
              <Face size={23} aria-hidden boil={selected}
                className={i % 2 ? "rotate-[3deg]" : "-rotate-[3deg]"} />
              <span className="face-label" aria-hidden>
                {MOOD_NAMES[i]}
              </span>
            </button>
          );
        })}
      </span>

    </div>
  );
}

export function Hoje({ onNavigate }: { onNavigate?: Navigate }) {
  const { data, update } = useData();
  const today = todayStr();
  const tomorrow = addDays(today, 1);
  const month = monthOf(today);
  const score = dayScore(data, today);
  const [editing, setEditing] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [drag, setDrag] = useState<{ id: WidgetId; order: WidgetId[]; width: number } | null>(null);
  const [resizePreview, setResizePreview] = useState<{ id: WidgetId; w: WidgetSpan; h: WidgetSpan } | null>(null);
  const [announce, setAnnounce] = useState("");
  const [checkinOpen, setCheckinOpen] = useState(false);
  const [daySheet, setDaySheet] = useState<string | null>(null);
  const [focoOpen, setFocoOpen] = useState(false);
  const layout = normalizeWidgets(data.settings.widgets);
  const waterEnabled = waterCounterEnabled(data.settings, data.water, data.habits);
  const visibleHabits = visibleHabitsOf(data);
  const go = (tab: AppTab, itemId?: string) => (onNavigate ? () => onNavigate(tab, itemId) : undefined);

  function setLayout(next: WidgetLayoutItem[]) {
    update((d) => { d.settings.widgets = next; });
  }

  const moduleOff = (id: WidgetId): boolean => {
    const m = data.settings.modules;
    if (id === "projetos") return !m.projetos;
    if (id === "calendario-mini") return !m.calendario;
    if (id === "financas") return !m.financas;
    if (id === "mes-humor" || id === "humor-semana" || id === "agua-humor") return !m.humor;
    if (id === "estudos") return !m.estudos;
    if (id === "notas") return !m.notas;
    return false;
  };

  const visible = layout.filter((w) => !moduleOff(w.id));
  const visibleIds = new Set(visible.map((w) => w.id));

  const gridRef = useRef<HTMLDivElement | null>(null);
  const ghostRef = useRef<HTMLDivElement | null>(null);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const dragRef = useRef<{
    id: WidgetId; order: WidgetId[]; node: Node | null;
    offsetX: number; offsetY: number; x: number; y: number;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const renderedRef = useRef<WidgetId[]>([]);
  const pressRef = useRef<{ timer: number; x: number; y: number; cleanup: () => void } | null>(null);

  const spanOf = (w: WidgetLayoutItem): Span =>
    resizePreview?.id === w.id ? { w: resizePreview.w, h: resizePreview.h } : { w: w.w, h: w.h };
  const gridCols = () =>
    typeof window !== "undefined" && window.matchMedia("(min-width: 1280px)").matches ? 4 : 2;
  const labelOf = (id: WidgetId) => WIDGET_CATALOG.find((w) => w.id === id)?.label ?? id;

  /* pointerdown impede foco nativo: devolver foco ao card/alça/X */
  function focusWidget(id: WidgetId, part: "cell" | "handle" | "remove" = "cell") {
    requestAnimationFrame(() => {
      const cell = gridRef.current?.querySelector<HTMLElement>(`[data-widget-id="${id}"]`);
      const el = part === "cell" ? cell : cell?.querySelector<HTMLElement>(`.widget-${part}`);
      el?.focus({ preventScroll: true });
    });
  }
  function enterEditing(focusId?: WidgetId) {
    setEditing(true);
    setConfirmRestore(false);
    const id = focusId ?? renderedRef.current[0];
    if (id) focusWidget(id);
  }
  function exitEditing() {
    setEditing(false);
    setCatalogOpen(false);
    setConfirmRestore(false);
  }

  function placeGhost(x: number, y: number) {
    const d = dragRef.current;
    if (!d) return;
    d.x = x; d.y = y;
    if (ghostRef.current) {
      ghostRef.current.style.transform =
        `translate(${x - d.offsetX}px, ${y - d.offsetY}px) rotate(-1.2deg) scale(1.02)`;
    }
  }

  useEffect(() => {
    if (!drag || !ghostRef.current || !dragRef.current) return;
    ghostRef.current.replaceChildren(...(dragRef.current.node ? [dragRef.current.node.cloneNode(true)] : []));
    placeGhost(dragRef.current.x, dragRef.current.y);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag?.id]);

  function startDrag(id: WidgetId, cell: HTMLElement, clientX: number, clientY: number) {
    const rect = cell.getBoundingClientRect();
    const order = [...renderedRef.current];
    dragRef.current = {
      id, order,
      node: cell.querySelector(".widget-cell-content")?.cloneNode(true) ?? null,
      offsetX: clientX - rect.left, offsetY: clientY - rect.top,
      x: clientX, y: clientY,
    };
    setDrag({ id, order, width: rect.width });
    const move = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      e.preventDefault();
      placeGhost(e.clientX, e.clientY);
      if (e.clientY < 72) window.scrollBy(0, -14);
      else if (e.clientY > window.innerHeight - 72) window.scrollBy(0, 14);
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const cellEl = el?.closest<HTMLElement>("[data-widget-cell]");
      const target = cellEl?.dataset.widgetId as WidgetId | undefined;
      if (!cellEl || !target || target === d.id) return;
      const without = d.order.filter((x) => x !== d.id);
      const at = without.indexOf(target);
      if (at < 0) return;
      // metade de baixo/direita = soltar depois dele.
      const r = cellEl.getBoundingClientRect();
      const depois = (e.clientX - r.left) / Math.max(1, r.width)
        + (e.clientY - r.top) / Math.max(1, r.height) > 1;
      const to = depois ? at + 1 : at;
      const next = [...without.slice(0, to), d.id, ...without.slice(to)];
      if (next.some((x, i) => x !== d.order[i])) {
        d.order = next;
        setDrag({ id: d.id, order: next, width: rect.width });
      }
    };
    const finish = (commit: boolean) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!d) return;
      const current = renderedRef.current;
      if (commit && d.order.some((x, i) => x !== current[i])) {
        setLayout(applyVisibleOrder(
          layoutRef.current,
          new Set(renderedRef.current),
          d.order,
        ));
        setAnnounce(`Card ${labelOf(d.id)} movido para a posição ${d.order.indexOf(d.id) + 1} de ${d.order.length}.`);
      }
      focusWidget(d.id);
    };
    const up = () => finish(true);
    // gesto cancelado pelo navegador não confirma a mudança
    const cancel = () => finish(false);
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  }

  function startResize(
    e: React.PointerEvent, widget: WidgetLayoutItem,
  ) {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
    const grid = gridRef.current;
    const cols = gridCols();
    const gap = cols === 4 ? 24 : 16;
    const cellW = grid ? (grid.getBoundingClientRect().width - gap * (cols - 1)) / cols : 180;
    const cellH = 176;
    const startX = e.clientX;
    const startY = e.clientY;
    const start: Span = { w: widget.w, h: widget.h };
    let current: Span = start;
    const move = (ev: PointerEvent) => {
      ev.preventDefault();
      const w = snapSpan(start.w, ev.clientX - startX, cellW + gap);
      const h = snapSpan(start.h, ev.clientY - startY, cellH + gap);
      if (w !== current.w || h !== current.h) {
        current = { w, h };
        setResizePreview({ id: widget.id, w, h });
      }
    };
    const finish = (commit: boolean) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      setResizePreview(null);
      if (commit && (current.w !== start.w || current.h !== start.h)) {
        setLayout(setWidgetSpan(layoutRef.current, widget.id, current.w, current.h));
        setAnnounce(`Card ${labelOf(widget.id)} agora está ${widgetSpanLabel(current.w, current.h)}.`);
      }
      focusWidget(widget.id, "handle");
    };
    const up = () => finish(true);
    const cancel = () => finish(false);
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  }

  function onCellPointerDown(
    e: React.PointerEvent, widget: WidgetLayoutItem,
  ) {
    const cell = e.currentTarget as HTMLElement;
    if (editing) {
      if ((e.target as HTMLElement).closest("button")) return;
      e.preventDefault();
      cell.focus({ preventScroll: true });
      startDrag(widget.id, cell, e.clientX, e.clientY);
      return;
    }
    if (e.pointerType === "mouse") return;
    cancelPress();
    const startX = e.clientX;
    const startY = e.clientY;
    const move = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 12) cancelPress();
    };
    const cancel = () => cancelPress();
    const cleanup = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", cancel);
      window.removeEventListener("pointercancel", cancel);
    };
    const timer = window.setTimeout(() => {
      cleanup();
      pressRef.current = null;
      suppressClickRef.current = true;
      setEditing(true);
      setCatalogOpen(false);
      setAnnounce("Modo edição dos cards. Arraste para mover, use a alça do canto para redimensionar.");
      startDrag(widget.id, cell, startX, startY);
    }, 450);
    pressRef.current = { timer, x: startX, y: startY, cleanup };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", cancel);
    window.addEventListener("pointercancel", cancel);
  }
  function cancelPress() {
    if (!pressRef.current) return;
    window.clearTimeout(pressRef.current.timer);
    pressRef.current.cleanup();
    pressRef.current = null;
  }
  useEffect(() => () => cancelPress(), []);

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !checkinOpen && !daySheet) exitEditing();
    };
    const onDown = (e: PointerEvent) => {
      if (dragRef.current) return;
      if (!(e.target as HTMLElement).closest("[data-edit-keep]")) exitEditing();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown, true);
    };
  }, [editing, checkinOpen, daySheet]);

  function onCellKeyDown(e: React.KeyboardEvent, widget: WidgetLayoutItem) {
    if (!editing) return;
    const target = e.target as HTMLElement;
    const part = target.closest(".widget-handle") ? "handle"
      : target.closest(".widget-remove") ? "remove" : "cell";
    const order = renderedRef.current;
    const i = order.indexOf(widget.id);
    const { action, handled } = widgetKeyboardAction({
      key: e.key, shiftKey: e.shiftKey, onHandle: part === "handle",
      w: widget.w, h: widget.h, index: i, count: order.length, cols: gridCols(),
    });
    if (!handled) return;
    e.preventDefault();
    e.stopPropagation();
    if (action.type === "remove") {
      setLayout(toggleWidget(layout, widget.id));
      setAnnounce(`Card ${labelOf(widget.id)} escondido. Mostre de novo no catálogo.`);
      const nextId = order[i + 1] ?? order[i - 1];
      if (nextId) focusWidget(nextId);
    } else if (action.type === "resize") {
      setLayout(setWidgetSpan(layout, widget.id, action.w, action.h));
      setAnnounce(`Card ${labelOf(widget.id)} agora está ${widgetSpanLabel(action.w, action.h)}.`);
      focusWidget(widget.id, part);
    } else if (action.type === "move") {
      const next = [...order];
      const [moved] = next.splice(i, 1);
      next.splice(action.to, 0, moved);
      setLayout(applyVisibleOrder(layout, new Set(order), next));
      setAnnounce(`Card ${labelOf(widget.id)} movido para a posição ${action.to + 1} de ${order.length}.`);
      focusWidget(widget.id, part);
    }
  }

  const agendaEvents = upcomingAgendaEvents(data, today);
  const stripEvents = agendaStripEvents(data, today);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart(today), i));
  const weekEntries = calendarEntries(data, weekDays[0], weekDays[6]);
  const resumo = homeSummary(data, today,
    `${String(hourNow()).padStart(2, "0")}:${String(new Date().getMinutes()).padStart(2, "0")}`);
  const allowance = dailySpendAllowance(data, today);
  const temContaFutura = [month, monthOf(addDays(today, 31))]
    .filter((m, i, a) => a.indexOf(m) === i)
    .flatMap((m) => billsForMonth(data, m))
    .some((b) => !b.paid && b.direction === "gasto" && b.dueDate >= today);
  const financasVazia =
    monthSpentCents(data, month) === 0 && monthIncomeCents(data, month) === 0 &&
    data.settings.monthlyBudgetCents === 0 && !temContaFutura &&
    !data.transactions.some((t) => monthOf(t.date) === month);
  const activeGoals = data.goals
    .filter((g) => !g.archivedAt && g.month >= month)
    .sort((a, b) => a.month.localeCompare(b.month));
  const activeProjects = data.projects.filter((p) => p.status === "em-andamento");
  const sortedNotes = data.notes.filter((n) => !n.archivedAt)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  const foco = focoResumo(data, today);
  const estudosVazio = data.focusLogs.length === 0 && foco.planned.length === 0;

  const emptyIds = new Set<WidgetId>();
  if (weekEntries.length === 0 && agendaEvents.length === 0) emptyIds.add("calendario-mini");
  if (financasVazia) emptyIds.add("financas");
  if (activeGoals.length === 0) emptyIds.add("metas-mes");
  if (activeProjects.length === 0) emptyIds.add("projetos");
  if (estudosVazio) emptyIds.add("estudos");
  if (sortedNotes.length === 0) emptyIds.add("notas");
  if (!data.tasks.some((t) => !t.done && !t.snoozed)) emptyIds.add("tarefas-hoje");
  const aguaNaGrade = waterEnabled && visibleIds.has("agua-humor");
  if (visibleHabits.length === 0 && (!waterEnabled || aguaNaGrade)) emptyIds.add("habitos");
  if (!waterEnabled) emptyIds.add("agua-humor");
  if (!data.checkins.some((c) => monthOf(c.date) === month && c.mood != null)) {
    emptyIds.add("mes-humor");
  }
  const reminders = computeReminders(data, today, hourNow());
  if (reminders.length === 0) emptyIds.add("lembretes");

  function isEmptyWidget(id: WidgetId): boolean {
    if (emptyIds.has(id)) return true;
    if (id === "humor-semana") {
      return !data.checkins.some(
        (c) => weekDays.includes(c.date) && (c.mood != null || c.sleepHours != null),
      );
    }
    return false;
  }

  const renderedIds = visible
    .filter((w) => !isEmptyWidget(w.id))
    .map((w) => w.id);
  renderedRef.current = renderedIds;
  const showAgendaStrip = shouldShowAgendaStrip({
    calendarioOn: data.settings.modules.calendario,
    widgetRendered: renderedIds.includes("calendario-mini"),
    stripEvents,
  });

  const alerts: { id: string; text: string; tab: AppTab }[] = [];
  const lembretesNaGrade = renderedIds.includes("lembretes");
  const reminderIds = new Set(reminders.map((r) => r.id));
  const overdue = data.tasks.filter((t) => !t.done && !t.snoozed && t.dueDate && t.dueDate < today);
  if (overdue.length > 0 && !visibleIds.has("tarefas-hoje")
    && !(lembretesNaGrade && reminders.some((r) => r.kind === "atrasada"))) {
    alerts.push({ id: "atrasadas", tab: "tarefas", text: `${overdue.length} ${overdue.length === 1 ? "tarefa atrasada" : "tarefas atrasadas"}` });
  }
  const horizon = addDays(today, 3);
  const billsSoon = [month, monthOf(horizon)]
    .filter((m, i, a) => a.indexOf(m) === i)
    .flatMap((m) => billsForMonth(data, m))
    .filter((b) => !b.paid && b.direction === "gasto" && b.dueDate >= today && b.dueDate <= horizon)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const financasGrande = visible.some((w) => w.id === "financas" && w.w === 2 && w.h === 2) && renderedIds.includes("financas");
  const recorrentesHoje = new Set(
    (data.settings.modules.financas ? pendingRecurring(data, today) : [])
      .map((p) => `${p.billId}-${p.dueDate}`),
  );
  const billsAlert = billsSoon.filter((b) =>
    !recorrentesHoje.has(`${b.billId}-${b.dueDate}`)
    && !(lembretesNaGrade && reminderIds.has(`conta-${b.billId}-${b.dueDate}`)));
  for (const b of data.settings.modules.financas && !financasGrande ? billsAlert.slice(0, 2) : []) {
    alerts.push({ id: `conta-${b.billId}-${b.dueDate}`, tab: "financas", text: `${b.name} vence ${b.dueDate === today ? "hoje" : b.dueDate === tomorrow ? "amanhã" : shortDate(b.dueDate)} · ${brl(b.amountCents)}` });
  }
  if (!visibleIds.has("habitos")) {
    const pendentes = visibleHabits.filter((h) => habitMustDoToday(data, h, today)
      && !(lembretesNaGrade && reminderIds.has(`sequencia-${h.id}-${today}`)));
    for (const h of pendentes.slice(0, 3)) {
      alerts.push({ id: `seq-${h.id}`, tab: "habitos", text: `${h.name} ainda não marcado hoje` });
    }
    if (pendentes.length > 3) {
      alerts.push({ id: "seq-resto", tab: "habitos", text: `E mais ${pendentes.length - 3} hábitos ainda não marcados hoje` });
    }
  }
  const studyDue = data.studyItems
    .filter((i) => !i.done && i.date && i.date <= today)
    .sort((a, b) => `${a.date}${a.time ?? ""}`.localeCompare(`${b.date}${b.time ?? ""}`));
  const estudoJaNosLembretes = lembretesNaGrade && studyDue.length > 0
    && studyDue.every((i) => reminderIds.has(`estudo-${i.id}-${i.date}`));
  // renderedIds: estudo velho sai do card e o alerta é o que resta.
  if (data.settings.modules.estudos && studyDue.length > 0 && !renderedIds.includes("estudos") && !estudoJaNosLembretes) {
    alerts.push({ id: "estudos", tab: "estudos", text: `${studyDue.length} ${studyDue.length === 1 ? "estudo pra hoje ou atrasado" : "estudos pra hoje ou atrasados"}: ${studyDue[0].title}` });
  }
  function renderWidget(id: WidgetId, span: Span): ReactNode {
    if (isEmptyWidget(id)) return null;

    switch (id) {
      case "calendario-mini": {
        const dayLabels = [...WEEKDAY_SHORT.slice(1), WEEKDAY_SHORT[0]];
        return (
          <CardShell title="Agenda" icon={CalendarDots} onTitle={go("calendario")}>
            <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] gap-0.5 text-center" role="group" aria-label="Dias desta semana">
              {weekDays.map((day, i) => {
                const count = weekEntries.filter((e) => e.date === day).length;
                const isToday = day === today;
                return (
                  <button key={day} type="button" onClick={() => setDaySheet(day)}
                    aria-label={`${longDate(day)}${count ? `, ${count} ${count === 1 ? "item" : "itens"}` : ", nada"}. Abrir o dia.`}
                    className="pressable flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 py-1">
                    <span className="text-[13px] font-semibold text-[var(--muted)]">{dayLabels[i]}</span>
                    <span className={`flex aspect-square w-8 max-w-full items-center justify-center rounded-full border-[1.5px] text-sm font-bold ${
                      isToday
                        ? "border-[var(--pencil)] bg-[var(--marker)] text-[var(--ink)]"
                        : "border-transparent"
                    }`}>
                      {Number(day.slice(8, 10))}
                    </span>
                    <span className={`h-1.5 w-1.5 rounded-full ${count ? "bg-[var(--viz-1)]" : "bg-transparent"}`} aria-hidden />
                  </button>
                );
              })}
            </div>
            {agendaEvents.length > 0 ? (
              <ul className="mt-1 divide-y divide-dashed divide-[var(--line)] border-t border-dashed border-[var(--line)]">
                {agendaEvents.slice(0, span.h === 2 ? 6 : 3).map((e) => (
                  <li key={e.id}>
                    <button onClick={() => setDaySheet(e.date)}
                      aria-label={`${e.title}, ${e.date === today ? "hoje" : e.date === tomorrow ? "amanhã" : longDate(e.date)}${e.time ? ` às ${e.time}` : ", dia todo"}. Abrir o dia.`}
                      className="flex min-h-11 w-full flex-wrap items-center gap-x-2 gap-y-0.5 py-1 text-left">
                      <span className="shrink-0 whitespace-nowrap text-sm num tabular-nums">
                        {e.date === today ? "hoje" : e.date === tomorrow ? "amanhã" : `${weekdayShort(e.date)} ${shortDate(e.date)}`}{e.time ? ` ${e.time}` : ""}
                      </span>
                      <span className="min-w-0 flex-1 basis-40 truncate font-semibold">{e.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 border-t border-dashed border-[var(--line)] pt-2 text-sm font-semibold text-[var(--muted)]">
                Sem compromisso nos próximos dias.
              </p>
            )}
          </CardShell>
        );
      }
      case "foco-top3":
      case "tarefas-hoje": {
        /* "foco-top3" salvo mapeia pra cá; nunca um segundo card */
        const open = data.tasks.filter((t) => !t.done && !t.snoozed);
        const focusAll = [
          ...open.filter((t) => t.pinned),
          ...open.filter((t) => !t.pinned && t.dueDate && t.dueDate <= today)
            .sort((a, b) => `${a.dueDate}${a.dueTime ?? ""}`.localeCompare(`${b.dueDate}${b.dueTime ?? ""}`)),
        ];
        const focus = focusAll.slice(0, span.h === 2 ? 8 : span.w === 2 ? 5 : 3);
        const focusMin = focusMinutesOn(data, today);
        return (
          <div className="flex min-w-0 flex-col gap-4">
            <CardShell title="Tarefas" icon={CheckSquare} onTitle={go("tarefas")}>
              {focus.length === 0 ? (
                <p className="text-sm font-semibold text-[var(--muted)]">
                  Nada fixado ou vencendo hoje.
                  {open.length > 0 ? ` ${open.length} ${open.length === 1 ? "aberta" : "abertas"} para depois.` : ""}
                </p>
              ) : (
                <ul className="divide-y divide-dashed divide-[var(--line)]">
                  {focus.map((t) => (
                    <li key={t.id} className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 py-1">
                      <button type="button" aria-pressed={t.done} aria-label={`Concluir ${t.title}`}
                        onClick={() => update((d) => toggleTask(d, t.id), `Tarefa concluída: ${t.title}`)}
                        className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[var(--pencil)] bg-[var(--card)] text-transparent hover:bg-[var(--marker)]">
                        <Check size={16} aria-hidden />
                      </button>
                      <span className="min-w-0 flex-1 basis-28">
                        <span className="block truncate font-semibold">{t.title}</span>
                        {(t.projectId || t.dueTime) && (
                          <span className="block truncate text-[13px] font-semibold text-[var(--muted)]">
                            {[t.projectId ? data.projects.find((p) => p.id === t.projectId)?.name : null,
                              t.dueTime ? `às ${t.dueTime}` : null].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </span>
                      {t.priority !== "baixa" && (
                        <span className={`shrink-0 rounded-full border border-[var(--pencil)] px-2 py-0.5 text-xs font-bold ${
                          t.priority === "alta" ? "bg-[var(--rose-soft)]" : "bg-[var(--cream-soft)]"
                        }`}>
                          {t.priority === "alta" ? "Alta" : "Média"}
                        </span>
                      )}
                      {t.pinned && <Star size={16} className={inkIcon} aria-label="Fixada pra hoje" />}
                      {t.dueDate && t.dueDate < today
                        ? <span className="shrink-0 text-[13px] font-bold text-[var(--rose)]">atrasada</span>
                        : t.dueDate === tomorrow
                          ? <span className="shrink-0 text-[13px] font-bold text-[var(--muted)]">amanhã</span>
                          : null}
                    </li>
                  ))}
                </ul>
              )}
              {focusAll.length > focus.length && (
                <p className="mt-1 text-[13px] font-semibold text-[var(--muted)]">
                  E mais {focusAll.length - focus.length} em Tarefas.
                </p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-dashed border-[var(--line)] pt-2.5">
                <button type="button" className="btn-ghost min-h-11 text-xs" aria-expanded={focoOpen}
                  onClick={() => setFocoOpen((v) => !v)}>
                   {focoOpen ? "Fechar foco" : "Abrir foco"}
                </button>
                {focusMin > 0 && (
                  <span className="text-sm font-semibold text-[var(--muted)]">
                    foco hoje: <span className="marker num text-[var(--ink)]">{focusMin} min</span>
                  </span>
                )}
              </div>
            </CardShell>
            {focoOpen && <div className="min-w-0"><Foco /></div>}
          </div>
        );
      }
      case "habitos": {
        const water = waterOn(data, today);
        // água não vem por padrão: só pra quem já usa contador/hábito.
        const showWater = waterEnabled && !renderedIds.includes("agua-humor");
        const setWaterToday = (n: number) => update((d) => setWater(d, today, n));
        if (visibleHabits.length === 0) {
          return (
            <CardShell title="Hábitos" icon={Sparkle} onTitle={go("habitos")}>
              <p className="text-sm font-semibold text-[var(--muted)]">
                Sem hábitos ainda.{" "}
                <button type="button" onClick={go("habitos")}
                  className="pressable min-h-11 font-bold text-[var(--ink)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4">
                  Criar o primeiro
                </button>
              </p>
              {showWater && (
              <div className="mt-2 border-t border-dashed border-[var(--line)] pt-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><p className="shrink-0 text-sm font-bold">Beber água</p><span className="min-w-0 flex-1 basis-36"><WaterStepper water={water} goal={waterProgress(data, today).goal} onSet={setWaterToday} /></span></div>
              </div>)}
            </CardShell>
          );
        }
        if (span.h === 2) {
          const week = lastNDays(today, 7);
          return (
            <CardShell title="Hábitos" icon={Sparkle} onTitle={go("habitos")}>
              <ul className="divide-y divide-dashed divide-[var(--line)]">
                {visibleHabits.slice(0, 6).map((h) => {
                  const done = habitDoneOn(data, h.id, today);
                  const negative = (h.kind ?? "positivo") === "negativo";
                  const streak = habitStreak(data, h.id, today);
                  return (
                    <li key={h.id} className="flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-1 py-1.5">
                      <button type="button" aria-pressed={negative ? undefined : done}
                        aria-label={negative
                          ? `Evitar ${h.name}: ${done ? "recaída hoje" : "limpo hoje"}. Abrir Hábitos`
                          : `${h.name}${done ? ", feito hoje. Toque para desmarcar" : ", marcar como feito hoje"}`}
                        onClick={() => negative ? go("habitos")?.() : update((d) => toggleHabit(d, h.id, today))}
                        className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2"
                        style={{
                          borderColor: done && negative ? "var(--rose)" : h.color,
                          background: done ? (negative ? "var(--rose-soft)" : "var(--mint-soft)") : "var(--card)",
                        }}>
                        <HabitIcon icon={h.icon} color={h.color} size={22} />
                      </button>
                      <span className="min-w-0 flex-1 basis-24">
                        <span className={`block truncate text-sm font-semibold ${done && !negative ? "text-[var(--muted)]" : ""}`}>
                          <span className="strike-draw" data-done={(done && !negative) || undefined}>{negative ? `Evitar ${h.name}` : h.name}</span>
                        </span>
                        <span className="block text-[13px] font-semibold text-[var(--muted)]">
                          {negative
                            ? `${daysClean(data, h, today)} dias limpo`
                            : streak >= 2 ? `sequência de ${streak} dias` : "sem sequência ainda"}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1" aria-hidden>
                        {week.map((day) => (
                          <span key={day}
                            className={`h-2.5 w-2.5 rounded-full border ${
                              habitDoneOn(data, h.id, day)
                                ? "border-transparent"
                                : "border-dashed border-[var(--pencil)]"
                            } ${day === today ? "ring-1 ring-[var(--ink)] ring-offset-1 ring-offset-[var(--card)]" : ""}`}
                            style={habitDoneOn(data, h.id, day) ? { background: h.color } : undefined} />
                        ))}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {visibleHabits.length > 6 && (
                <p className="mt-1 text-[13px] font-semibold text-[var(--muted)]">
                  E mais {visibleHabits.length - 6} em Hábitos.
                </p>
              )}
              {showWater && (
              <div className="mt-2 border-t border-dashed border-[var(--line)] pt-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><p className="shrink-0 text-sm font-bold">Beber água</p><span className="min-w-0 flex-1 basis-36"><WaterStepper water={water} goal={waterProgress(data, today).goal} onSet={setWaterToday} /></span></div>
              </div>
              )}
            </CardShell>
          );
        }
        return (
          <CardShell title="Hábitos" icon={Sparkle} onTitle={go("habitos")}>
            <p className="-mt-1 mb-2 text-sm font-semibold text-[var(--muted)]">
              {visibleHabits.filter((h) => habitSatisfiedToday(data, h, today)).length} de {visibleHabits.length} feitos hoje
            </p>
            <ul className={`grid ${span.w === 2 ? "grid-cols-6 gap-2" : "grid-cols-3 gap-1"}`}>
              {visibleHabits.slice(0, span.w === 2 ? 12 : 9).map((h) => {
                const done = habitDoneOn(data, h.id, today);
                const negative = (h.kind ?? "positivo") === "negativo";
                const streak = habitStreak(data, h.id, today);
                const label = negative
                  ? `Evitar ${h.name}: ${done ? "recaída hoje" : `${daysClean(data, h, today)} dias limpo`}. Abrir Hábitos`
                  : `${h.name}${done ? ", feito hoje. Toque para desmarcar" : ", marcar como feito"}${streak >= 2 ? `, ${streak} dias de sequência` : ""}`;
                return (
                  <li key={h.id} className="min-w-0">
                    <button onClick={() => negative ? go("habitos")?.() : update((d) => toggleHabit(d, h.id, today))}
                      aria-pressed={negative ? undefined : done} aria-label={label} title={label}
                      className="pressable flex min-h-11 w-full flex-col items-center gap-1.5 py-1">
                      <span className={`relative flex aspect-square max-w-full items-center justify-center rounded-full border-2 ${span.w === 2 ? "w-14" : "w-12"}`}
                        style={{
                          borderColor: done && negative ? "var(--rose)" : h.color,
                          background: done ? (negative ? "var(--rose-soft)" : "var(--mint-soft)") : "var(--card)",
                        }}>
                        <HabitIcon icon={h.icon} color={h.color} size={27} />
                        {done && !negative && (
                          <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--viz-3)] text-[var(--dark)]" aria-hidden>
                            <Check size={12} className="animate-pop" />
                          </span>
                        )}
                      </span>
                      <span className={`w-full break-words text-center text-[13px] font-semibold leading-tight ${done && !negative ? "text-[var(--muted)]" : ""}`}>
                        <span className="strike-draw" data-done={(done && !negative) || undefined}>{negative ? `Evitar ${h.name}` : h.name}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {visibleHabits.length > (span.w === 2 ? 12 : 9) && (
              <p className="mt-1 text-[13px] font-semibold text-[var(--muted)]">
                E mais {visibleHabits.length - (span.w === 2 ? 12 : 9)} em Hábitos.
              </p>
            )}
            {showWater && (
            <div className="mt-2 border-t border-dashed border-[var(--line)] pt-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><p className="shrink-0 text-sm font-bold">Beber água</p><span className="min-w-0 flex-1 basis-36"><WaterStepper water={water} goal={waterProgress(data, today).goal} onSet={setWaterToday} /></span></div>
              </div>
            )}
          </CardShell>
        );
      }
      case "humor-semana": {
        const days = weekDays;
        const byDay = new Map(data.checkins.map((c) => [c.date, c]));
        const moods = days.map((d) => byDay.get(d)?.mood).filter((m): m is number => m != null);
        const sleeps = days.map((d) => byDay.get(d)?.sleepHours).filter((s): s is number => s != null);
        const avg = moods.length ? moods.reduce((a, m) => a + m, 0) / moods.length : null;
        const sleepAvg = sleeps.length ? sleeps.reduce((a, s) => a + s, 0) / sleeps.length : null;
        return (
          <CardShell title="Humor da semana" className="!h-auto !flex-none !px-3 [&_.section-hand]:text-[17px]">
            <div className="grid w-full min-w-0 grid-cols-[repeat(7,minmax(0,1fr))] gap-x-2 text-center"
              role="group" aria-label="Humor desta semana, de segunda a domingo">
              {days.map((day) => {
                const mood = byDay.get(day)?.mood;
                return (
                  <div key={day} className="min-w-0 py-0.5"
                    title={`${shortDate(day)}${mood != null ? ` · humor ${mood}/5` : " · sem registro"}`}
                    aria-label={`${longDate(day)}${mood != null ? `, humor ${mood} de 5` : ", sem registro"}`}>
                    <span className="block w-full text-center text-[13px] font-semibold leading-none text-[var(--muted)] sm:text-xs">
                      {WEEKDAY_SHORT[weekday(day)]}
                    </span>
                    <span className={`mx-auto mt-1.5 flex aspect-square w-full items-center justify-center rounded-full border-[1.5px] font-bold ${span.w === 2 ? "max-w-9 text-sm" : "max-w-9 text-[13px]"} ${
                      day === today ? "ring-1 ring-[var(--ink)] ring-offset-1 ring-offset-[var(--card)]" : ""
                    } ${mood == null ? "border-dashed border-[var(--pencil)] text-[var(--muted)]" : "border-transparent text-[var(--dark)]"}`}
                      style={mood != null ? { background: MOOD_BG[mood - 1] } : undefined}>
                      {mood ?? "·"}
                    </span>
                  </div>
                );
              })}
            </div>
            {(avg != null || sleepAvg != null) && (
              <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-[var(--muted)]">
                {avg != null && (
                  <span>média <span className="marker font-bold text-[var(--ink)]">{avg.toFixed(1).replace(".", ",")} de 5</span></span>
                )}
                {sleepAvg != null && (
                  <span className="flex items-center gap-1">
                    {avg != null && <span aria-hidden>·</span>}
                    <Moon size={15} className={inkIcon} aria-hidden /> sono {sleepAvg.toFixed(1).replace(".", ",")}h
                  </span>
                )}
              </p>
            )}
          </CardShell>
        );
      }
      case "financas": {
        const budget = data.settings.monthlyBudgetCents;
        const spent = monthSpentCents(data, month);
        const parts = groupSpendingByCategory(spendingByCategory(data, month), 4);
        const barTotal = Math.max(budget, spent, 1);
        return (
          <CardShell title="Gastos do mês" icon={Wallet} onTitle={go("financas")}>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className={span.w === 1
                ? "marker num text-[clamp(20px,6.5vw,26px)] leading-none sm:text-[30px]"
                : "marker num text-[30px] leading-none"}><NumeroGirando valor={spent} formatar={(n) => brl(Math.round(n))} /></span>
              {budget > 0 && (
                <span className="text-sm font-semibold text-[var(--muted)]">
                  de {brl(budget)} do orçamento
                </span>
              )}
            </p>
            <div className="mt-2.5 flex h-2.5 w-full overflow-hidden border-[1.5px] border-[var(--pencil)] bg-[var(--surface)]"
              role="img"
              aria-label={parts.length
                ? `Gastos por categoria: ${parts.map((c) => `${c.category} ${brl(c.cents)}`).join(", ")}`
                : "Sem gastos neste mês ainda"}>
              {parts.map((c, i) => (
                <span key={c.category} className="h-full"
                  style={{ width: `${(c.cents / barTotal) * 100}%`, background: `var(--viz-${(i % 8) + 1})` }} />
              ))}
            </div>
            {span.h === 2 ? null : parts.length > 0 ? (
              <ul className="mt-2 space-y-1 text-sm">
                {parts.slice(0, 2).map((c, i) => (
                  <li key={c.category} className="flex items-baseline gap-2">
                    <span className="h-3 w-3 shrink-0 translate-y-0.5 rounded-full border border-[var(--pencil)]"
                      style={{ background: `var(--viz-${(i % 8) + 1})` }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-semibold">{c.category}</span>
                    <span className="shrink-0">{brl(c.cents)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm font-semibold text-[var(--muted)]">
                Sem gastos neste mês ainda.
              </p>
            )}
            {allowance.hasBasis && (
              <p className="mt-2.5 flex flex-wrap items-baseline gap-x-2 border-t border-dashed border-[var(--line)] pt-2 text-sm font-semibold text-[var(--muted)]">
                Restante <span className="marker text-[var(--ink)]"><NumeroGirando valor={allowance.remainingCents} formatar={(n) => brl(Math.round(n))} /></span>
                {" · pode gastar "}<span className="marker text-[var(--ink)]"><NumeroGirando valor={Math.max(0, allowance.perDayCents)} formatar={(n) => brl(Math.round(n))} />/dia</span>
              </p>
            )}
            {span.h === 2 && (
              <div className="mt-3 border-t border-dashed border-[var(--line)] pt-3">
                <p className="section-hand mb-2"><span className="marker">Para onde foi</span></p>
                <MiniDonut data={data} month={month} />
              </div>
            )}
            {isGrande(span) && (() => {
              const upcoming = [month, monthOf(addDays(today, 31))]
                .filter((m, i, a) => a.indexOf(m) === i)
                .flatMap((m) => billsForMonth(data, m))
                .filter((b) => !b.paid && b.direction === "gasto" && b.dueDate >= today)
                .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
                .slice(0, 3);
              if (upcoming.length === 0) return null;
              return (
                <div className="mt-3 border-t border-dashed border-[var(--line)] pt-3">
                  <p className="section-hand mb-1"><span className="marker">Próximas contas</span></p>
                  <ul className="divide-y divide-dashed divide-[var(--line)]">
                    {upcoming.map((b) => (
                      <li key={`${b.billId}-${b.dueDate}`}
                        className="flex min-h-11 items-center gap-2 py-1 text-sm">
                        <span className="min-w-0 flex-1 truncate font-semibold">{b.name}</span>
                        <span className="shrink-0 text-[13px] font-semibold text-[var(--muted)]">
                          {b.dueDate === today ? "hoje" : b.dueDate === tomorrow ? "amanhã" : shortDate(b.dueDate)}
                        </span>
                        <span className="shrink-0">{brl(b.amountCents)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })()}
          </CardShell>
        );
      }
      case "metas-mes": {
        const monthGoals = activeGoals.filter((g) => g.month === month);
        const shownGoals = monthGoals.length > 0 ? monthGoals : activeGoals;
        const metasTitle = `Metas de ${monthName(shownGoals[0]?.month ?? month).split(" de ")[0]}`;
        if (shownGoals.length === 1 && span.w === 1 && span.h === 1) {
          const g = shownGoals[0];
          const current = goalProgress(data, g);
          const pct = g.target > 0 ? Math.min(100, Math.round((current / g.target) * 100)) : 0;
          return (
            <CardShell title={metasTitle} icon={Target} onTitle={go("metas")} sticker="var(--violet-soft)">
              <p className="flex items-baseline justify-between gap-2 text-sm">
                <span className="min-w-0 truncate font-semibold">{g.title}</span>
                <span className="shrink-0 font-semibold text-[var(--muted)]">
                  {current} de {g.target} · <span className="marker num text-[var(--ink)]">{pct}%</span>
                </span>
              </p>
            </CardShell>
          );
        }
        return (
          <CardShell title={metasTitle} icon={Target} onTitle={go("metas")}>
            <ul className="space-y-3">
              {shownGoals.slice(0, span.h === 2 ? 5 : 3).map((g) => {
                const current = goalProgress(data, g);
                const ratio = g.target > 0 ? current / g.target : 0;
                const pace = goalPace(g, current, today);
                return (
                  <li key={g.id}>
                    <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate font-semibold">{g.title}</span>
                      <span className="num shrink-0 text-sm">{Math.min(100, Math.round(ratio * 100))}%</span>
                    </div>
                    <ProgressBar label={`Progresso da meta ${g.title}`} ratio={ratio} color="var(--viz-2)" />
                    <p className="mt-0.5 text-[13px] font-semibold text-[var(--muted)]">
                      {current} de {g.target}
                      {pace.done ? " · batida" : pace.overdue ? " · prazo passou" : ` · até ${shortDate(pace.deadline)}`}
                    </p>
                  </li>
                );
              })}
            </ul>
          </CardShell>
        );
      }
      case "projetos": {
        const nextTaskOf = (projectId: string) => data.tasks
          .filter((t) => t.projectId === projectId && !t.done && !t.snoozed)
          .sort((a, b) => `${a.dueDate ?? "9999"}${a.dueTime ?? ""}`.localeCompare(`${b.dueDate ?? "9999"}${b.dueTime ?? ""}`))[0];
        if (activeProjects.length === 1 && span.w === 1 && span.h === 1) {
          const p = activeProjects[0];
          const next = nextTaskOf(p.id);
          return (
            <CardShell title="Projetos" icon={Folder} onTitle={go("projetos")} sticker="var(--peach-soft)">
              <p className="flex items-baseline justify-between gap-2 text-sm">
                <span className="min-w-0 truncate font-semibold">
                  {p.name}
                  {next && <span className="font-semibold text-[var(--muted)]"> · próxima: {next.title}</span>}
                </span>
                <span className="marker num shrink-0">{projectEffectiveProgress(data, p)}%</span>
              </p>
            </CardShell>
          );
        }
        return (
          <CardShell title="Projetos" icon={Folder} onTitle={go("projetos")}>
            <ul className="space-y-3">
              {activeProjects.slice(0, span.h === 2 ? 5 : 3).map((p) => {
                const progress = projectEffectiveProgress(data, p);
                const { total } = projectTaskProgress(data, p.id);
                const next = nextTaskOf(p.id);
                return (
                  <li key={p.id}>
                    <div className="mb-1 flex justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate font-semibold">{p.name}</span>
                      <span className="num shrink-0">{progress}%</span>
                    </div>
                    <ProgressBar label={`Progresso do projeto ${p.name}`} ratio={progress / 100} color={p.color} />
                    <p className="mt-1 truncate text-[13px] font-semibold text-[var(--muted)]">
                      {next ? `próxima: ${next.title}` : total > 0 ? "tudo concluído" : "sem tarefas ligadas"}
                      {p.deadline ? ` · prazo ${shortDate(p.deadline)}` : ""}
                    </p>
                  </li>
                );
              })}
            </ul>
          </CardShell>
        );
      }
      case "estudos":
        return <FocoHojeCard onNavigate={onNavigate} span={span} />;
      case "notas": {
        if (sortedNotes.length === 1 && span.w === 1 && span.h === 1) {
          const n = sortedNotes[0];
          return (
            <CardShell title="Notas" icon={Note} onTitle={go("notas")} sticker="var(--cream-soft)">
              <button type="button" onClick={go("notas", n.id)}
                className="flex min-h-11 w-full items-center gap-2 text-left text-sm">
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {noteTitle(n)}
                </span>
                <span className="shrink-0 text-[13px] font-semibold text-[var(--muted)]">
                  {shortDate(dataLocal(n.updatedAt))}
                </span>
              </button>
            </CardShell>
          );
        }
        return (
          <CardShell title="Notas" icon={Note} onTitle={go("notas")}>
            <ul className="divide-y divide-dashed divide-[var(--line)]">
              {sortedNotes.slice(0, span.h === 2 ? 6 : 3).map((n) => (
                <li key={n.id}>
                  <button onClick={go("notas", n.id)} className="flex min-h-11 w-full items-center gap-2 py-1 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{noteTitle(n)}</span>
                      {n.tags.length > 0 && <span className="block truncate text-[13px] font-semibold text-[var(--muted)]">{n.tags.map((t) => `#${t}`).join(" ")}</span>}
                    </span>
                    <span className="shrink-0 text-[13px] font-semibold text-[var(--muted)]">{shortDate(dataLocal(n.updatedAt))}</span>
                  </button>
                </li>
              ))}
            </ul>
          </CardShell>
        );
      }
      case "score": {
        const stamps: { label: string; value: ReactNode }[] = [
          ...(score.tasksTotal > 0
            ? [{ label: "tarefas", value: <><NumeroGirando valor={score.tasksDone} /> de {score.tasksTotal}</> }] : []),
          ...(visibleHabits.length > 0
            ? [{ label: "hábitos", value: <><NumeroGirando valor={visibleHabits.filter((h) => habitSatisfiedToday(data, h, today)).length} /> de {visibleHabits.length}</> }] : []),
          ...(waterEnabled
            ? [{ label: "água", value: <><NumeroGirando valor={score.water} /> de {score.waterGoal} copos</> }] : []),
          ...(data.settings.modules.humor && score.mood != null && score.mood >= 1 && score.mood <= 5
            ? [{ label: "humor", value: MOOD_NAMES[score.mood - 1] }] : []),
          ...(focusMinutesOn(data, today) > 0
            ? [{ label: "foco", value: <><NumeroGirando valor={focusMinutesOn(data, today)} /> min</> }] : []),
        ];
        const frase = stamps.length === 0
          ? "nada marcado ainda."
          : score.score >= 80 ? "dia quase fechado."
          : score.score >= 50 ? "dia andando."
          : score.score > 0 ? "começou."
          : "nada marcado ainda.";
        return (
          <CardShell title="Pontos do dia" icon={Gauge}>
            <p className="font-hand text-xl leading-snug">
              <span className="marker">{frase}</span>
            </p>
            {stamps.length > 0 && (
              <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Feitos de hoje">
                {stamps.map((s) => (
                  <li key={s.label} className="day-stamp">
                    {s.label} <strong className="marker">{s.value}</strong>
                  </li>
                ))}
              </ul>
            )}
          </CardShell>
        );
      }
      case "lembretes": return <Lembretes onNavigate={onNavigate} />;
      case "agua-humor": {
        const water = waterOn(data, today);
        return (
          <CardShell title="Beber água" icon={Drop} onTitle={go("habitos")}>
            <WaterStepper water={water} goal={waterProgress(data, today).goal}
              onSet={(n) => update((d) => setWater(d, today, n))} />
          </CardShell>
        );
      }
      case "mes-humor": {
        const dim = daysInMonth(month);
        const byDay = new Map(data.checkins.filter((c) => monthOf(c.date) === month).map((c) => [c.date, c.mood]));
        const moods = [...byDay.values()].filter((m): m is number => m != null);
        const avg = moods.length ? moods.reduce((a, m) => a + m, 0) / moods.length : null;
        return (
          <CardShell title="Humor do mês">
            <p className="text-sm font-semibold text-[var(--muted)]">
              Humor de {monthTitle(month)}:{" "}
              {avg == null
                ? "sem humor marcado ainda."
                : <>média <span className="marker font-bold text-[var(--ink)]">{avg.toFixed(1).replace(".", ",")} de 5</span>
                    {" "}· {moods.length} {moods.length === 1 ? "dia" : "dias"}</>}
            </p>
            <div className="mt-2.5 grid grid-cols-[repeat(7,minmax(0,1fr))] gap-1.5" aria-label={`Grade de humor de ${monthName(month)}`}>
              {Array.from({ length: dim }, (_, i) => {
                const date = `${month}-${String(i + 1).padStart(2, "0")}`;
                const mood = byDay.get(date);
                return (
                  <span key={date} title={`${shortDate(date)}${mood != null ? ` · humor ${mood}/5` : ""}`}
                    aria-label={`${shortDate(date)}${mood != null ? `, humor ${mood} de 5` : ", sem registro"}`}
                    className={`flex aspect-square items-center justify-center rounded-full border-[1.5px] text-[13px] font-bold ${
                      date === today ? "ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--card)]" : ""
                    } ${mood == null ? "border-dashed border-[var(--pencil)] text-[var(--muted)]" : "border-transparent text-[var(--dark)]"}`}
                    style={mood != null ? { background: MOOD_BG[mood - 1] } : undefined}>
                    {i + 1}
                  </span>
                );
              })}
            </div>
          </CardShell>
        );
      }
      default: return null;
    }
  }

  return (
    <div className="hoje-clean min-w-0 space-y-4">
      <header className="card !p-3.5 sm:!p-5" aria-label="Resumo do dia">
        <div className="flex items-start gap-x-3">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-[var(--muted)]">
              {resumo.weekdayShort} · {dayMonthYear(today)}
            </p>
            <h1 className="font-hand break-words text-[24px] leading-tight">
              {greeting()}{data.settings.name ? `, ${data.settings.name}` : ""}.
            </h1>
            <p className="mt-1 text-[15px] font-semibold leading-snug">
              {`${resumo.sentence} `}
              <span className="marker">{resumo.loadSentence}</span>
            </p>
            {showAgendaStrip && (
              <div className="mt-1.5 border-t border-dashed border-[var(--line)] pt-1">
                <p className="font-hand text-lg leading-none">
                  <span className="marker">agenda</span>
                </p>
                <ul className="divide-y divide-dashed divide-[var(--line)]">
                  {stripEvents.slice(0, 3).map((e) => (
                    <li key={e.id}>
                      <button type="button" onClick={() => setDaySheet(e.date)}
                        aria-label={`${e.title}, ${e.date === today ? "hoje" : "amanhã"}${e.time ? ` às ${e.time}` : ", dia todo"}. Abrir o dia no calendário.`}
                        className="pressable flex min-h-11 w-full items-center gap-2 py-1 text-left">
                        <CalendarDots size={17} className={inkIcon} aria-hidden />
                        <span className="w-28 shrink-0 whitespace-nowrap text-sm num tabular-nums">
                          {e.date === today ? "hoje" : "amanhã"}{e.time ? ` ${e.time}` : ""}
                        </span>
                        <span className="min-w-0 flex-1 truncate font-semibold">{e.title}</span>
                        <ArrowRight size={15} className={inkIcon} aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
                {stripEvents.length > 3 && (
                  <button type="button" onClick={go("calendario")}
                    className="pressable font-hand min-h-11 text-lg leading-none text-[var(--muted)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4 hover:text-[var(--ink)]">
                    e mais <span className="num">{stripEvents.length - 3}</span> no calendário…
                  </button>
                )}
              </div>
            )}
          </div>
          <button type="button" aria-pressed={editing} data-edit-keep
            aria-label={editing ? "Concluir personalização dos cards" : "Personalizar cards da Hoje"}
            title={editing ? "Concluir personalização" : "Personalizar cards (ou segure um card)"}
            onClick={() => (editing ? exitEditing() : enterEditing())}
            className={`${editing ? "btn" : "btn-ghost"} min-h-11 min-w-11 shrink-0 !px-2`}>
            {editing
              ? <><Check size={18} aria-hidden /><span className="hidden sm:inline">Concluir personalização</span></>
              : <PencilSimple size={18} aria-hidden />}
          </button>
        </div>
        <MoodToday onOpenExtras={() => setCheckinOpen(true)} />
        <OntemResumo today={today} />
      </header>

      <Onboarding />

      {alerts.length > 0 && (
        <section aria-label="Alertas" className="item bg-[var(--rose-soft)] px-4 py-1">
          <ul className="divide-y divide-dashed divide-[var(--line)]">
            {alerts.map((a) => (
              <li key={a.id}>
                <button onClick={go(a.tab)} className="flex min-h-11 w-full items-center gap-2 py-1 text-left text-sm font-bold">
                  <Warning size={17} className={inkIcon} aria-hidden />
                  <span className="min-w-0 flex-1">{a.text}</span>
                  <ArrowRight size={15} className={inkIcon} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <RecorrentesPendentes today={today} onNavigate={onNavigate} />
      <RevisaoSemanaFaixa today={today} onNavigate={onNavigate} />

      {editing && (
        <section className="card !py-3" aria-label="Cards da Hoje" data-edit-keep>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
            <h2 className="section-hand">Cards da Hoje</h2>
            <p className="w-full text-sm text-[var(--muted)] sm:w-auto sm:min-w-0 sm:flex-1">
              Arraste pra mover. A bolinha muda o tamanho e o X esconde.
            </p>
            <button type="button" className="btn-ghost min-h-11 shrink-0 text-xs"
              aria-expanded={catalogOpen} aria-controls="hoje-catalogo"
              onClick={() => setCatalogOpen((v) => !v)}>
              {catalogOpen ? "Fechar catálogo" : "Mostrar/esconder cards"}
            </button>
            <button type="button" className="btn-ghost min-h-11 shrink-0 text-xs"
              aria-live="polite"
              onClick={() => {
                if (!confirmRestore) { setConfirmRestore(true); return; }
                setConfirmRestore(false);
                update((d) => { d.settings.widgets = normalizeWidgets(null); }, "Layout restaurado");
              }}>
              {confirmRestore ? "Tem certeza? Restaurar" : "Restaurar layout"}
            </button>
            <button type="button" className="btn min-h-11 shrink-0 text-xs" onClick={exitEditing}>
               Concluir personalização
            </button>
          </div>
          {catalogOpen && (
            <ul id="hoje-catalogo" aria-label="Mostrar ou esconder cards"
              className="mt-3 grid grid-cols-1 gap-2 pb-1 sm:grid-cols-2 xl:grid-cols-3">
              {WIDGET_CATALOG.map((meta) => {
                const active = layout.some((w) => w.id === meta.id);
                const off = moduleOff(meta.id);
                const status = off ? "Desligado em Ajustes → Áreas do app"
                  : meta.id === "agua-humor" && !waterEnabled
                    ? "Ative o contador em Hábitos → Novo hábito → Beber água"
                    : meta.id === "agua-humor"
                      ? "Com este card, a água sai do card Hábitos"
                      : active && isEmptyWidget(meta.id)
                        ? "Ainda sem dados" : meta.hint;
                return (
                  <li key={meta.id} title={status}
                    className="item item-soft flex min-w-0 items-center gap-2 px-3 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{meta.label}</span>
                      <span className="block text-[13px] leading-snug text-[var(--muted)]">{status}</span>
                    </span>
                    <button className={`${active ? "btn-ghost" : "btn"} min-h-11 shrink-0 text-xs`}
                      aria-pressed={active} disabled={off}
                      aria-label={active ? `Esconder card ${meta.label}` : `Mostrar card ${meta.label}`}
                      onClick={() => setLayout(toggleWidget(layout, meta.id))}>
                      {active ? "Esconder" : "Mostrar"}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <div ref={gridRef} data-edit-keep data-editing={editing || undefined}
        className="hoje-grid"
        aria-label={editing ? "Cards da Hoje em modo edição" : "Cards da Hoje"}
        onContextMenu={(e) => { if (editing || pressRef.current) e.preventDefault(); }}
        onClickCapture={(e) => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            e.preventDefault();
            e.stopPropagation();
          }
        }}>
        {(() => {
          const byId = new Map(visible.map((w) => [w.id, w]));
          const order = drag?.order ?? renderedIds;
          const inteiraNoCelular = (id: WidgetId) =>
            id === "humor-semana" || id === "calendario-mini" || id === "mes-humor";
          const spans = order.map((id) => { const w = byId.get(id); if (!w) return null; const sp = spanOf(w); return inteiraNoCelular(id) ? { ...sp, w: 2 as const } : sp; });
          const unpaired = new Set<string>();
          for (let i = 0; i < order.length; i++) {
            if (spans[i]?.w !== 1) continue;
            if (spans[i + 1]?.w === 1) { i++; continue; }
            unpaired.add(order[i]);
          }
          return order.map((id) => {
            const widget = byId.get(id);
            if (!widget) return null;
            const span: Span = spanOf(widget);
            const node = renderWidget(id, span);
            if (node == null) return null;
            const label = labelOf(id);
            const dragging = drag?.id === id;
            return (
              <div key={id}
                data-widget-cell data-widget-id={id} data-h={span.h}
                className={`widget-cell ${span.w === 2 ? "col-span-2" : inteiraNoCelular(id) || unpaired.has(id) ? "col-span-2 min-[1280px]:col-span-1" : ""} ${span.h === 2 && id !== "humor-semana" ? "row-span-2" : ""} ${id === "humor-semana" ? "self-start !min-h-0" : ""}`}
                tabIndex={editing ? 0 : undefined}
                role={editing ? "group" : undefined}
                aria-label={editing
                  ? `Card ${label}, tamanho ${widgetSpanLabel(span.w, span.h)}. Setas movem, Shift+setas redimensiona, Delete esconde.`
                  : undefined}
                onPointerDown={(e) => onCellPointerDown(e, widget)}
                onKeyDown={(e) => onCellKeyDown(e, widget)}>
                {editing && !dragging && (
                  <>
                    <button type="button" className="widget-remove"
                      aria-label={`Esconder card ${label}`}
                      title={`Esconder ${label}`}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        (e.currentTarget as HTMLElement).focus({ preventScroll: true });
                      }}
                      onClick={() => {
                        const i = renderedIds.indexOf(id);
                        const nextId = renderedIds[i + 1] ?? renderedIds[i - 1];
                        setLayout(toggleWidget(layout, id));
                        setAnnounce(`Card ${label} escondido. Mostre de novo no catálogo.`);
                        if (nextId) focusWidget(nextId);
                      }}>
                      <span><X size={15} aria-hidden /></span>
                    </button>
                    <span className="widget-size-note" aria-hidden>
                      {widgetSpanLabel(span.w, span.h)}
                    </span>
                    <button type="button" className="widget-handle"
                      aria-label={`Redimensionar card ${label} (agora ${widgetSpanLabel(span.w, span.h)}). Arraste, ou setas e Shift+setas redimensionam, Delete esconde.`}
                      title="Arraste para redimensionar"
                      onPointerDown={(e) => startResize(e, widget)}>
                      <span><ArrowDownRight size={15} aria-hidden /></span>
                    </button>
                  </>
                )}
                {dragging ? (
                  <div className="widget-placeholder" aria-hidden>{label}</div>
                ) : (
                  <div className="widget-cell-content" inert={editing || undefined}>
                    {node}
                  </div>
                )}
              </div>
            );
          });
        })()}
      </div>
      {/* fantasma é cópia do HTML: botões sem foco no arrasto */}
      {drag && (
        <div ref={ghostRef} className="widget-ghost" style={{ width: drag.width }} aria-hidden inert />
      )}
      <p className="sr-only" aria-live="polite">{announce}</p>
      {renderedIds.length === 0 && (
        <section className="card"><Empty
          text={visible.length === 0
            ? "Nenhum card na tela. Toque no lápis pra mostrar."
            : "Nada por aqui ainda. Os cards aparecem sozinhos quando tiver algo neles."}
          icon={Sparkle} accent="pink" /></section>
      )}

      {checkinOpen && <HumorDaySheet date={today} onClose={() => setCheckinOpen(false)} />}
      {daySheet && <DaySheet date={daySheet} onClose={() => setDaySheet(null)} onNavigate={onNavigate} />}
    </div>
  );
}
