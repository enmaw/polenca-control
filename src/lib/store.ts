import type { SupabaseClient } from "@supabase/supabase-js";
import {
  cleanEveningClose,
  emptyData,
  migrateRecurringIds,
  normalizeData,
  type AppData,
  type Bill,
  type BillPayment,
  type CategoryBudget,
  type Certificate,
  type Debt,
  type Note,
  type Project,
  type StudyItem,
  type StudyTopic,
  type Subject,
  type Checkin,
  type CreditCard,
  type EventItem,
  type FocusLog,
  type Goal,
  type Habit,
  type HabitLog,
  type Settings,
  type Task,
  type Transaction,
  type WaterLog,
  type WeeklyNote,
} from "./types";
import {
  noteFromSyncRow,
  noteToSyncRow,
  rowsHaveNoteSyncColumns,
  stripNoteSyncColumns,
} from "./notes-v20";

/* online-only: dado não mora no aparelho */
const CHAVES_CACHE_ANTIGO = [
  "polenca-cache-v1",
  "central-pen-v1",
  "polenca-profile-v1",
  "polenca-last-sync",
  "polenca-capturas-recentes",
];

export function clearCache() {
  try {
    for (const key of CHAVES_CACHE_ANTIGO) localStorage.removeItem(key);
  } catch {
  }
}

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? null : String(v));
const time5 = (v: unknown) => (v == null ? null : String(v).slice(0, 5));

interface Collection<T extends { id: string }> {
  table: string;
  toRow: (item: T, userId: string) => Row;
  fromRow: (row: Row) => T;
}

