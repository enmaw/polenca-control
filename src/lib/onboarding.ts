import { upsertCheckin } from "./actions";
import { monthOf } from "./dates";
import { suggestHabitIcon } from "./habit-icon";
import { HABIT_SUGGESTIONS, uid, type AppData, type WidgetId } from "./types";
import { normalizeWidgets, widgetItem } from "./v4";

export type OrganizeArea =
  | "tarefas" | "habitos" | "financas" | "calendario" | "humor"
  | "projetos" | "notas" | "estudos" | "casa";

export const ORGANIZE_AREAS: { id: OrganizeArea; label: string; hint: string }[] = [
  { id: "tarefas", label: "Tarefas", hint: "o que fazer hoje e depois" },
  { id: "habitos", label: "Hábitos", hint: "rotina, sequências e água" },
  { id: "financas", label: "Finanças", hint: "gastos, contas e orçamento" },
  { id: "calendario", label: "Calendário", hint: "compromissos e o mês" },
  { id: "humor", label: "Humor", hint: "como você está, sono e diário" },
  { id: "projetos", label: "Projetos", hint: "ideias virando entrega" },
  { id: "notas", label: "Notas", hint: "ideias e textos soltos" },
  { id: "estudos", label: "Foco", hint: "sessões para estudar" },
  { id: "casa", label: "Casa & compras", hint: "lista da casa, dentro de Tarefas" },
];

export interface OnboardingChoices {
  name?: string;
  areas: OrganizeArea[];
  mood?: number | null;
  sleepHours?: number | null;
  habitNames: string[];
  goal: { title: string; target: number } | null;
  finance: {
    control: boolean;
    budgetCents: number;
    categoryBudgets?: { category: string; limitCents: number }[];
  };
  checkin: boolean;
  dayRoutine?: {
    wakeTime?: string;
    sleepTime?: string;
    morningReminder?: boolean;
  } | null;
  firstTask?: { title: string; dueDate: string | null } | null;
  firstEvent?: { title: string; date: string; time: string | null } | null;
}

/* Quantidade da meta como a pessoa digita: "1.000" é milhar pt-BR,
   "2,5" é decimal; letra/notação científica não vira número. */
export function parseGoalTarget(raw: string): number {
  const cleaned = raw.trim();
  if (!cleaned) return 0;
  let normalized: string;
  if (cleaned.includes(",")) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, "");
  } else {
    normalized = cleaned;
  }
  if (!/^\d+(\.\d+)?$/.test(normalized)) return 0;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : 0;
}

export const GOAL_SUGGESTIONS = [
  { title: "Ler 100 páginas", target: 100 },
  { title: "Economizar R$ 300", target: 300 },
  { title: "Treinar 12 vezes", target: 12 },
];

export function isEmptyAccount(data: AppData): boolean {
  return (
    data.tasks.length === 0 &&
    data.habits.length === 0 &&
    data.habitLogs.length === 0 &&
    data.goals.length === 0 &&
    data.transactions.length === 0 &&
    data.bills.length === 0 &&
    data.cards.length === 0 &&
    data.events.length === 0 &&
    data.notes.length === 0 &&
    data.projects.length === 0 &&
    data.subjects.length === 0 &&
    data.studyItems.length === 0 &&
    data.checkins.length === 0 &&
    data.water.length === 0 &&
    data.focusLogs.length === 0 &&
    data.categoryBudgets.length === 0 &&
    data.debts.length === 0 &&
    data.billPayments.length === 0 &&
    data.studyTopics.length === 0 &&
    data.certificates.length === 0 &&
    data.weeklyNotes.length === 0 &&
    !data.reading?.title.trim()
  );
}

export function shouldShowOnboarding(data: AppData): boolean {
  return data.settings.onboardingDone !== true && isEmptyAccount(data);
}

// nome já dado no cadastro não se pergunta de novo;
// o nome padrão das settings não conta como dado
export function onboardingKnownName(
  username: string | null | undefined,
  settingsName: string | null | undefined,
): string | null {
  const fromSignup = username?.trim();
  if (fromSignup) return fromSignup;
  const fromSettings = settingsName?.trim();
  return fromSettings && fromSettings !== "pen" ? fromSettings : null;
}

export const ONBOARDING_STEPS = [
  "boas-vindas", "organizar", "hoje", "habitos", "meta",
  "orcamento", "seu-dia", "primeira", "pronto",
] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export function onboardingSteps(knownName: string | null): OnboardingStep[] {
  return ONBOARDING_STEPS.filter((s) => s !== "boas-vindas" || !knownName);
}

const AREA_WIDGETS: Record<OrganizeArea, WidgetId[]> = {
  tarefas: ["tarefas-hoje"],
  habitos: ["habitos"],
  financas: ["financas"],
  calendario: ["calendario-mini"],
  humor: ["humor-semana"],
  projetos: ["projetos"],
  notas: ["notas"],
  estudos: ["estudos"],
  casa: [],
};

// "Beber água" e variações são o contador de copos, nunca hábito
function isWaterName(name: string): boolean {
  const words = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z]+/)
    .filter(Boolean);
  return words.includes("agua");
}

const validTime = (v: string | undefined): v is string =>
  typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

