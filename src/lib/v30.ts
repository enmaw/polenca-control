import {
  addDays,
  addMonths,
  brl,
  daysInMonth,
  monthDiff,
  monthOf,
  weekStart,
  weekday,
} from "./dates";
import { dataLocal } from "./stats";
import { countsAsExpense } from "./fatura-cartao";
import {
  categoriesForKind,
  deterministicUuid,
  uid,
  type AppData,
  type ArchivedDaySummary,
  type Bill,
  type BillKind,
  type Task,
  type TxKind,
} from "./types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

const isDateStr = (v: unknown): v is string => typeof v === "string" && DATE_RE.test(v);
const isMonthStr = (v: unknown): v is string => typeof v === "string" && MONTH_RE.test(v);

export interface CloseDayTask {
  id: string;
  title: string;
  dueDate: string;
}

export interface CloseDaySummary {
  date: string;
  mood: number | null;
  tasks: CloseDayTask[];
  spentCents: number;
  incomeCents: number;
  habitsDone: number;
  habitsTotal: number;
}

const PRIORITY_WEIGHT: Record<Task["priority"], number> = { alta: 0, media: 1, baixa: 2 };

export function closeDaySummary(data: AppData, today: string): CloseDaySummary {
  const tasks = data.tasks
    .filter((t) => !t.done && !t.snoozed && t.dueDate != null && t.dueDate <= today)
    .sort(
      (a, b) =>
        (a.dueDate ?? "").localeCompare(b.dueDate ?? "") ||
        Number(b.pinned) - Number(a.pinned) ||
        PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority] ||
        a.title.localeCompare(b.title),
    )
    .map((t) => ({ id: t.id, title: t.title, dueDate: t.dueDate as string }));

  let spentCents = 0;
  let incomeCents = 0;
  for (const t of data.transactions) {
    if (t.date !== today) continue;
    if (countsAsExpense(t)) spentCents += t.amountCents;
    else if (t.kind === "entrada") incomeCents += t.amountCents;
  }

  const positive = data.habits.filter((h) => (h.kind ?? "positivo") === "positivo");
  const positiveIds = new Set(positive.map((h) => h.id));
  const doneIds = new Set(
    data.habitLogs
      .filter((l) => l.date === today && positiveIds.has(l.habitId))
      .map((l) => l.habitId),
  );

  return {
    date: today,
    mood: data.checkins.find((c) => c.date === today)?.mood ?? null,
    tasks,
    spentCents,
    incomeCents,
    habitsDone: doneIds.size,
    habitsTotal: positive.length,
  };
}

export function archivedDaySummary(data: AppData, date: string): ArchivedDaySummary {
  const s = closeDaySummary(data, date);
  return {
    date,
    mood: s.mood,
    spentCents: s.spentCents,
    incomeCents: s.incomeCents,
    habitsDone: s.habitsDone,
    habitsTotal: s.habitsTotal,
    tasksDone: data.tasks.filter(
      (t) => t.done && t.completedAt != null && dataLocal(t.completedAt) === date,
    ).length,
    tasksOpen: s.tasks.length,
    focusMinutes: data.focusLogs
      .filter((f) => f.date === date)
      .reduce((sum, f) => sum + f.minutes, 0),
  };
}

function saveArchivedSummary(data: AppData, date: string) {
  const summaries = { ...data.settings.eveningClose?.summaries };
  summaries[date] = archivedDaySummary(data, date);
  for (const old of Object.keys(summaries).sort().slice(0, -92)) delete summaries[old];
  data.settings.eveningClose = { ...data.settings.eveningClose, summaries };
}

export function needsAutoClose(data: AppData, today: string): boolean {
  const through = data.settings.eveningClose?.autoClosedThrough;
  return !through || through < addDays(today, -1);
}

