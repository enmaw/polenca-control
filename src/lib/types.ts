import { migrateCategory } from "./finance-categories";
import { backfillNoteProjectLinks } from "./notes-v20";

export {
  CATEGORIES,
  CATEGORY_ICON_KEYS,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  LEGACY_CATEGORIES,
  LEGACY_CATEGORY_MAP,
  SUBCATEGORY_ICON_KEYS,
  categoriesForKind,
  defaultCategoryForKind,
  iconKeyForCategory,
  isExpenseCategory,
  isIncomeCategory,
  migrateCategory,
  type ExpenseCategory,
  type FinanceCategory,
  type FinanceIconKey,
  type FinanceKind,
  type IncomeCategory,
  type LegacyCategory,
} from "./finance-categories";

export type Priority = "alta" | "media" | "baixa";
export type Recurrence = "nenhuma" | "diaria" | "semanal" | "mensal";
export type TaskList = "geral" | "casa" | "compras";

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  done: boolean;
  priority: Priority;
  dueDate: string | null;
  dueTime: string | null;
  pinned: boolean;
  list: TaskList;
  recurrence: Recurrence;
  completedAt: string | null;
  createdAt: string;
  subtasks: Subtask[];
  notes: string;
  sortOrder: number;
  snoozed: boolean;
  projectId: string | null;
  tags: string[];
}

export type HabitKind = "positivo" | "negativo";

export interface Habit {
  id: string;
  name: string;
  icon: string;
  color: string;
  createdAt: string;
  kind: HabitKind;
  targetPerWeek: number;
}

export interface HabitLog {
  id: string;
  habitId: string;
  date: string;
}

export type EventRecurrence = "nenhuma" | "semanal" | "mensal";

export interface EventItem {
  id: string;
  title: string;
  date: string;
  time: string | null;
  createdAt: string;
  recurrence: EventRecurrence;
}

export type TxKind = "gasto" | "entrada";

export interface Transaction {
  id: string;
  kind: TxKind;
  description: string;
  category: string;
  amountCents: number;
  date: string;
  createdAt: string;
  cardId?: string | null;
  subcategory?: string | null;
}

export type BillKind = "fixa" | "assinatura" | "parcela";

export interface Bill {
  id: string;
  name: string;
  category: string;
  amountCents: number;
  dueDay: number;
  active: boolean;
  createdAt: string;
  kind: BillKind;
  direction: TxKind;
  startMonth: string | null;
  installmentsTotal: number | null;
  cardId: string | null;
}

export interface CreditCard {
  id: string;
  name: string;
  closingDay: number;
  dueDay: number;
  createdAt: string;
}

export interface FocusLog {
  id: string;
  date: string;
  minutes: number;
  taskId: string | null;
  subjectId: string | null;
  goal?: string | null;
  studyItemId?: string | null;
  createdAt: string;
}

export interface BillPayment {
  id: string;
  billId: string;
  month: string;
  paidAt: string;
}

export interface Checkin {
  id: string;
  date: string;
  mood: number | null;
  sleepHours: number | null;
  sleepQuality: number | null;
  energy: number | null;
  diary: string;
}

export type GoalSource = "manual" | "habito" | "tarefas" | "economia" | "paginas" | "agua";

export interface Goal {
  id: string;
  title: string;
  source: GoalSource;
  habitId: string | null;
  target: number;
  current: number;
  month: string;
  createdAt: string;
  deadline: string | null;
  archivedAt: string | null;
  pillar: GoalPillar | null;
  projectId: string | null;
}

export type GoalPillar =
  | "saude" | "financas" | "estudos" | "relacionamentos" | "carreira" | "pessoal";

export const GOAL_PILLARS: { id: GoalPillar; label: string }[] = [
  { id: "saude", label: "Saúde" },
  { id: "financas", label: "Finanças" },
  { id: "estudos", label: "Estudos" },
  { id: "relacionamentos", label: "Relacionamentos" },
  { id: "carreira", label: "Carreira" },
  { id: "pessoal", label: "Pessoal" },
];

export interface WaterLog {
  id: string;
  date: string;
  cups: number;
}

