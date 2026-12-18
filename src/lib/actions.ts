import { addDays, addMonths, daysInMonth, monthOf, todayStr } from "./dates";
import type { CaptureResult } from "./parser";
import { uid, type AppData, type Checkin } from "./types";
import { confirmRecurring, recurringKey } from "./v30";

export interface CaptureDestination {
  tab: "tarefas" | "calendario" | "financas" | "notas" | "projetos" | "humor" | "habitos";
  itemId?: string;
  jaExistia?: boolean;
}

export function upsertCheckin(draft: AppData, date: string, patch: Partial<Checkin>) {
  const existing = draft.checkins.find((c) => c.date === date);
  if (existing) {
    Object.assign(existing, patch);
  } else {
    draft.checkins.push({
      id: uid(),
      date,
      mood: null,
      sleepHours: null,
      sleepQuality: null,
      energy: null,
      diary: "",
      ...patch,
    });
  }
}

export function setWater(draft: AppData, date: string, cups: number) {
  const clamped = Math.max(0, Math.min(30, cups));
  const existing = draft.water.find((w) => w.date === date);
  if (existing) existing.cups = clamped;
  else draft.water.push({ id: uid(), date, cups: clamped });
}

export function toggleHabit(draft: AppData, habitId: string, date: string) {
  const marked = draft.habitLogs.some((l) => l.habitId === habitId && l.date === date);
  // desmarcar tira todos os logs do dia (sync duplicado não deixa marcado)
  if (marked) {
    draft.habitLogs = draft.habitLogs.filter(
      (l) => !(l.habitId === habitId && l.date === date),
    );
  } else draft.habitLogs.push({ id: uid(), habitId, date });
}

export function toggleTask(draft: AppData, taskId: string) {
  const task = draft.tasks.find((t) => t.id === taskId);
  if (!task) return;
  task.done = !task.done;
  task.completedAt = task.done ? new Date().toISOString() : null;
  if (task.done && task.recurrence !== "nenhuma") {
    const base = task.dueDate ?? todayStr();
    // mensal soma mês de calendário (31/jan → 28/fev), não 30 dias
    const nextMonth = addMonths(monthOf(base), 1);
    const nextDate =
      task.recurrence === "diaria"
        ? addDays(base, 1)
        : task.recurrence === "semanal"
          ? addDays(base, 7)
          : `${nextMonth}-${String(Math.min(Number(base.slice(8)), daysInMonth(nextMonth))).padStart(2, "0")}`;
    draft.tasks.push({
      ...task,
      id: uid(),
      done: false,
      pinned: false,
      snoozed: false,
      subtasks: (task.subtasks ?? []).map((st) => ({ ...st, id: uid(), done: false })),
      completedAt: null,
      dueDate: nextDate,
      createdAt: new Date().toISOString(),
    });
    task.recurrence = "nenhuma";
  }
}