// ontem fecha sozinho; tarefa aberta só passa a constar atrasada, sem
// mudar a data dela nem inventar humor
export function autoClosePastDays(data: AppData, today: string): boolean {
  if (!needsAutoClose(data, today)) return false;
  const yesterday = addDays(today, -1);
  const config = data.settings.eveningClose;
  const known = [config?.autoClosedThrough, config?.lastClosedDate]
    .filter((d): d is string => Boolean(d))
    .sort()
    .at(-1);
  let start = known ? addDays(known, 1) : yesterday;
  const floor = addDays(today, -31);
  if (start < floor) start = floor;
  for (let date = start; date <= yesterday; date = addDays(date, 1)) {
    saveArchivedSummary(data, date);
  }
  data.settings.eveningClose = {
    ...data.settings.eveningClose,
    autoClosedThrough: yesterday,
  };
  return true;
}

export function yesterdaySummaryLine(
  data: AppData,
  today: string,
  hour: number,
): string | null {
  if (hour >= 12) return null;
  const yesterday = addDays(today, -1);
  const s =
    data.settings.eveningClose?.summaries?.[yesterday] ??
    archivedDaySummary(data, yesterday);
  const parts: string[] = [];
  if (data.settings.modules.humor && s.mood != null) parts.push(`humor ${s.mood} de 5`);
  if (s.habitsTotal > 0) parts.push(`hábitos ${s.habitsDone}/${s.habitsTotal}`);
  if (data.settings.modules.financas && s.spentCents > 0) {
    parts.push(`gastos ${brl(s.spentCents)}`);
  }
  if (s.tasksDone > 0) {
    parts.push(s.tasksDone === 1 ? "1 tarefa feita" : `${s.tasksDone} tarefas feitas`);
  }
  if (s.tasksOpen > 0) {
    parts.push(
      s.tasksOpen === 1 ? "1 tarefa ficou pra hoje" : `${s.tasksOpen} tarefas ficaram pra hoje`,
    );
  }
  return parts.length ? `ontem: ${parts.join(" · ")}` : null;
}

export interface WeeklyReview {
  show: boolean;
  start: string;
  end: string;
  habitsDone: number;
  habitsTarget: number;
  habitsPct: number | null;
  tasksDone: number;
  spentCents: number;
  incomeCents: number;
  avgMood: number | null;
  moodDays: number;
  focusMinutes: number;
  focusSessions: number;
  lines: string[];
}

function focusLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