export interface Reading {
  title: string;
  author: string;
  totalPages: number;
  currentPage: number;
}

export type ProjectStatus = "ideia" | "em-andamento" | "pausado" | "concluido";
export interface Project {
  id: string; name: string; description: string; status: ProjectStatus;
  progress: number; deadline: string | null; color: string; icon: string;
  createdAt: string; updatedAt: string;
}
export interface Note {
  id: string; title: string; body: string; pinned: boolean; tags: string[];
  createdAt: string; updatedAt: string;
  // sync só envia quando preenchida (ou null explícito ao desarquivar)
  archivedAt?: string | null;
  projectId?: string | null;
  subjectId?: string | null;
}
export type SubjectStatus = "em-andamento" | "pausado" | "concluido";
export interface Subject {
  id: string; name: string; color: string; status: SubjectStatus;
  description: string; createdAt: string;
}
export type StudyItemKind = "atividade" | "prova" | "entrega" | "aula";
export interface StudyItem {
  id: string; subjectId: string; title: string; kind: StudyItemKind;
  date: string | null; time: string | null; done: boolean; notes: string;
  createdAt: string;
  plannedMinutes?: number | null;
}
export type TopicState = "a-estudar" | "estudando" | "dominado";
export interface StudyTopic {
  id: string; subjectId: string; title: string; state: TopicState; createdAt: string;
}
export interface Certificate {
  id: string; name: string; issuer: string; date: string | null;
  subjectId: string | null; createdAt: string;
}
export type DebtDirection = "devo" | "me-devem";
export interface Debt {
  id: string; person: string; direction: DebtDirection; amountCents: number;
  paidCents: number; dueDate: string | null; settled: boolean; notes: string;
  createdAt: string;
}
export interface CategoryBudget {
  id: string; category: string; limitCents: number; createdAt: string;
}
export type WidgetId =
  | "score" | "lembretes" | "foco-top3"
  | "tarefas-hoje" | "habitos" | "agua-humor" | "financas"
  | "calendario-mini" | "projetos" | "metas-mes" | "mes-humor"
  | "estudos" | "notas" | "humor-semana";
export type WidgetSize = "pequeno" | "largo";
// `size` continua gravado (derivado de w) para layout/cliente antigo não quebrar; a
// vale o w/h
export type WidgetSpan = 1 | 2;
export interface WidgetLayoutItem {
  id: WidgetId;
  size: WidgetSize;
  w: WidgetSpan;
  h: WidgetSpan;
}

export interface Modules {
  leitura: boolean;
  casa: boolean;
  revisao: boolean;
  humor: boolean;
  financas: boolean;
  projetos: boolean;
  notas: boolean;
  calendario: boolean;
  estudos: boolean;
}

export interface ArchivedDaySummary {
  date: string;
  mood: number | null;
  spentCents: number;
  incomeCents: number;
  habitsDone: number;
  habitsTotal: number;
  tasksDone: number;
  tasksOpen: number;
  focusMinutes: number;
}

export interface Settings {
  name: string;
  waterGoal: number;
  monthlyBudgetCents: number;
  modules: Modules;
  widgets: WidgetLayoutItem[] | null;
  onboardingDone?: boolean;
  financeRules?: { term: string; category?: string; kind?: TxKind }[];
  // contador de água opt-in: true/false explícito vence; ausente = legado
  waterEnabled?: boolean;
  dayRoutine?: {
    wakeTime?: string;
    sleepTime?: string;
    morningReminder?: boolean;
  };
  eveningClose?: {
    enabled?: boolean;
    time?: string;
    lastClosedDate?: string;
    autoClosedThrough?: string;
    summaries?: Record<string, ArchivedDaySummary>;
  };
  recurringSnoozed?: Record<string, string>;
}

export interface WeeklyNote {
  id: string;
  weekStart: string;
  note: string;
  focus: string;
  habitIds: string[];
}

