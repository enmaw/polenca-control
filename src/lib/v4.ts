import { addDays, addMonths, daysInMonth, monthOf, parseDate } from "./dates";
import { billsForMonth, spendingByCategory } from "./stats";
import type {
  AppData, CategoryBudget, Project,
  WidgetId, WidgetLayoutItem, WidgetSize, WidgetSpan,
} from "./types";

export const WIDGET_CATALOG: { id: WidgetId; label: string; hint: string; defaultSize: WidgetSize }[] = [
  { id: "calendario-mini", label: "Agenda", hint: "Semana e próximos compromissos", defaultSize: "pequeno" },
  { id: "tarefas-hoje", label: "Tarefas", hint: "Fixadas pra hoje primeiro e foco no rodapé", defaultSize: "largo" },
  { id: "habitos", label: "Hábitos", hint: "Círculos do dia para marcar num toque", defaultSize: "largo" },
  { id: "financas", label: "Gastos do mês", hint: "Total, barra do orçamento e maiores categorias", defaultSize: "pequeno" },
  { id: "humor-semana", label: "Humor da semana", hint: "7 bolinhas, média e sono", defaultSize: "pequeno" },
  { id: "metas-mes", label: "Metas do mês", hint: "Progresso e ritmo das metas do mês", defaultSize: "pequeno" },
  { id: "projetos", label: "Projetos", hint: "Ativos, progresso e próxima ação", defaultSize: "pequeno" },
  { id: "estudos", label: "Foco", hint: "Sessões e minutos de estudo", defaultSize: "pequeno" },
  { id: "notas", label: "Notas", hint: "Fixadas e recentes", defaultSize: "pequeno" },
  { id: "score", label: "Pontos do dia", hint: "Frase do dia e carimbos do que foi feito", defaultSize: "largo" },
  { id: "lembretes", label: "Lembretes", hint: "Contas, provas e sequências", defaultSize: "pequeno" },
  { id: "agua-humor", label: "Água", hint: "Copos de hoje", defaultSize: "pequeno" },
  { id: "mes-humor", label: "Humor do mês", hint: "Bolinhas do mês inteiro", defaultSize: "pequeno" },
];

export function widgetItem(id: WidgetId, w: WidgetSpan, h: WidgetSpan): WidgetLayoutItem {
  return { id, size: w === 2 ? "largo" : "pequeno", w, h };
}

export const DEFAULT_WIDGETS: WidgetLayoutItem[] = [
  widgetItem("calendario-mini", 2, 1),
  widgetItem("tarefas-hoje", 2, 1),
  widgetItem("habitos", 2, 1),
  widgetItem("financas", 1, 1),
  widgetItem("humor-semana", 1, 1),
  widgetItem("metas-mes", 1, 1),
  widgetItem("projetos", 1, 1),
  widgetItem("estudos", 1, 1),
  widgetItem("notas", 1, 1),
];

const WIDGET_ALIASES: Record<string, WidgetId> = {
  agua: "agua-humor",
  "humor-sono": "humor-semana",
  pomodoro: "tarefas-hoje",
  "foco-top3": "tarefas-hoje",
};

const WIDGET_IDS = new Set(WIDGET_CATALOG.map((w) => w.id));

export function clampSpan(value: unknown, fallback: WidgetSpan = 1): WidgetSpan {
  return value === 2 ? 2 : value === 1 ? 1 : fallback;
}

export function normalizeWidgets(raw: unknown): WidgetLayoutItem[] {
  if (!Array.isArray(raw)) return structuredClone(DEFAULT_WIDGETS);
  const seen = new Set<WidgetId>();
  const out: WidgetLayoutItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rawId = (item as { id?: unknown }).id as string;
    const id = (WIDGET_ALIASES[rawId] ?? rawId) as WidgetId;
    if (!WIDGET_IDS.has(id) || seen.has(id)) continue;
    seen.add(id);
    const rec = item as { size?: unknown; w?: unknown; h?: unknown };
    const w = clampSpan(rec.w, rec.size === "largo" ? 2 : 1);
    const h = clampSpan(rec.h, 1);
    out.push(widgetItem(id, w, h));
  }
  return out;
}

export function applyVisibleOrder(
  layout: WidgetLayoutItem[],
  visibleIds: ReadonlySet<WidgetId>,
  visibleOrder: WidgetId[],
): WidgetLayoutItem[] {
  const byId = new Map(layout.map((w) => [w.id, w]));
  const queue = visibleOrder.filter((id) => byId.has(id));
  let qi = 0;
  return layout.map((w) => (visibleIds.has(w.id) && qi < queue.length ? byId.get(queue[qi++])! : w));
}

