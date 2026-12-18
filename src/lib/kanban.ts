import { toggleTask } from "./actions";
import { addDays, todayStr } from "./dates";
import type { AppData, Task } from "./types";

export type KanbanColumn = "hoje" | "amanha" | "depois" | "feito";

export const KANBAN_COLUMNS: { id: KanbanColumn; label: string; hint: string }[] = [
  { id: "hoje", label: "Hoje", hint: "vencidas, de hoje e fixadas" },
  { id: "amanha", label: "Amanhã", hint: "vencem amanhã" },
  { id: "depois", label: "Depois", hint: "mais pra frente ou sem data" },
  { id: "feito", label: "Feito", hint: "concluídas, recentes primeiro" },
];

export const PIN_LIMIT = 3;

export function columnOf(task: Task, today: string = todayStr()): KanbanColumn {
  if (task.done) return "feito";
  if (task.snoozed) return "depois";
  if (task.pinned) return "hoje";
  if (task.dueDate && task.dueDate <= today) return "hoje";
  if (task.dueDate === addDays(today, 1)) return "amanha";
  return "depois";
}

export type MoveResult = { ok: true } | { ok: false; reason: string };

// põe no fim de verdade renumerando a coluna: só somar 10 furava a
// fila de quem não tinha ordem manual (0 = sem ordem)
function appendToColumn(draft: AppData, task: Task, target: KanbanColumn, today: string) {
  const others = sortColumnTasks(
    draft.tasks.filter((t) => t.id !== task.id && columnOf(t, today) === target),
    target,
  );
  others.forEach((t, i) => {
    const real = draft.tasks.find((x) => x.id === t.id);
    if (real) real.sortOrder = (i + 1) * 10;
  });
  task.sortOrder = (others.length + 1) * 10;
}

export function moveTaskToColumn(
  draft: AppData,
  taskId: string,
  target: KanbanColumn,
  today: string = todayStr(),
): MoveResult {
  const task = draft.tasks.find((t) => t.id === taskId);
  if (!task) return { ok: false, reason: "Tarefa não encontrada." };
  if (columnOf(task, today) === target) return { ok: true };

  appendToColumn(draft, task, target, today);

  if (target === "feito") {
    if (!task.done) {
      const before = new Set(draft.tasks.map((t) => t.id));
      toggleTask(draft, taskId);
      for (const t of draft.tasks) if (!before.has(t.id)) t.sortOrder = 0;
    }
    return { ok: true };
  }

  task.done = false;
  task.completedAt = null;
  if (target === "hoje") {
    task.snoozed = false;
    // Vencida mantém a data (atraso visível); futura/sem data vira hoje.
    if (!task.dueDate || task.dueDate > today) task.dueDate = today;
    return { ok: true };
  }
  if (target === "amanha") {
    task.snoozed = false;
    task.pinned = false;
    task.dueDate = addDays(today, 1);
    return { ok: true };
  }
  task.pinned = false;
  task.snoozed = true;
  return { ok: true };
}

export function moveTaskToColumnEnd(
  draft: AppData,
  taskId: string,
  target: KanbanColumn,
  today: string = todayStr(),
): MoveResult {
  const task = draft.tasks.find((t) => t.id === taskId);
  if (!task) return { ok: false, reason: "Tarefa não encontrada." };
  if (columnOf(task, today) !== target) return moveTaskToColumn(draft, taskId, target, today);
  if (target !== "feito") appendToColumn(draft, task, target, today);
  return { ok: true };
}

const ordemManual = (t: Task) =>
  t.sortOrder && t.sortOrder > 0 ? t.sortOrder : Number.MAX_SAFE_INTEGER;

export function sortColumnTasks(tasks: Task[], column: KanbanColumn): Task[] {
  return [...tasks].sort((a, b) => {
    if (column === "feito") {
      return (b.completedAt ?? "").localeCompare(a.completedAt ?? "");
    }
    const byOrder = ordemManual(a) - ordemManual(b);
    if (byOrder !== 0) return byOrder;
    const byDue = `${a.dueDate ?? "9999"}${a.dueTime ?? ""}`.localeCompare(
      `${b.dueDate ?? "9999"}${b.dueTime ?? ""}`,
    );
    return byDue !== 0 ? byDue : a.createdAt.localeCompare(b.createdAt);
  });
}

export function reorderTaskInColumn(
  draft: AppData,
  taskId: string,
  delta: -1 | 1,
  today: string = todayStr(),
  visibleIds?: ReadonlySet<string>,
): MoveResult {
  const task = draft.tasks.find((t) => t.id === taskId);
  if (!task) return { ok: false, reason: "Tarefa não encontrada." };
  const column = columnOf(task, today);
  const ordered = sortColumnTasks(
    draft.tasks.filter(
      (t) => columnOf(t, today) === column && (!visibleIds || visibleIds.has(t.id)),
    ),
    column,
  );
  const idx = ordered.findIndex((t) => t.id === taskId);
  const swap = idx + delta;
  if (swap < 0 || swap >= ordered.length) return { ok: true };
  [ordered[idx], ordered[swap]] = [ordered[swap], ordered[idx]];
  ordered.forEach((t, i) => {
    const real = draft.tasks.find((x) => x.id === t.id);
    if (real) real.sortOrder = (i + 1) * 10;
  });
  return { ok: true };
}