export interface AppData {
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  events: EventItem[];
  transactions: Transaction[];
  bills: Bill[];
  billPayments: BillPayment[];
  checkins: Checkin[];
  goals: Goal[];
  water: WaterLog[];
  reading: Reading | null;
  settings: Settings;
  weeklyNotes: WeeklyNote[];
  focusLogs: FocusLog[];
  cards: CreditCard[];
  projects: Project[];
  notes: Note[];
  subjects: Subject[];
  studyItems: StudyItem[];
  studyTopics: StudyTopic[];
  certificates: Certificate[];
  debts: Debt[];
  categoryBudgets: CategoryBudget[];
}

export const defaultSettings: Settings = {
  name: "pen",
  waterGoal: 8,
  monthlyBudgetCents: 0,
  modules: { leitura: true, casa: true, revisao: true, humor: true, financas: true, projetos: true, notas: true, calendario: true, estudos: true },
  widgets: null,
};

export function emptyData(): AppData {
  return {
    tasks: [],
    habits: [],
    habitLogs: [],
    events: [],
    transactions: [],
    bills: [],
    billPayments: [],
    checkins: [],
    goals: [],
    water: [],
    reading: null,
    settings: { ...defaultSettings, modules: { ...defaultSettings.modules } },
    weeklyNotes: [],
    focusLogs: [],
    cards: [],
    projects: [], notes: [], subjects: [], studyItems: [], studyTopics: [],
    certificates: [], debts: [], categoryBudgets: [],
  };
}

const isDay = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  const last = [31, y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28,
    31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  return m >= 1 && m <= 12 && d >= 1 && d <= last;
};
const isMonth = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const cleanCount = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;

export function cleanEveningClose(raw: unknown): Settings["eveningClose"] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const summaries: Record<string, ArchivedDaySummary> = {};
  if (r.summaries && typeof r.summaries === "object" && !Array.isArray(r.summaries)) {
    for (const [date, value] of Object.entries(r.summaries as Record<string, unknown>)) {
      if (!isDay(date) || !value || typeof value !== "object" || Array.isArray(value)) continue;
      const s = value as Record<string, unknown>;
      summaries[date] = {
        date,
        mood: typeof s.mood === "number" && s.mood >= 1 && s.mood <= 5 ? s.mood : null,
        spentCents: cleanCount(s.spentCents),
        incomeCents: cleanCount(s.incomeCents),
        habitsDone: cleanCount(s.habitsDone),
        habitsTotal: cleanCount(s.habitsTotal),
        tasksDone: cleanCount(s.tasksDone),
        tasksOpen: cleanCount(s.tasksOpen),
        focusMinutes: cleanCount(s.focusMinutes),
      };
    }
  }
  const clean: NonNullable<Settings["eveningClose"]> = {
    enabled: typeof r.enabled === "boolean" ? r.enabled : undefined,
    time: typeof r.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)
      ? r.time
      : undefined,
    lastClosedDate: isDay(r.lastClosedDate) ? r.lastClosedDate : undefined,
    autoClosedThrough: isDay(r.autoClosedThrough) ? r.autoClosedThrough : undefined,
    summaries: Object.keys(summaries).length ? summaries : undefined,
  };
  return Object.values(clean).some((v) => v !== undefined) ? clean : undefined;
}

// cor vai direto pro style: só hex de 6 dígitos passa, o resto (url(),
// expression, lixo vindo do banco/cache) cai no pastel padrão
const safeColor = (raw: unknown): string =>
  typeof raw === "string" && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : "#f5a26b";

  // dado adulterado coage pro padrão, não quebra tela/sync
type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null;
const extras = (r: Rec): Rec => {
  const out: Rec = {};
  for (const [k, v] of Object.entries(r)) {
    if (k !== "__proto__" && k !== "constructor" && k !== "prototype") out[k] = v;
  }
  return out;
};
const list = (v: unknown): Rec[] =>
  (Array.isArray(v) ? v : []).map(rec).filter((r): r is Rec => r !== null);
const str = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v
    : typeof v === "number" && Number.isFinite(v) ? String(v)
    : typeof v === "boolean" ? String(v)
    : fallback;
const strOrNull = (v: unknown): string | null =>
  typeof v === "string" && v ? v : null;