export function applyOnboarding(
  draft: AppData,
  choices: OnboardingChoices,
  today: string,
  now: Date = new Date(),
): void {
  const nowIso = now.toISOString();
  const areas = new Set(choices.areas);
  if (choices.checkin) areas.add("humor");

    const name = choices.name?.trim();
  if (name) draft.settings.name = name;

  const mood =
    typeof choices.mood === "number" && choices.mood >= 1 && choices.mood <= 5
      ? Math.round(choices.mood)
      : null;
  const sleepHours =
    typeof choices.sleepHours === "number" &&
    choices.sleepHours > 0 &&
    choices.sleepHours <= 24
      ? choices.sleepHours
      : null;
  if (mood !== null || sleepHours !== null) {
    upsertCheckin(draft, today, {
      ...(mood !== null ? { mood } : {}),
      ...(sleepHours !== null ? { sleepHours } : {}),
    });
    areas.add("humor");
  }

  for (const rawName of choices.habitNames) {
    const habitName = rawName.trim();
    if (!habitName) continue;
    if (isWaterName(habitName)) {
      draft.settings.waterEnabled = true;
      continue;
    }
    if (draft.habits.some((h) => h.name.toLowerCase() === habitName.toLowerCase())) continue;
    const suggestion = HABIT_SUGGESTIONS.find(
      (h) => h.name.toLowerCase() === habitName.toLowerCase(),
    );
    draft.habits.push({
      id: uid(),
      name: suggestion?.name ?? habitName,
      icon: suggestion?.icon ?? suggestHabitIcon(habitName) ?? "estrela",
      color: suggestion?.color ?? "#f5a26b",
      createdAt: nowIso,
      kind: "positivo",
      targetPerWeek: 7,
    });
  }
  if (choices.habitNames.length > 0) areas.add("habitos");

  if (choices.goal && choices.goal.title.trim() && choices.goal.target > 0) {
    const title = choices.goal.title.trim();
    if (!draft.goals.some((g) => g.title.toLowerCase() === title.toLowerCase())) {
      draft.goals.push({
        id: uid(), title, source: "manual", habitId: null,
        target: Math.round(choices.goal.target), current: 0,
        month: monthOf(today), createdAt: nowIso,
        deadline: null, archivedAt: null, pillar: null, projectId: null,
      });
    }
  }

    const categoryBudgets = (choices.finance.categoryBudgets ?? []).filter(
    (b) => b.category.trim() && b.limitCents > 0,
  );
  if (choices.finance.control) areas.add("financas");
  if (choices.finance.budgetCents > 0) {
    draft.settings.monthlyBudgetCents = Math.round(choices.finance.budgetCents);
    areas.add("financas");
  }
  for (const budget of categoryBudgets) {
    const category = budget.category.trim();
    const existing = draft.categoryBudgets.find((b) => b.category === category);
    if (existing) existing.limitCents = Math.round(budget.limitCents);
    else {
      draft.categoryBudgets.push({
        id: uid(), category,
        limitCents: Math.round(budget.limitCents), createdAt: nowIso,
      });
    }
    areas.add("financas");
  }

    if (choices.dayRoutine) {
    const routine = {
      ...(validTime(choices.dayRoutine.wakeTime)
        ? { wakeTime: choices.dayRoutine.wakeTime }
        : {}),
      ...(validTime(choices.dayRoutine.sleepTime)
        ? { sleepTime: choices.dayRoutine.sleepTime }
        : {}),
      ...(typeof choices.dayRoutine.morningReminder === "boolean"
        ? { morningReminder: choices.dayRoutine.morningReminder }
        : {}),
    };
    if (Object.keys(routine).length > 0) {
      draft.settings.dayRoutine = { ...draft.settings.dayRoutine, ...routine };
    }
  }

    const taskTitle = choices.firstTask?.title.trim();
  if (taskTitle) {
    const dueDate = choices.firstTask?.dueDate ?? null;
    const exists = draft.tasks.some(
      (t) => t.title.toLowerCase() === taskTitle.toLowerCase() && t.dueDate === dueDate,
    );
    if (!exists) {
      draft.tasks.push({
        id: uid(), title: taskTitle, done: false, priority: "media",
        dueDate, dueTime: null, pinned: false, list: "geral",
        recurrence: "nenhuma", completedAt: null, createdAt: nowIso,
        subtasks: [], notes: "", sortOrder: 0, snoozed: false,
        projectId: null, tags: [],
      });
    }
    areas.add("tarefas");
  }
  const eventTitle = choices.firstEvent?.title.trim();
  if (eventTitle && choices.firstEvent?.date) {
    const { date, time } = choices.firstEvent;
    const exists = draft.events.some(
      (e) => e.title.toLowerCase() === eventTitle.toLowerCase() && e.date === date,
    );
    if (!exists) {
      draft.events.push({
        id: uid(), title: eventTitle, date, time: time ?? null,
        createdAt: nowIso, recurrence: "nenhuma",
      });
    }
    areas.add("calendario");
  }

  draft.settings.modules.financas = areas.has("financas");
  draft.settings.modules.calendario = areas.has("calendario");
  draft.settings.modules.humor = areas.has("humor");
  draft.settings.modules.projetos = areas.has("projetos");
  draft.settings.modules.notas = areas.has("notas");
  draft.settings.modules.estudos = areas.has("estudos");
  draft.settings.modules.casa = areas.has("casa");

  const wanted = new Set<WidgetId>();
  const unwanted = new Set<WidgetId>();
  for (const area of ORGANIZE_AREAS) {
    for (const id of AREA_WIDGETS[area.id]) {
      (areas.has(area.id) ? wanted : unwanted).add(id);
    }
  }
  const layout = normalizeWidgets(draft.settings.widgets)
    .filter((w) => !unwanted.has(w.id));
  for (const id of wanted) {
    if (!layout.some((w) => w.id === id)) layout.push(widgetItem(id, 1, 1));
  }
  draft.settings.widgets = layout;

  draft.settings.onboardingDone = true;
}

export function skipOnboarding(draft: AppData): void {
  draft.settings.onboardingDone = true;
}