export function weeklyReview(data: AppData, today: string, hour = 20): WeeklyReview {
  const wd = weekday(today);
  const show = (wd === 0 && hour >= 18) || wd === 1;
  const start = wd === 1 ? addDays(weekStart(today), -7) : weekStart(today);
  const end = addDays(start, 6);
  const inWeek = (date: string) => date >= start && date <= end;

  const positive = data.habits.filter((h) => (h.kind ?? "positivo") === "positivo");
  let habitsDone = 0;
  let habitsTarget = 0;
  for (const habit of positive) {
    const target = Math.min(7, Math.max(1, habit.targetPerWeek ?? 7));
    habitsTarget += target;
    const count = new Set(
      data.habitLogs
        .filter((l) => l.habitId === habit.id && inWeek(l.date))
        .map((l) => l.date),
    ).size;
    habitsDone += Math.min(count, target);
  }
  const habitsPct =
    habitsTarget > 0 ? Math.round((habitsDone / habitsTarget) * 100) : null;

  const tasksDone = data.tasks.filter(
    (t) => t.done && t.completedAt != null && inWeek(dataLocal(t.completedAt)),
  ).length;

  let spentCents = 0;
  let incomeCents = 0;
  for (const t of data.transactions) {
    if (!inWeek(t.date)) continue;
    if (countsAsExpense(t)) spentCents += t.amountCents;
    else if (t.kind === "entrada") incomeCents += t.amountCents;
  }

  const moodByDate = new Map<string, number>();
  for (const c of data.checkins) {
    if (c.mood != null && inWeek(c.date)) moodByDate.set(c.date, c.mood);
  }
  const moodDays = moodByDate.size;
  const avgMood = moodDays
    ? Math.round(([...moodByDate.values()].reduce((a, m) => a + m, 0) / moodDays) * 10) / 10
    : null;

  const weekFocus = data.focusLogs.filter((f) => inWeek(f.date));
  const focusMinutes = weekFocus.reduce((a, f) => a + f.minutes, 0);
  const focusSessions = weekFocus.length;

  const modules = data.settings.modules;
  const lines: string[] = [];
  if (habitsTarget > 0) {
    lines.push(`Hábitos: ${habitsDone} de ${habitsTarget} (${habitsPct}%)`);
  }
  if (tasksDone > 0) {
    lines.push(
      tasksDone === 1 ? "1 tarefa concluída" : `${tasksDone} tarefas concluídas`,
    );
  }
  if (modules.financas && (spentCents > 0 || incomeCents > 0)) {
    lines.push(`Gastos: ${brl(spentCents)} · entradas: ${brl(incomeCents)}`);
  }
  if (modules.humor && avgMood != null) {
    const avg = avgMood.toFixed(1).replace(".", ",");
    lines.push(
      moodDays === 1
        ? `Humor médio: ${avg}/5 em 1 dia`
        : `Humor médio: ${avg}/5 em ${moodDays} dias`,
    );
  }
  if (modules.estudos && focusSessions > 0) {
    lines.push(
      focusSessions === 1
        ? `Foco: ${focusLabel(focusMinutes)} em 1 sessão`
        : `Foco: ${focusLabel(focusMinutes)} em ${focusSessions} sessões`,
    );
  }

  return {
    show,
    start,
    end,
    habitsDone,
    habitsTarget,
    habitsPct,
    tasksDone,
    spentCents,
    incomeCents,
    avgMood,
    moodDays,
    focusMinutes,
    focusSessions,
    lines,
  };
}

export const PENDING_RECURRING_MONTHS = 3;
export const PENDING_RECURRING_LIMIT = 100;

export interface PendingRecurring {
  /** "billId:YYYY-MM" — chave do adiamento e da confirmação. */
  key: string;
  billId: string;
  month: string;
  dueDate: string;
  name: string;
  amountCents: number;
  category: string;
  direction: TxKind;
  kind: BillKind;
  cardId: string | null;
  installment: number | null;
  installmentsTotal: number | null;
}

export function recurringKey(billId: string, month: string): string {
  return `${billId}:${month}`;
}

// ids fixos por ocorrência, mas uuid de verdade: "rec-<conta>:<mês>" não é
// uuid, o upsert estourava e o sync inteiro ficava envenenado
export const recurringTxId = (key: string) => deterministicUuid(`rec-${key}`);
export const recurringPaymentId = (key: string) => deterministicUuid(`pay-${key}`);

export function billExistsInMonth(bill: Bill, month: string): boolean {
  return month >= billFirstMonth(bill).month;
}

// editar a conta não reseta a categoria que a pessoa já tinha (corrigida ou
// não): só cai fora se ela não serve pra direção nova
export function keptBillCategory(category: string, direction: TxKind): string | null {
  return (categoriesForKind(direction) as readonly string[]).includes(category)
    ? category
    : null;
}

export function parseRecurringKey(
  key: string,
): { billId: string; month: string } | null {
  const idx = key.lastIndexOf(":");
  if (idx <= 0) return null;
  const billId = key.slice(0, idx);
  const month = key.slice(idx + 1);
  return isMonthStr(month) ? { billId, month } : null;
}

function dueDateForMonth(bill: Bill, month: string): string {
  const day = Math.min(Math.max(1, bill.dueDay), daysInMonth(month));
  return `${month}-${String(day).padStart(2, "0")}`;
}