const bool = (v: unknown): boolean => v === true;
const num = (v: unknown, fallback: number): number => {
  const n = typeof v === "number" ? v
    : typeof v === "string" && v.trim() ? Number(v)
    : Number.NaN;
  return Number.isFinite(n) ? n : fallback;
};
const intIn = (v: unknown, min: number, max: number, fallback: number): number =>
  Math.min(max, Math.max(min, Math.round(num(v, fallback))));
const cents = (v: unknown): number => intIn(v, 0, 2147483647, 0);
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  options.includes(v as T) ? (v as T) : fallback;
const dayOrNull = (v: unknown): string | null => (isDay(v) ? v : null);
const timeOrNull = (v: unknown): string | null =>
  typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null;
const idOf = (r: Rec): string | null =>
  typeof r.id === "string" && r.id ? r.id : null;
const tagsOf = (v: unknown): string[] => [
  ...new Set(
    (Array.isArray(v) ? v : []).filter(
      (t): t is string => typeof t === "string" && t.length <= 200,
    ),
  ),
].slice(0, 100);
const iconOf = (v: unknown, fallback: string): string =>
  typeof v === "string" && /^[a-z0-9_-]{1,40}$/.test(v) ? v : fallback;

function cleanDayRoutine(raw: unknown): Settings["dayRoutine"] {
  const r = rec(raw);
  if (!r) return undefined;
  const routine = {
    wakeTime: timeOrNull(r.wakeTime) ?? undefined,
    sleepTime: timeOrNull(r.sleepTime) ?? undefined,
    morningReminder: typeof r.morningReminder === "boolean" ? r.morningReminder : undefined,
  };
  return routine.wakeTime || routine.sleepTime ||
    typeof routine.morningReminder === "boolean"
    ? routine
    : undefined;
}