const collections: Record<CollectionKey, Collection<{ id: string }>> = {
  tasks: {
    table: "tasks",
    toRow: (t: Task, user_id: string) => ({
      id: t.id, user_id, title: t.title, done: t.done, priority: t.priority,
      due_date: t.dueDate ?? null, due_time: t.dueTime ?? null, pinned: t.pinned, list: t.list,
      recurrence: t.recurrence, completed_at: t.completedAt ?? null, created_at: t.createdAt,
      subtasks: t.subtasks ?? [],
      notes: t.notes ?? "",
      sort_order: t.sortOrder ?? 0,
      snoozed: t.snoozed ?? false,
      project_id: t.projectId ?? null, tags: t.tags ?? [],
    }),
    fromRow: (r: Row): Task => ({
      id: String(r.id), title: String(r.title), done: Boolean(r.done),
      priority: r.priority as Task["priority"], dueDate: s(r.due_date),
      dueTime: time5(r.due_time), pinned: Boolean(r.pinned),
      list: r.list as Task["list"], recurrence: r.recurrence as Task["recurrence"],
      completedAt: s(r.completed_at), createdAt: String(r.created_at),
      subtasks: Array.isArray(r.subtasks) ? (r.subtasks as Task["subtasks"]) : [],
      notes: String(r.notes ?? ""),
      sortOrder: r.sort_order == null ? 0 : Number(r.sort_order),
      snoozed: Boolean(r.snoozed),
      projectId: s(r.project_id),
      tags: Array.isArray(r.tags) ? (r.tags as string[]) : [],
    }),
  },
  habits: {
    table: "habits",
    toRow: (h: Habit, user_id: string) => ({
      id: h.id, user_id, name: h.name, icon: h.icon, color: h.color, created_at: h.createdAt,
      kind: h.kind ?? "positivo", target_per_week: h.targetPerWeek ?? 7,
    }),
    fromRow: (r: Row): Habit => ({
      id: String(r.id), name: String(r.name), icon: String(r.icon),
      color: String(r.color), createdAt: String(r.created_at),
      kind: (r.kind as Habit["kind"]) ?? "positivo",
      targetPerWeek: r.target_per_week == null ? 7 : Number(r.target_per_week),
    }),
  },
  habitLogs: {
    table: "habit_logs",
    toRow: (l: HabitLog, user_id: string) => ({
      id: l.id, user_id, habit_id: l.habitId, log_date: l.date,
    }),
    fromRow: (r: Row): HabitLog => ({
      id: String(r.id), habitId: String(r.habit_id), date: String(r.log_date),
    }),
  },
  events: {
    table: "events",
    toRow: (e: EventItem, user_id: string) => ({
      id: e.id, user_id, title: e.title, event_date: e.date,
      event_time: e.time ?? null, created_at: e.createdAt,
      recurrence: e.recurrence ?? "nenhuma",
    }),
    fromRow: (r: Row): EventItem => ({
      id: String(r.id), title: String(r.title), date: String(r.event_date),
      time: time5(r.event_time), createdAt: String(r.created_at),
      recurrence: (r.recurrence as EventItem["recurrence"]) ?? "nenhuma",
    }),
  },
  transactions: {
    table: "transactions",
    toRow: (t: Transaction, user_id: string) => ({
      id: t.id, user_id, kind: t.kind, description: t.description,
      category: t.category, amount_cents: t.amountCents, tx_date: t.date,
      created_at: t.createdAt,
      // null explícito limpa o cartão no servidor; sem a coluna,
      // o sync repete sem ela
      card_id: t.cardId ?? null,
      subcategory: t.subcategory ?? null,
    }),
    fromRow: (r: Row): Transaction => ({
      id: String(r.id), kind: r.kind as Transaction["kind"],
      description: String(r.description), category: String(r.category),
      amountCents: Number(r.amount_cents), date: String(r.tx_date),
      createdAt: String(r.created_at),
      cardId: s(r.card_id),
      subcategory: s(r.subcategory),
    }),
  },
  bills: {
    table: "bills",
    toRow: (b: Bill, user_id: string) => ({
      id: b.id, user_id, name: b.name, category: b.category,
      amount_cents: b.amountCents, due_day: b.dueDay, active: b.active,
      created_at: b.createdAt,
      kind: b.kind ?? "fixa",
      direction: b.direction ?? "gasto",
      start_month: b.startMonth ?? null,
      installments_total: b.installmentsTotal ?? null,
      card_id: b.cardId ?? null,
    }),
    fromRow: (r: Row): Bill => ({
      id: String(r.id), name: String(r.name), category: String(r.category),
      amountCents: Number(r.amount_cents), dueDay: Number(r.due_day),
      active: Boolean(r.active), createdAt: String(r.created_at),
      kind: (r.kind as Bill["kind"]) ?? "fixa",
      direction: (r.direction as Bill["direction"]) ?? "gasto",
      startMonth: s(r.start_month),
      installmentsTotal:
        r.installments_total == null ? null : Number(r.installments_total),
      cardId: s(r.card_id),
    }),
  },
  billPayments: {
    table: "bill_payments",
    toRow: (p: BillPayment, user_id: string) => ({
      id: p.id, user_id, bill_id: p.billId, month: p.month, paid_at: p.paidAt,
    }),
    fromRow: (r: Row): BillPayment => ({
      id: String(r.id), billId: String(r.bill_id), month: String(r.month),
      paidAt: String(r.paid_at),
    }),
  },
  checkins: {
    table: "checkins",
    toRow: (c: Checkin, user_id: string) => ({
      id: c.id, user_id, checkin_date: c.date, mood: c.mood ?? null,
      sleep_hours: c.sleepHours ?? null, sleep_quality: c.sleepQuality ?? null,
      energy: c.energy ?? null, diary: c.diary ?? "",
    }),
    fromRow: (r: Row): Checkin => ({
      id: String(r.id), date: String(r.checkin_date),
      mood: r.mood == null ? null : Number(r.mood),
      sleepHours: r.sleep_hours == null ? null : Number(r.sleep_hours),
      sleepQuality: r.sleep_quality == null ? null : Number(r.sleep_quality),
      energy: r.energy == null ? null : Number(r.energy),
      diary: String(r.diary ?? ""),
    }),
  },
  goals: {
    table: "goals",
    toRow: (g: Goal, user_id: string) => ({
      id: g.id, user_id, title: g.title, source: g.source, habit_id: g.habitId ?? null,
      target: g.target, current: g.current, month: g.month, created_at: g.createdAt,
      deadline: g.deadline ?? null, archived_at: g.archivedAt ?? null,
      pillar: g.pillar ?? null, project_id: g.projectId ?? null,
    }),
    fromRow: (r: Row): Goal => ({
      id: String(r.id), title: String(r.title), source: r.source as Goal["source"],
      habitId: s(r.habit_id), target: Number(r.target), current: Number(r.current),
      month: String(r.month), createdAt: String(r.created_at),
      deadline: s(r.deadline), archivedAt: s(r.archived_at),
      pillar: (r.pillar as Goal["pillar"]) ?? null, projectId: s(r.project_id),
    }),
  },
  water: {
    table: "water_logs",
    toRow: (w: WaterLog, user_id: string) => ({
      id: w.id, user_id, log_date: w.date, cups: w.cups,
    }),
    fromRow: (r: Row): WaterLog => ({
      id: String(r.id), date: String(r.log_date), cups: Number(r.cups),
    }),
  },
  focusLogs: {
    table: "focus_logs",
    toRow: (f: FocusLog, user_id: string) => ({
      id: f.id, user_id, log_date: f.date, minutes: f.minutes,
      task_id: f.taskId ?? null, created_at: f.createdAt,
      subject_id: f.subjectId ?? null,
      goal: f.goal?.trim() || null,
      study_item_id: f.studyItemId ?? null,
    }),
    fromRow: (r: Row): FocusLog => ({
      id: String(r.id), date: String(r.log_date), minutes: Number(r.minutes),
      taskId: s(r.task_id), subjectId: s(r.subject_id),
      goal: typeof r.goal === "string" ? r.goal : null,
      studyItemId: s(r.study_item_id),
      createdAt: String(r.created_at),
    }),
  },
  weeklyNotes: {
    table: "weekly_notes",
    toRow: (w: WeeklyNote, user_id: string) => ({
      id: w.id, user_id, week_start: w.weekStart, note: w.note,
      focus: w.focus ?? "", habit_ids: w.habitIds ?? [],
    }),
    fromRow: (r: Row): WeeklyNote => ({
      id: String(r.id), weekStart: String(r.week_start), note: String(r.note ?? ""),
      focus: String(r.focus ?? ""),
      habitIds: Array.isArray(r.habit_ids) ? (r.habit_ids as string[]) : [],
    }),
  },
  cards: {
    table: "credit_cards",
    toRow: (c: CreditCard, user_id: string) => ({
      id: c.id, user_id, name: c.name, closing_day: c.closingDay,
      due_day: c.dueDay, created_at: c.createdAt,
    }),
    fromRow: (r: Row): CreditCard => ({
      id: String(r.id), name: String(r.name),
      closingDay: Number(r.closing_day ?? 1), dueDay: Number(r.due_day ?? 10),
      createdAt: String(r.created_at),
    }),
  },

  projects: {
    table: "projects",
    toRow: (x: Project, user_id: string) => ({ id: x.id, user_id, name: x.name, description: x.description ?? "", status: x.status, progress: x.progress ?? 0, deadline: x.deadline ?? null, color: x.color, icon: x.icon, created_at: x.createdAt, updated_at: x.updatedAt }),
    fromRow: (r: Row): Project => ({ id: String(r.id), name: String(r.name), description: String(r.description ?? ""), status: r.status as Project["status"], progress: Number(r.progress ?? 0), deadline: s(r.deadline), color: String(r.color ?? "#f5a26b"), icon: String(r.icon ?? "◆"), createdAt: String(r.created_at), updatedAt: String(r.updated_at ?? r.created_at) }),
  },
  notes: {
    table: "notes",
    toRow: (x: Note, user_id: string) => ({
      ...noteToSyncRow(x, user_id),
      archived_at: x.archivedAt ?? null,
      project_id: x.projectId ?? null,
      subject_id: x.subjectId ?? null,
    }),
    fromRow: (r: Row): Note => noteFromSyncRow(r),
  },
  subjects: {
    table: "subjects",
    toRow: (x: Subject, user_id: string) => ({ id: x.id, user_id, name: x.name, color: x.color, status: x.status, description: x.description, created_at: x.createdAt }),
    fromRow: (r: Row): Subject => ({ id: String(r.id), name: String(r.name), color: String(r.color ?? "#f5a26b"), status: r.status as Subject["status"], description: String(r.description ?? ""), createdAt: String(r.created_at) }),
  },
  studyItems: {
    table: "study_items",
    toRow: (x: StudyItem, user_id: string) => ({ id: x.id, user_id, subject_id: x.subjectId, title: x.title, kind: x.kind, item_date: x.date ?? null, item_time: x.time ?? null, done: x.done, notes: x.notes ?? "", created_at: x.createdAt, planned_minutes: x.plannedMinutes ?? null }),
    fromRow: (r: Row): StudyItem => ({ id: String(r.id), subjectId: String(r.subject_id), title: String(r.title), kind: r.kind as StudyItem["kind"], date: s(r.item_date), time: time5(r.item_time), done: Boolean(r.done), notes: String(r.notes ?? ""), createdAt: String(r.created_at), plannedMinutes: r.planned_minutes == null ? null : Number(r.planned_minutes) }),
  },
  studyTopics: {
    table: "study_topics",
    toRow: (x: StudyTopic, user_id: string) => ({ id: x.id, user_id, subject_id: x.subjectId, title: x.title, state: x.state, created_at: x.createdAt }),
    fromRow: (r: Row): StudyTopic => ({ id: String(r.id), subjectId: String(r.subject_id), title: String(r.title), state: r.state as StudyTopic["state"], createdAt: String(r.created_at) }),
  },
  certificates: {
    table: "certificates",
    toRow: (x: Certificate, user_id: string) => ({ id: x.id, user_id, name: x.name, issuer: x.issuer ?? "", cert_date: x.date ?? null, subject_id: x.subjectId ?? null, created_at: x.createdAt }),
    fromRow: (r: Row): Certificate => ({ id: String(r.id), name: String(r.name), issuer: String(r.issuer ?? ""), date: s(r.cert_date), subjectId: s(r.subject_id), createdAt: String(r.created_at) }),
  },
  debts: {
    table: "debts",
    toRow: (x: Debt, user_id: string) => ({ id: x.id, user_id, person: x.person, direction: x.direction, amount_cents: x.amountCents, paid_cents: x.paidCents ?? 0, due_date: x.dueDate ?? null, settled: x.settled ?? false, notes: x.notes ?? "", created_at: x.createdAt }),
    fromRow: (r: Row): Debt => ({ id: String(r.id), person: String(r.person), direction: r.direction as Debt["direction"], amountCents: Number(r.amount_cents), paidCents: Number(r.paid_cents ?? 0), dueDate: s(r.due_date), settled: Boolean(r.settled), notes: String(r.notes ?? ""), createdAt: String(r.created_at) }),
  },
  categoryBudgets: {
    table: "category_budgets",
    toRow: (x: CategoryBudget, user_id: string) => ({ id: x.id, user_id, category: x.category, limit_cents: x.limitCents, created_at: x.createdAt }),
    fromRow: (r: Row): CategoryBudget => ({ id: String(r.id), category: String(r.category), limitCents: Number(r.limit_cents), createdAt: String(r.created_at) }),
  },
} as unknown as Record<CollectionKey, Collection<{ id: string }>>;