function billFirstMonth(bill: Bill): { month: string; explicit: boolean } {
  if (isMonthStr(bill.startMonth)) return { month: bill.startMonth, explicit: true };
  return { month: monthOf(dataLocal(bill.createdAt)), explicit: false };
}

/** startMonth retroativo explícito é intencional */
export function pendingRecurring(
  data: AppData,
  today: string,
  limit: number = PENDING_RECURRING_LIMIT,
): PendingRecurring[] {
  const currentMonth = monthOf(today);
  const windowStart = addMonths(currentMonth, -(PENDING_RECURRING_MONTHS - 1));
  const snoozed = data.settings.recurringSnoozed ?? {};
  const paid = new Set(data.billPayments.map((p) => recurringKey(p.billId, p.month)));

  const items: PendingRecurring[] = [];
  for (const bill of data.bills) {
    if (!bill.active) continue;
    const createdDate = dataLocal(bill.createdAt);
    const createdMonth = monthOf(createdDate);
    const first = billFirstMonth(bill);
    const backdated = first.explicit && first.month < createdMonth;
    const from = first.month > windowStart ? first.month : windowStart;

    for (let month = from; month <= currentMonth; month = addMonths(month, 1)) {
      const dueDate = dueDateForMonth(bill, month);
      if (dueDate > today) continue;
      if (!backdated && dueDate < createdDate) continue;

      const kind = bill.kind ?? "fixa";
      let installment: number | null = null;
      if (kind === "parcela") {
        installment = monthDiff(first.month, month) + 1;
        if (installment < 1) continue;
        if (bill.installmentsTotal != null && installment > bill.installmentsTotal) {
          continue;
        }
      }

      const key = recurringKey(bill.id, month);
      if (paid.has(key)) continue;
      const until = snoozed[key];
      if (until && until >= today) continue;

      items.push({
        key,
        billId: bill.id,
        month,
        dueDate,
        name: bill.name,
        amountCents: bill.amountCents,
        category: bill.category,
        direction: bill.direction ?? "gasto",
        kind,
        cardId: bill.cardId ?? null,
        installment,
        installmentsTotal: kind === "parcela" ? (bill.installmentsTotal ?? null) : null,
      });
    }
  }

  items.sort(
    (a, b) =>
      a.dueDate.localeCompare(b.dueDate) ||
      a.name.localeCompare(b.name) ||
      a.key.localeCompare(b.key),
  );
  return limit > 0 ? items.slice(0, limit) : items;
}

/** idempotente: já confirmada retorna false */
export function confirmRecurring(
  data: AppData,
  input: {
    key: string;
    txId: string;
    paymentId: string;
    createdAt: string;
    amountCents?: number;
    date?: string;
    description?: string;
    category?: string;
  },
): boolean {
  const parsed = parseRecurringKey(input.key);
  if (!parsed) return false;
  const bill = data.bills.find((b) => b.id === parsed.billId);
  if (!bill) return false;
  if (data.billPayments.some((p) => p.billId === bill.id && p.month === parsed.month)) {
    return false;
  }
  const txId = input.txId.startsWith("rec-") ? recurringTxId(input.key) : input.txId;
  const paymentId = input.paymentId.startsWith("pay-")
    ? recurringPaymentId(input.key)
    : input.paymentId;

  if (!data.transactions.some((t) => t.id === txId || t.id === `rec-${input.key}`)) {
    const kind = bill.kind ?? "fixa";
    const first = billFirstMonth(bill);
    const installment = monthDiff(first.month, parsed.month) + 1;
    const defaultDescription =
      kind === "parcela" &&
      bill.installmentsTotal != null &&
      installment >= 1 &&
      installment <= bill.installmentsTotal
        ? `${bill.name} (${installment}/${bill.installmentsTotal})`
        : bill.name;
    data.transactions.push({
      id: txId,
      kind: bill.direction ?? "gasto",
      description: input.description?.trim() || defaultDescription,
      category: input.category?.trim() || bill.category,
      amountCents:
        input.amountCents != null && input.amountCents > 0
          ? Math.round(input.amountCents)
          : bill.amountCents,
      date: isDateStr(input.date) ? input.date : dueDateForMonth(bill, parsed.month),
      createdAt: input.createdAt,
      cardId: bill.cardId ?? null,
    });
  }

  data.billPayments.push({
    id: paymentId,
    billId: bill.id,
    month: parsed.month,
    paidAt: input.createdAt,
  });

  if (data.settings.recurringSnoozed?.[input.key]) {
    delete data.settings.recurringSnoozed[input.key];
  }
  return true;
}