export function toggleWidget(layout: WidgetLayoutItem[], id: WidgetId): WidgetLayoutItem[] {
  if (layout.some((w) => w.id === id)) return layout.filter((w) => w.id !== id);
  const meta = WIDGET_CATALOG.find((w) => w.id === id);
  return [...layout, widgetItem(id, meta?.defaultSize === "largo" ? 2 : 1, 1)];
}

function clampSpanValue(value: number): WidgetSpan {
  return Math.max(1, Math.min(2, Math.round(value))) as WidgetSpan;
}

export function setWidgetSpan(
  layout: WidgetLayoutItem[], id: WidgetId, w: number, h: number,
): WidgetLayoutItem[] {
  return layout.map((item) =>
    item.id === id ? widgetItem(id, clampSpanValue(w), clampSpanValue(h)) : item);
}

export function snapSpan(start: WidgetSpan, deltaPx: number, cellPx: number): WidgetSpan {
  if (!Number.isFinite(deltaPx) || cellPx <= 0) return start;
  // Arredonda simétrico: Math.round(-0.5) é 0 em JS e encolher exigiria arrastar
  // mais que crescer
  const steps = Math.sign(deltaPx) * Math.round(Math.abs(deltaPx) / cellPx);
  return clampSpanValue(start + steps);
}

export function widgetSpanLabel(w: WidgetSpan, h: WidgetSpan): string {
  if (w === 2 && h === 2) return "grande";
  if (w === 2) return "largo";
  if (h === 2) return "alto";
  return "pequeno";
}

export type WidgetKeyboardAction =
  | { type: "move"; to: number }
  | { type: "resize"; w: WidgetSpan; h: WidgetSpan }
  | { type: "remove" }
  | { type: "none" };

export function widgetKeyboardAction(input: {
  key: string;
  shiftKey: boolean;
  onHandle: boolean;
  w: WidgetSpan;
  h: WidgetSpan;
  index: number;
  count: number;
  cols: number;
}): { action: WidgetKeyboardAction; handled: boolean } {
  const { key, shiftKey, onHandle, w, h, index, count, cols } = input;
  if (key === "Delete" || key === "Backspace") {
    return { action: { type: "remove" }, handled: true };
  }
  const horizontal = key === "ArrowLeft" || key === "ArrowRight";
  const vertical = key === "ArrowUp" || key === "ArrowDown";
  if (!horizontal && !vertical) return { action: { type: "none" }, handled: false };
  const grow = key === "ArrowRight" || key === "ArrowDown";
  if (onHandle || shiftKey) {
    const nextW = (horizontal ? (grow ? 2 : 1) : w) as WidgetSpan;
    const nextH = (vertical ? (grow ? 2 : 1) : h) as WidgetSpan;
    return {
      action: nextW === w && nextH === h
        ? { type: "none" }
        : { type: "resize", w: nextW, h: nextH },
      handled: true,
    };
  }
  const delta = horizontal ? (grow ? 1 : -1) : (grow ? cols : -cols);
  const to = Math.max(0, Math.min(count - 1, index + delta));
  return {
    action: to === index ? { type: "none" } : { type: "move", to },
    handled: true,
  };
}

export function projectTaskProgress(data: AppData, projectId: string): { done: number; total: number; ratio: number | null } {
  const tasks = data.tasks.filter((t) => t.projectId === projectId);
  const done = tasks.filter((t) => t.done).length;
  return { done, total: tasks.length, ratio: tasks.length ? done / tasks.length : null };
}

export function projectEffectiveProgress(data: AppData, project: Project): number {
  const derived = projectTaskProgress(data, project.id).ratio;
  if (project.status === "concluido") return 100;
  const raw = derived == null ? project.progress : derived * 100;
  return Number.isFinite(raw) ? Math.max(0, Math.min(100, Math.round(raw))) : 0;
}

export type CalendarKind = "evento" | "tarefa" | "conta" | "estudo" | "meta" | "projeto" | "divida";
export interface CalendarEntry {
  id: string; date: string; time: string | null; title: string;
  kind: CalendarKind; detail: string; done?: boolean;
}