export function applyCapture(draft: AppData, result: CaptureResult, today: string): CaptureDestination | null {
  let dest: CaptureDestination | null = null;
  const now = new Date().toISOString();
  switch (result.kind) {
    case "conta-fixa": {
      const existing = draft.bills.find(
        (b) => b.active && b.name.toLowerCase() === result.name.toLowerCase(),
      );
      if (existing) {
        dest = { tab: "financas", itemId: existing.id, jaExistia: true };
      } else {
        const id = uid();
        dest = { tab: "financas", itemId: id };
        draft.bills.push({
          id, name: result.name, category: result.category,
          amountCents: result.amountCents, dueDay: result.dueDay, active: true,
          createdAt: now, kind: "fixa", direction: "gasto", startMonth: monthOf(today),
          installmentsTotal: null, cardId: null,
        });
      }
      break;
    }
    case "tarefa": {
      let projectId: string | null = null;
      if (result.projectName && draft.settings.modules.projetos) {
        const found = draft.projects.find(
          (p) => p.name.toLowerCase() === result.projectName!.toLowerCase(),
        );
        if (found) projectId = found.id;
        else {
          projectId = uid();
          draft.projects.push({ id: projectId, name: result.projectName, description: "", status: "ideia", progress: 0, deadline: null, color: "#f5a26b", icon: "◆", createdAt: now, updatedAt: now });
        }
      }
      const taskId = uid();
      dest = { tab: "tarefas", itemId: taskId };
      draft.tasks.push({
        id: taskId,
        title: result.title,
        done: false,
        priority: "media",
        dueDate: result.date,
        dueTime: result.time,
        pinned: false,
        list: draft.settings.modules.casa ? result.list : "geral",
        recurrence: result.recurrence,
        completedAt: null,
        createdAt: now,
        subtasks: [],
        notes: "",
        sortOrder: 0,
        snoozed: false, projectId, tags: result.tags,
      });
      break;
    }
    case "nota": {
      const id = uid();
      dest = { tab: "notas", itemId: id };
      draft.notes.push({ id, title: result.title, body: result.body, pinned: false, tags: result.tags, createdAt: now, updatedAt: now });
      break;
    }
    case "projeto": {
      const id = uid();
      dest = { tab: "projetos", itemId: id };
      draft.projects.push({ id, name: result.name, description: "", status: "ideia", progress: 0, deadline: null, color: "#f5a26b", icon: "◆", createdAt: now, updatedAt: now });
      break;
    }
    case "pagar-conta": {
      const norm = (x: string) =>
        x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const q = norm(result.query);
      const month = monthOf(today);
      const bill = draft.bills.find(
        (b) =>
          b.active &&
          b.direction === "gasto" &&
          (norm(b.name).includes(q) || q.includes(norm(b.name))),
      );
      if (bill) {
        const key = recurringKey(bill.id, month);
        confirmRecurring(draft, {
          key, txId: `rec-${key}`, paymentId: `pay-${key}`, createdAt: now, date: today,
        });
        dest = { tab: "financas", itemId: bill.id };
      } else {
        const taskId = uid();
        dest = { tab: "tarefas", itemId: taskId };
        draft.tasks.push({
          id: taskId,
          title: `Pagar ${result.query}`,
          done: false,
          priority: "media",
          dueDate: today,
          dueTime: null,
          pinned: false,
          list: "geral",
          recurrence: "nenhuma",
          completedAt: null,
          createdAt: now,
          subtasks: [],
          notes: "",
          sortOrder: 0,
          snoozed: false,
          projectId: null,
          tags: [],
        });
      }
      break;
    }
    case "evento":
      dest = { tab: "calendario", itemId: result.date };
      draft.events.push({
        id: uid(),
        title: result.title,
        date: result.date,
        time: result.time,
        createdAt: now,
        recurrence: result.recurrence,
      });
      break;
    case "gasto":
    case "entrada": {
      const f = result.finance;
      const card = f?.cardName
        ? draft.cards.find((c) => c.name.toLowerCase() === f.cardName!.toLowerCase())
        : undefined;
      if (f?.installments && result.kind === "gasto") {
        const day = Number(result.date.slice(8));
        for (let i = 0; i < f.installments.count; i++) {
          // dia 31 volta quando o mês permite (31 → 28/fev → 31/mar) e o
          // resto dos centavos vai na última, pra soma fechar no total
          const month = addMonths(monthOf(result.date), i);
          const date = `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, "0")}`;
          const last = i === f.installments.count - 1;
          const amountCents = last
            ? result.amountCents - f.installments.eachCents * (f.installments.count - 1)
            : f.installments.eachCents;
          const txId = uid();
          if (i === 0) dest = { tab: "financas", itemId: txId };
          draft.transactions.push({
            id: txId, kind: "gasto",
            description: `${result.description} (${i + 1}/${f.installments.count})`,
            category: result.category, amountCents,
            date, createdAt: now,
            cardId: card?.id ?? null,
            subcategory: f?.subcategory ?? null,
          });
        }
      } else {
        const txId = uid();
        dest = { tab: "financas", itemId: txId };
        draft.transactions.push({
          id: txId,
          kind: result.kind,
          description: result.description,
          category: result.category,
          amountCents: result.amountCents,
          date: result.date,
          createdAt: now,
          cardId: card?.id ?? null,
          subcategory: f?.subcategory ?? null,
        });
      }
      break;
    }
    case "lancamentos":
      for (const item of result.items) {
        const d = applyCapture(draft, {
          kind: item.kind, description: item.description, category: item.category,
          amountCents: item.amountCents, date: item.date, summary: item.summary,
          finance: item,
        }, today);
        dest ??= d;
      }
      break;
    case "agua": {
      const current = draft.water.find((w) => w.date === today)?.cups ?? 0;
      setWater(draft, today, current + result.cups);
      dest = { tab: "habitos" };
      break;
    }
    case "humor": {
      dest = { tab: "humor", itemId: today };
      const diaryAtual = draft.checkins.find((c) => c.date === today)?.diary.trim() ?? "";
      const diary = result.note
        ? diaryAtual && !diaryAtual.includes(result.note)
          ? `${diaryAtual} ${result.note}`
          : result.note
        : diaryAtual;
      upsertCheckin(draft, today, {
        mood: result.mood,
        ...(result.note ? { diary } : {}),
      });
      break;
    }
    case "sono":
      dest = { tab: "humor", itemId: today };
      upsertCheckin(draft, today, { sleepHours: result.hours });
      break;
  }
  return dest;
}