export function normalizeData(parsed: Partial<AppData> | null | undefined): AppData {
  const base = emptyData();
  if (!parsed || typeof parsed !== "object") return base;
  const raw = parsed as Rec;
  const rawSettings = rec(raw.settings) ?? {};
  const rawModules = rec(rawSettings.modules) ?? {};
  const modules: Rec = {};
  for (const [k, v] of Object.entries(rawModules)) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    if (k === "readingNoteMigrated" ? v === true : typeof v === "boolean") {
      modules[k] = v;
    }
  }
  for (const k of Object.keys(base.settings.modules) as (keyof Modules)[]) {
    if (typeof modules[k] !== "boolean") modules[k] = base.settings.modules[k];
  }
  const rulesByTerm = new Map<string, { term: string; category?: string; kind?: TxKind }>();
  for (const rule of list(rawSettings.financeRules)) {
    const term = typeof rule.term === "string" ? rule.term.trim() : "";
    if (term.length < 2 || term.length > 200) continue;
    const kind = rule.kind === "gasto" || rule.kind === "entrada" ? rule.kind : undefined;
    const category = typeof rule.category === "string" && rule.category
      ? migrateCategory(rule.category, kind ?? null, term)
      : undefined;
    rulesByTerm.delete(term);
    rulesByTerm.set(term, { term, category, kind });
  }
  const rawReading = rec(raw.reading);
  const merged: AppData = {
    tasks: list(raw.tasks).flatMap((t) => {
      const id = idOf(t);
      if (!id) return [];
      return [{
        ...extras(t), id, title: str(t.title), done: bool(t.done),
        priority: oneOf(t.priority, ["alta", "media", "baixa"], "media"),
        dueDate: dayOrNull(t.dueDate), dueTime: timeOrNull(t.dueTime),
        pinned: bool(t.pinned),
        list: oneOf(t.list, ["geral", "casa", "compras"], "geral"),
        recurrence: oneOf(t.recurrence, ["nenhuma", "diaria", "semanal", "mensal"], "nenhuma"),
        completedAt: strOrNull(t.completedAt), createdAt: str(t.createdAt),
        subtasks: list(t.subtasks).slice(0, 1000).map((s, i) => ({
          ...extras(s),
          id: typeof s.id === "string" && s.id ? s.id : `sub-${i}`,
          title: str(s.title), done: bool(s.done),
        })),
        notes: str(t.notes), sortOrder: intIn(t.sortOrder, -1e9, 1e9, 0),
        snoozed: bool(t.snoozed), projectId: strOrNull(t.projectId),
        tags: tagsOf(t.tags),
      } as Task];
    }),
    habits: list(raw.habits).flatMap((h) => {
      const id = idOf(h);
      if (!id) return [];
      return [{
        ...extras(h), id, name: str(h.name), icon: iconOf(h.icon, "estrela"),
        color: safeColor(h.color), createdAt: str(h.createdAt),
        kind: oneOf(h.kind, ["positivo", "negativo"], "positivo"),
        targetPerWeek: intIn(h.targetPerWeek, 1, 7, 7),
      } as Habit];
    }),
    habitLogs: list(raw.habitLogs).flatMap((l) => {
      const id = idOf(l);
      if (!id || !strOrNull(l.habitId) || !isDay(l.date)) return [];
      return [{ ...extras(l), id, habitId: l.habitId as string, date: l.date } as HabitLog];
    }),
    events: list(raw.events).flatMap((e) => {
      const id = idOf(e);
      if (!id || !isDay(e.date)) return [];
      return [{
        ...extras(e), id, title: str(e.title), date: e.date,
        time: timeOrNull(e.time), createdAt: str(e.createdAt),
        recurrence: oneOf(e.recurrence, ["nenhuma", "semanal", "mensal"], "nenhuma"),
      } as EventItem];
    }),
    transactions: list(raw.transactions).flatMap((t) => {
      const id = idOf(t);
      if (!id || !isDay(t.date)) return [];
      const kind = oneOf(t.kind, ["gasto", "entrada"], "gasto");
      const description = str(t.description);
      return [{
        ...extras(t), id, kind, description,
        category: migrateCategory(str(t.category), kind, description),
        amountCents: cents(t.amountCents), date: t.date,
        createdAt: str(t.createdAt), cardId: strOrNull(t.cardId),
        subcategory: typeof t.subcategory === "string" ? t.subcategory : null,
      } as Transaction];
    }),
    bills: list(raw.bills).flatMap((b) => {
      const id = idOf(b);
      if (!id) return [];
      const direction = oneOf(b.direction, ["gasto", "entrada"], "gasto");
      const name = str(b.name);
      return [{
        ...extras(b), id, name,
        category: migrateCategory(str(b.category), direction, name),
        amountCents: cents(b.amountCents), dueDay: intIn(b.dueDay, 1, 31, 1),
        active: bool(b.active), createdAt: str(b.createdAt),
        kind: oneOf(b.kind, ["fixa", "assinatura", "parcela"], "fixa"),
        direction,
        startMonth: isMonth(b.startMonth) ? b.startMonth : null,
        installmentsTotal: num(b.installmentsTotal, 0) > 0
          ? intIn(b.installmentsTotal, 1, 600, 1)
          : null,
        cardId: strOrNull(b.cardId),
      } as Bill];
    }),
    billPayments: list(raw.billPayments).flatMap((p) => {
      const id = idOf(p);
      if (!id || !strOrNull(p.billId) || !isMonth(p.month)) return [];
      return [{
        ...extras(p), id, billId: p.billId as string, month: p.month,
        paidAt: str(p.paidAt),
      } as BillPayment];
    }),
    checkins: list(raw.checkins).flatMap((c) => {
      const id = idOf(c);
      if (!id || !isDay(c.date)) return [];
      const scale = (v: unknown) => {
        const n = num(v, Number.NaN);
        return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
      };
      const sleep = num(c.sleepHours, Number.NaN);
      return [{
        ...extras(c), id, date: c.date, mood: scale(c.mood),
        sleepHours: sleep > 0 && sleep <= 24 ? sleep : null,
        sleepQuality: scale(c.sleepQuality), energy: scale(c.energy),
        diary: str(c.diary),
      } as Checkin];
    }),
    goals: list(raw.goals).flatMap((g) => {
      const id = idOf(g);
      if (!id || !isMonth(g.month)) return [];
      const target = num(g.target, 1);
      return [{
        ...extras(g), id, title: str(g.title),
        source: oneOf(g.source,
          ["manual", "habito", "tarefas", "economia", "paginas", "agua"], "manual"),
        habitId: strOrNull(g.habitId),
        target: target > 0 ? Math.min(target, 1e12) : 1,
        current: Math.min(Math.max(num(g.current, 0), 0), 1e12),
        month: g.month, createdAt: str(g.createdAt),
        deadline: dayOrNull(g.deadline), archivedAt: strOrNull(g.archivedAt),
        pillar: oneOf(g.pillar,
          ["saude", "financas", "estudos", "relacionamentos", "carreira", "pessoal"],
          null as never) ?? null,
        projectId: strOrNull(g.projectId),
      } as Goal];
    }),
    water: list(raw.water).flatMap((w) => {
      const id = idOf(w);
      if (!id || !isDay(w.date)) return [];
      return [{ ...extras(w), id, date: w.date, cups: intIn(w.cups, 0, 100, 0) } as WaterLog];
    }),
    reading: rawReading
      ? {
          title: str(rawReading.title), author: str(rawReading.author),
          totalPages: intIn(rawReading.totalPages, 0, 1000000, 0),
          currentPage: intIn(rawReading.currentPage, 0, 1000000, 0),
        }
      : null,
    settings: {
      ...extras(rawSettings),
      name: str(rawSettings.name, base.settings.name),
      waterGoal: intIn(rawSettings.waterGoal, 1, 20, base.settings.waterGoal),
      monthlyBudgetCents: cents(rawSettings.monthlyBudgetCents),
      modules: modules as unknown as Modules,
      widgets: Array.isArray(rawSettings.widgets)
        ? (rawSettings.widgets.filter(
            (w) => rec(w) && typeof (w as Rec).id === "string",
          ) as WidgetLayoutItem[])
        : null,
      onboardingDone: typeof rawSettings.onboardingDone === "boolean"
        ? rawSettings.onboardingDone
        : undefined,
      financeRules: Array.isArray(rawSettings.financeRules)
        ? [...rulesByTerm.values()].slice(-200)
        : undefined,
      waterEnabled: typeof rawSettings.waterEnabled === "boolean"
        ? rawSettings.waterEnabled
        : undefined,
      dayRoutine: cleanDayRoutine(rawSettings.dayRoutine),
      eveningClose: cleanEveningClose(rawSettings.eveningClose),
      recurringSnoozed: (() => {
        const snoozed = rec(rawSettings.recurringSnoozed);
        if (!snoozed) return undefined;
        const clean: Record<string, string> = {};
        for (const [key, until] of Object.entries(snoozed)) {
          if (key !== "__proto__" && key !== "constructor" &&
            key !== "prototype" && isDay(until)) {
            clean[key] = until;
          }
        }
        return clean;
      })(),
    } as Settings,
    weeklyNotes: list(raw.weeklyNotes).flatMap((w) => {
      const id = idOf(w);
      if (!id || !isDay(w.weekStart)) return [];
      return [{
        ...extras(w), id, weekStart: w.weekStart, note: str(w.note),
        focus: str(w.focus), habitIds: tagsOf(w.habitIds),
      } as WeeklyNote];
    }),
    focusLogs: list(raw.focusLogs).flatMap((f) => {
      const id = idOf(f);
      if (!id || !isDay(f.date)) return [];
      return [{
        ...extras(f), id, date: f.date,
        minutes: intIn(f.minutes, 1, 10080, 1),
        taskId: strOrNull(f.taskId), subjectId: strOrNull(f.subjectId),
        goal: typeof f.goal === "string" && f.goal.trim() ? f.goal : null,
        studyItemId: strOrNull(f.studyItemId), createdAt: str(f.createdAt),
      } as FocusLog];
    }),
    cards: list(raw.cards).flatMap((c) => {
      const id = idOf(c);
      if (!id) return [];
      return [{
        ...extras(c), id, name: str(c.name),
        closingDay: intIn(c.closingDay, 1, 31, 1),
        dueDay: intIn(c.dueDay, 1, 31, 10), createdAt: str(c.createdAt),
      } as CreditCard];
    }),
    projects: list(raw.projects).flatMap((x) => {
      const id = idOf(x);
      if (!id) return [];
      return [{
        ...extras(x), id, name: str(x.name), description: str(x.description),
        status: oneOf(x.status,
          ["ideia", "em-andamento", "pausado", "concluido"], "ideia"),
        progress: intIn(x.progress, 0, 100, 0),
        deadline: dayOrNull(x.deadline), color: safeColor(x.color),
        icon: typeof x.icon === "string" && x.icon && x.icon.length <= 40
          ? x.icon
          : "pasta",
        createdAt: str(x.createdAt), updatedAt: str(x.updatedAt),
      } as Project];
    }),
    notes: list(raw.notes).flatMap((n) => {
      const id = idOf(n);
      if (!id) return [];
      return [{
        ...extras(n), id, title: str(n.title), body: str(n.body),
        pinned: bool(n.pinned), tags: tagsOf(n.tags),
        createdAt: str(n.createdAt), updatedAt: str(n.updatedAt),
        archivedAt: strOrNull(n.archivedAt),
        projectId: strOrNull(n.projectId), subjectId: strOrNull(n.subjectId),
      } as Note];
    }),
    subjects: list(raw.subjects).flatMap((x) => {
      const id = idOf(x);
      if (!id) return [];
      return [{
        ...extras(x), id, name: str(x.name), color: safeColor(x.color),
        status: oneOf(x.status, ["em-andamento", "pausado", "concluido"], "em-andamento"),
        description: str(x.description), createdAt: str(x.createdAt),
      } as Subject];
    }),
    studyItems: list(raw.studyItems).flatMap((i) => {
      const id = idOf(i);
      if (!id || !strOrNull(i.subjectId)) return [];
      return [{
        ...extras(i), id, subjectId: i.subjectId as string,
        title: str(i.title),
        kind: oneOf(i.kind, ["atividade", "prova", "entrega", "aula"], "atividade"),
        date: dayOrNull(i.date), time: timeOrNull(i.time),
        done: bool(i.done), notes: str(i.notes), createdAt: str(i.createdAt),
        plannedMinutes: num(i.plannedMinutes, 0) > 0
          ? intIn(i.plannedMinutes, 1, 10080, 1)
          : null,
      } as StudyItem];
    }),
    studyTopics: list(raw.studyTopics).flatMap((t) => {
      const id = idOf(t);
      if (!id || !strOrNull(t.subjectId)) return [];
      return [{
        ...extras(t), id, subjectId: t.subjectId as string,
        title: str(t.title),
        state: oneOf(t.state, ["a-estudar", "estudando", "dominado"], "a-estudar"),
        createdAt: str(t.createdAt),
      } as StudyTopic];
    }),
    certificates: list(raw.certificates).flatMap((c) => {
      const id = idOf(c);
      if (!id) return [];
      return [{
        ...extras(c), id, name: str(c.name), issuer: str(c.issuer),
        date: dayOrNull(c.date), subjectId: strOrNull(c.subjectId),
        createdAt: str(c.createdAt),
      } as Certificate];
    }),
    debts: list(raw.debts).flatMap((d) => {
      const id = idOf(d);
      if (!id) return [];
      return [{
        ...extras(d), id, person: str(d.person),
        direction: oneOf(d.direction, ["devo", "me-devem"], "devo"),
        amountCents: cents(d.amountCents), paidCents: cents(d.paidCents),
        dueDate: dayOrNull(d.dueDate), settled: bool(d.settled),
        notes: str(d.notes), createdAt: str(d.createdAt),
      } as Debt];
    }),
    // limites por categoria antiga migram (são limites de gasto); se dois
    // limites caírem na mesma categoria nova, os valores somam
    categoryBudgets: (() => {
      const byCategory = new Map<string, CategoryBudget>();
      for (const budget of list(raw.categoryBudgets)) {
        const id = idOf(budget);
        if (!id) continue;
        const category = migrateCategory(str(budget.category), "gasto");
        const limitCents = cents(budget.limitCents);
        const existing = byCategory.get(category);
        if (existing) {
          existing.limitCents = Math.min(existing.limitCents + limitCents, 2147483647);
        } else {
          byCategory.set(category, {
            ...extras(budget), id, category, limitCents,
            createdAt: str(budget.createdAt),
          } as CategoryBudget);
        }
      }
      return [...byCategory.values()];
    })(),
  };
  const migratedIds = migrateRecurringIds(merged);
  merged.transactions = migratedIds.transactions;
  merged.billPayments = migratedIds.billPayments;
  // livro atual vira Nota uma vez só: a marca fica mesmo se a nota
  // for apagada, senão ressuscitava a cada abertura
  const reading = merged.reading;
  const readingMigrated =
    (merged.settings.modules as { readingNoteMigrated?: unknown }).readingNoteMigrated === true;
  if (reading && reading.title.trim() && !readingMigrated) {
    const exists = merged.notes.some(
      (n) => n.tags.includes("leitura") && n.title.trim().toLowerCase() === reading.title.trim().toLowerCase(),
    );
    (merged.settings.modules as { readingNoteMigrated?: boolean }).readingNoteMigrated = true;
    if (!exists) {
      const now = new Date().toISOString();
      merged.notes.push({
        // id aleatorio: a PK e global, id derivado do titulo colidia
        // com a nota de outra conta lendo o mesmo livro e travava o sync
        id: uid(),
        title: reading.title,
        body: [
          reading.author ? `Autor(a): ${reading.author}` : "",
          reading.totalPages > 0
            ? `Progresso: página ${reading.currentPage} de ${reading.totalPages} (${Math.round((reading.currentPage / reading.totalPages) * 100)}%)`
            : `Progresso: página ${reading.currentPage}`,
        ].filter(Boolean).join("\n"),
        pinned: false,
        tags: ["leitura"],
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
        projectId: null,
        subjectId: null,
      });
    }
  }
  merged.notes = backfillNoteProjectLinks(merged.notes, merged.projects).notes;
  return merged;
}