function expandEventDates(date: string, recurrence: string, from: string, to: string): string[] {
  if (recurrence === "nenhuma") return date >= from && date <= to ? [date] : [];
  const out: string[] = [];
  let current = date;
  let guard = 0;
  const anchorDay = parseDate(date).getDate();
  // série antiga pula direto pra perto da janela: andar semana a
  // semana desde o começo fazia o compromisso sumir depois de anos
  if (current < from) {
    if (recurrence === "semanal") {
      const weeks = Math.floor(
        (parseDate(from).getTime() - parseDate(current).getTime()) / (7 * 86400000),
      );
      if (weeks > 0) current = addDays(current, weeks * 7);
    } else {
      const before = addMonths(monthOf(from), -1);
      if (before > monthOf(date)) {
        const day = Math.min(anchorDay, daysInMonth(before));
        current = `${before}-${String(day).padStart(2, "0")}`;
      }
    }
  }
  while (current <= to && guard++ < 400) {
    if (current >= from) out.push(current);
    if (recurrence === "semanal") current = addDays(current, 7);
    else {
      const targetMonth = addMonths(monthOf(current), 1);
      const day = Math.min(anchorDay, daysInMonth(targetMonth));
      current = `${targetMonth}-${String(day).padStart(2, "0")}`;
    }
  }
  return out;
}

export function calendarEntries(data: AppData, from: string, to: string): CalendarEntry[] {
  const out: CalendarEntry[] = [];
  const inRange = (d: string | null): d is string => !!d && d >= from && d <= to;

  for (const e of data.events) {
    for (const date of expandEventDates(e.date, e.recurrence ?? "nenhuma", from, to)) {
      out.push({ id: `evento-${e.id}-${date}`, date, time: e.time, title: e.title, kind: "evento", detail: e.recurrence !== "nenhuma" ? "compromisso recorrente" : "compromisso" });
    }
  }
  for (const t of data.tasks) {
    if (inRange(t.dueDate)) {
      const project = data.projects.find((p) => p.id === t.projectId);
      out.push({ id: `tarefa-${t.id}`, date: t.dueDate, time: t.dueTime, title: t.title, kind: "tarefa", detail: project ? `tarefa · ${project.name}` : "tarefa", done: t.done });
    }
  }
  const months = new Set<string>();
  let cursor = monthOf(from);
  while (cursor <= monthOf(to)) { months.add(cursor); cursor = addMonths(cursor, 1); }
  for (const month of months) {
    for (const b of billsForMonth(data, month)) {
      if (inRange(b.dueDate)) out.push({
        id: `conta-${b.billId}-${month}`, date: b.dueDate, time: null,
        title: b.name, kind: "conta",
        detail: b.direction === "entrada" ? "entrada prevista" : "conta a pagar", done: b.paid,
      });
    }
  }
  for (const item of data.studyItems) {
    if (inRange(item.date)) {
      const subject = data.subjects.find((s) => s.id === item.subjectId);
      out.push({ id: `estudo-${item.id}`, date: item.date, time: item.time, title: item.title, kind: "estudo", detail: `${item.kind}${subject ? ` · ${subject.name}` : ""}`, done: item.done });
    }
  }
  for (const g of data.goals) {
    if (!g.archivedAt && inRange(g.deadline)) out.push({ id: `meta-${g.id}`, date: g.deadline, time: null, title: g.title, kind: "meta", detail: "prazo da meta" });
  }
  for (const p of data.projects) {
    if (p.status !== "concluido" && inRange(p.deadline)) out.push({ id: `projeto-${p.id}`, date: p.deadline, time: null, title: p.name, kind: "projeto", detail: "prazo do projeto" });
  }
  return out.sort((a, b) => `${a.date}${a.time ?? "99:99"}${a.title}`.localeCompare(`${b.date}${b.time ?? "99:99"}${b.title}`));
}

export interface CategoryBudgetStatus extends CategoryBudget {
  spentCents: number; ratio: number; over: boolean; near: boolean;
}

export function categoryBudgetStatuses(data: AppData, month: string): CategoryBudgetStatus[] {
  const spent = new Map(spendingByCategory(data, month).map((c) => [c.category, c.cents]));
  return data.categoryBudgets.map((b) => {
    const spentCents = spent.get(b.category) ?? 0;
    const ratio = b.limitCents > 0 ? spentCents / b.limitCents : 0;
    return { ...b, spentCents, ratio, over: ratio > 1, near: ratio >= 0.8 && ratio <= 1 };
  }).sort((a, b) => b.ratio - a.ratio);
}