type CollectionKey =
  | "tasks" | "habits" | "habitLogs" | "events" | "transactions" | "bills"
  | "billPayments" | "checkins" | "goals" | "water" | "weeklyNotes" | "focusLogs" | "cards"
  | "projects" | "notes" | "subjects" | "studyItems" | "studyTopics" | "certificates" | "debts" | "categoryBudgets";

const COLLECTION_KEYS = Object.keys(collections) as CollectionKey[];
// pais antes dos filhos nas FKs (criar os dois na mesma edição não
// estoura); exclusão na ordem inversa, filho antes do pai
const SYNC_ORDER: CollectionKey[] = [
  "projects", "subjects", "habits", "cards", "tasks", "bills", "studyItems",
  "notes", "studyTopics", "certificates", "habitLogs", "transactions",
  "billPayments", "goals", "focusLogs",
  "events", "checkins", "water", "weeklyNotes", "debts", "categoryBudgets",
];

const PAGE_SIZE = 1000;
const SYNC_CHUNK = 200;

async function loadAllRows(client: SupabaseClient, table: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await client
      .from(table)
      .select("*")
      .order("id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    const page = (data ?? []) as Row[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

export async function loadRemote(client: SupabaseClient): Promise<AppData> {
  const data = emptyData();
  const [, settingsResult, readingResult] = await Promise.all([
    Promise.all(
      COLLECTION_KEYS.map(async (key) => {
        const col = collections[key];
        const rows = await loadAllRows(client, col.table);
        (data[key] as { id: string }[]) = rows.map((r) => col.fromRow(r));
      }),
    ),
    client.from("settings").select("*").limit(1),
    client.from("reading").select("*").limit(1),
  ]);
  // erro em settings/reading não pode virar "padrão/vazio": o merge trataria como
  // mudança remota e o sync sobrescreveria o servidor
  if (settingsResult.error) throw settingsResult.error;
  if (readingResult.error) throw readingResult.error;
  const settingsRows = settingsResult.data;
  const readingRows = readingResult.data;
  const sr = settingsRows?.[0] as Row | undefined;
  if (sr) {
    const { onboardingDone, financeRules, waterEnabled, dayRoutine, eveningClose, recurringSnoozed, readingNoteMigrated, ...modules } = (sr.modules as Record<string, unknown>) ?? {};
    data.settings = {
      name: String(sr.name ?? "pen"),
      waterGoal: Number(sr.water_goal ?? 8),
      monthlyBudgetCents: Number(sr.monthly_budget_cents ?? 0),
      modules: {
        ...data.settings.modules,
        ...modules,
        ...(readingNoteMigrated === true ? { readingNoteMigrated: true } : {}),
      } as Settings["modules"],
      widgets: Array.isArray(sr.widgets) ? (sr.widgets as Settings["widgets"]) : null,
      onboardingDone: onboardingDone === true,
      financeRules: Array.isArray(financeRules) ? (financeRules as Settings["financeRules"]) : [],
      // waterEnabled mora no mesmo jsonb; ausente = undefined (legado: a UI decide
      // pelo histórico), nunca forçar true/false
      waterEnabled: typeof waterEnabled === "boolean" ? waterEnabled : undefined,
      dayRoutine: (() => {
        if (!dayRoutine || typeof dayRoutine !== "object") return undefined;
        const raw = dayRoutine as Record<string, unknown>;
        const time = (v: unknown) =>
          typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : undefined;
        const routine = {
          wakeTime: time(raw.wakeTime),
          sleepTime: time(raw.sleepTime),
          morningReminder:
            typeof raw.morningReminder === "boolean" ? raw.morningReminder : undefined,
        };
        return routine.wakeTime || routine.sleepTime ||
          typeof routine.morningReminder === "boolean"
          ? routine
          : undefined;
      })(),
      eveningClose: cleanEveningClose(eveningClose),
      // objeto vazio é válido (limpar adiamentos sincroniza)
      recurringSnoozed: (() => {
        if (!recurringSnoozed || typeof recurringSnoozed !== "object" || Array.isArray(recurringSnoozed)) {
          return undefined;
        }
        const clean: Record<string, string> = {};
        for (const [key, until] of Object.entries(recurringSnoozed as Record<string, unknown>)) {
          if (key !== "__proto__" && key !== "constructor" && key !== "prototype" && typeof until === "string" && /^\d{4}-\d{2}-\d{2}$/.test(until)) {
            clean[key] = until;
          }
        }
        return clean;
      })(),
    } satisfies Settings;
  }
  const rr = readingRows?.[0] as Row | undefined;
  if (rr && String(rr.title ?? "")) {
    data.reading = {
      title: String(rr.title),
      author: String(rr.author ?? ""),
      totalPages: Number(rr.total_pages ?? 0),
      currentPage: Number(rr.current_page ?? 0),
    };
  }
  return normalizeData(data);
}

export async function syncRemote(
  client: SupabaseClient,
  userId: string,
  prevRaw: AppData,
  nextRaw: AppData,
): Promise<void> {
  // última linha de defesa: id rec-/pay- que escapou do normalize vira o
  // uuid determinístico aqui, em vez de envenenar o sync pra sempre
  const prev = { ...prevRaw, ...migrateRecurringIds(prevRaw) };
  const next = { ...nextRaw, ...migrateRecurringIds(nextRaw) };
  const deletesByKey = new Map<CollectionKey, string[]>();
  for (const key of SYNC_ORDER) {
    const col = collections[key];
    const prevItems = prev[key] as { id: string }[];
    const nextItems = next[key] as { id: string }[];
    const prevById = new Map(prevItems.map((i) => [i.id, JSON.stringify(i)]));
    const nextIds = new Set(nextItems.map((i) => i.id));

    const upserts = nextItems.filter((i) => prevById.get(i.id) !== JSON.stringify(i));
    // em lotes: corpo/URL gigantes derrubavam o sync de contas grandes
    for (let start = 0; start < upserts.length; start += SYNC_CHUNK) {
      const rows = upserts.slice(start, start + SYNC_CHUNK).map((i) => col.toRow(i, userId));
      const { error } = await client.from(col.table).upsert(rows);
      if (error) {
        if (key === "notes" && rowsHaveNoteSyncColumns(rows)) {
          const retry = await client
            .from(col.table)
            .upsert(stripNoteSyncColumns(rows));
          if (retry.error) throw retry.error;
        } else if (
          (key === "focusLogs" || key === "studyItems" || key === "transactions") &&
          rows.some((r) => ["goal", "study_item_id", "planned_minutes", "card_id", "subcategory"].some((c) => c in (r as Record<string, unknown>)))
        ) {
          const retry = await client.from(col.table).upsert(
            rows.map((r) => {
              const { goal: _goal, study_item_id: _si, planned_minutes: _pm, card_id: _card, subcategory: _sub, ...rest } = r as Record<string, unknown>;
              return rest;
            }),
          );
          if (retry.error) throw retry.error;
        } else {
          throw error;
        }
      }
    }
    deletesByKey.set(
      key,
      prevItems.filter((i) => !nextIds.has(i.id)).map((i) => i.id),
    );
  }
  for (const key of [...SYNC_ORDER].reverse()) {
    const deletes = deletesByKey.get(key) ?? [];
    // chunk menor: id=in.(200 uuids) passa de 7 mil chars e o proxy
    // recusa a query — exclusão em massa envenenava o sync
    for (let start = 0; start < deletes.length; start += 50) {
      const { error } = await client
        .from(collections[key].table)
        .delete()
        .in("id", deletes.slice(start, start + 50));
      if (error) throw error;
    }
  }

  if (JSON.stringify(prev.settings) !== JSON.stringify(next.settings)) {
    const { error } = await client.from("settings").upsert({
      user_id: userId,
      name: next.settings.name,
      water_goal: next.settings.waterGoal,
      monthly_budget_cents: next.settings.monthlyBudgetCents,
      modules: {
        ...next.settings.modules,
        onboardingDone: next.settings.onboardingDone === true,
        financeRules: next.settings.financeRules ?? [],
        // só grava quando a pessoa ligou/desligou de verdade (boolean); undefined
        // mantém o legado sem chave no jsonb
        ...(typeof next.settings.waterEnabled === "boolean"
          ? { waterEnabled: next.settings.waterEnabled }
          : {}),
                ...(next.settings.dayRoutine
          ? { dayRoutine: next.settings.dayRoutine }
          : {}),
        ...(next.settings.eveningClose
          ? { eveningClose: next.settings.eveningClose }
          : {}),
        // recorrências adiadas: grava inclusive {} para limpar adiamentos não
        // ressuscitar no próximo load
        ...(next.settings.recurringSnoozed
          ? { recurringSnoozed: next.settings.recurringSnoozed }
          : {}),
      },
      widgets: next.settings.widgets,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
  }

  if (JSON.stringify(prev.reading) !== JSON.stringify(next.reading)) {
    if (next.reading) {
      const { error } = await client.from("reading").upsert({
        user_id: userId,
        title: next.reading.title,
        author: next.reading.author,
        total_pages: next.reading.totalPages,
        current_page: next.reading.currentPage,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    } else {
      const { error } = await client.from("reading").delete().eq("user_id", userId);
      if (error) throw error;
    }
  }
}