export const HABIT_SUGGESTIONS: { name: string; icon: string; color: string }[] = [
  { name: "Beber água", icon: "gota", color: "#6cb8e8" },
  { name: "Ler 10 páginas", icon: "livro", color: "#f6c453" },
  { name: "Caminhar", icon: "caminhada", color: "#5ec8a5" },
  { name: "Treinar", icon: "haltere", color: "#f27d93" },
  { name: "Dormir cedo", icon: "dormir", color: "#a78bfa" },
  { name: "Sem celular de manhã", icon: "sol", color: "#f6c453" },
];

export function uid(): string {
  return crypto.randomUUID();
}

// uuid estável a partir de texto: ocorrência confirmada duas vezes
// não duplica e o banco aceita (id "rec-..." envenenava o sync)
export function deterministicUuid(seed: string): string {
  const hash = (s: string, h: number) => {
    let h1 = 0xdeadbeef ^ h;
    let h2 = 0x41c6ce57 ^ h;
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  };
  const hex = (hash(seed, 0) + hash(seed, 1)).slice(0, 32).split("");
  hex[12] = "5";
  hex[16] = "89ab"[parseInt(hex[16], 16) % 4];
  const h = hex.join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function migrateRecurringIds(
  data: Pick<AppData, "transactions" | "billPayments">,
): Pick<AppData, "transactions" | "billPayments"> {
  const dedupe = <T extends { id: string }>(
    items: T[],
    prefix: string,
    naturalKey?: (item: T) => string,
  ): T[] => {
    const byKey = new Map<string, { item: T; contaminated: boolean }>();
    const order: string[] = [];
    for (const item of items) {
      const contaminated = item.id.startsWith(prefix);
      const next = contaminated ? { ...item, id: deterministicUuid(item.id) } : item;
      const key = naturalKey ? naturalKey(next) : next.id;
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, { item: next, contaminated });
        order.push(key);
      } else if (existing.contaminated && !contaminated) {
        // a cópia já migrada/real vence a contaminada da mesma ocorrência
        byKey.set(key, { item: next, contaminated });
      }
    }
    return order.map((key) => byKey.get(key)!.item);
  };
  return {
    transactions: dedupe(data.transactions ?? [], "rec-"),
    billPayments: dedupe(
      data.billPayments ?? [],
      "pay-",
      (pay) => `${pay.billId}|${pay.month}`,
    ),
  };
}