// pagar/desfazer é o mesmo gesto em Finanças, Hoje e Calendário:
// pagamento e lançamento nascem e morrem juntos
export function toggleBillPayment(
  data: AppData, billId: string, month: string, today: string, createdAt: string,
): boolean {
  const key = recurringKey(billId, month);
  if (data.billPayments.some((p) => p.billId === billId && p.month === month)) {
    data.billPayments = data.billPayments.filter(
      (p) => !(p.billId === billId && p.month === month),
    );
    data.transactions = data.transactions.filter(
      (t) => t.id !== recurringTxId(key) && t.id !== `rec-${key}`,
    );
    return true;
  }
  const bill = data.bills.find((b) => b.id === billId);
  if (!bill) return false;
  const due = dueDateForMonth(bill, month);
  return confirmRecurring(data, {
    key, txId: recurringTxId(key), paymentId: recurringPaymentId(key), createdAt,
    date: due > today ? today : undefined,
  });
}

export function snoozeRecurring(data: AppData, key: string, until: string): boolean {
  if (!parseRecurringKey(key) || !isDateStr(until)) return false;
  data.settings.recurringSnoozed = {
    ...(data.settings.recurringSnoozed ?? {}),
    [key]: until,
  };
  return true;
}

export function pauseBill(data: AppData, billId: string, paused: boolean): boolean {
  const bill = data.bills.find((b) => b.id === billId);
  if (!bill) return false;
  bill.active = !paused;
  return true;
}

/** espelha toggleTask; tarefa apagada no meio não impede o foco */
export function completeTaskFocus(
  data: AppData,
  input: {
    taskId: string;
    minutes: number;
    date: string;
    logId: string;
    createdAt: string;
    goal?: string | null;
    completeTask?: boolean;
  },
): boolean {
  if (!Number.isFinite(input.minutes) || input.minutes < 1) return false;
  if (data.focusLogs.some((l) => l.id === input.logId)) return false;
  const task = data.tasks.find((t) => t.id === input.taskId);

  data.focusLogs.push({
    id: input.logId,
    date: input.date,
    minutes: Math.round(input.minutes),
    taskId: input.taskId,
    subjectId: null,
    goal: input.goal?.trim() || task?.title || null,
    studyItemId: null,
    createdAt: input.createdAt,
  });

  if (input.completeTask && task && !task.done) {
    task.done = true;
    task.completedAt = input.createdAt;
    task.pinned = false;
    if (task.recurrence !== "nenhuma") {
      const base = task.dueDate ?? input.date;
      const nextMonth = addMonths(monthOf(base), 1);
      const nextDate =
        task.recurrence === "diaria"
          ? addDays(base, 1)
          : task.recurrence === "semanal"
            ? addDays(base, 7)
            : `${nextMonth}-${String(Math.min(Number(base.slice(8)), daysInMonth(nextMonth))).padStart(2, "0")}`;
      data.tasks.push({
        ...task,
        id: uid(),
        done: false,
        pinned: false,
        snoozed: false,
        subtasks: (task.subtasks ?? []).map((st) => ({ ...st, id: uid(), done: false })),
        tags: [...(task.tags ?? [])],
        completedAt: null,
        dueDate: nextDate,
        createdAt: input.createdAt,
      });
      task.recurrence = "nenhuma";
    }
  }
  return true;
}
