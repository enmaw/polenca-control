"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  CaretDown,
  CaretUp,
  Carrot,
  Check,
  CheckCircle,
  ClockCounterClockwise,
  DotsSixVertical,
  Hourglass,
  House,
  PushPin,
  Sun,
  Trash,
} from "./icons";
import { toggleTask } from "@/lib/actions";
import { casaProgress } from "@/lib/casa-compras";
import { dataLocal } from "@/lib/stats";
import { parseCapture } from "@/lib/parser";
import { ChoiceChips, Sheet } from "./Sheet";
import { addDays, shortDate, todayStr } from "@/lib/dates";
import {
  KANBAN_COLUMNS,
  PIN_LIMIT,
  columnOf,
  moveTaskToColumn,
  moveTaskToColumnEnd,
  reorderTaskInColumn,
  sortColumnTasks,
  type KanbanColumn,
} from "@/lib/kanban";
import { uid, type Priority, type Recurrence, type Task, type TaskList } from "@/lib/types";
import type { Accent, AppIcon } from "./icons";
import { useData } from "./DataContext";
import { ModoFoco } from "./ModoFoco";
import { DateField, Empty, Field, MenuContexto, NotebookSelect, PageHeader, ProgressBar, SubTabs, TimeField, VerMais } from "./ui";

const PRIORITY_LABEL: Record<Priority, string> = {
  alta: "Prioridade alta",
  media: "Prioridade média",
  baixa: "Prioridade baixa",
};
const LIST_LABEL: Record<TaskList, string> = {
  geral: "Geral",
  casa: "Casa",
  compras: "Compras",
};
const RECURRENCE_LABEL: Record<Exclude<Recurrence, "nenhuma">, string> = {
  diaria: "Repete todo dia",
  semanal: "Repete toda semana",
  mensal: "Repete todo mês",
};
const COLUMN_STYLE: Record<KanbanColumn, { icon: AppIcon; accent: Accent }> = {
  hoje: { icon: Sun, accent: "pink" },
  amanha: { icon: Calendar, accent: "lavender" },
  depois: { icon: Hourglass, accent: "cream" },
  feito: { icon: CheckCircle, accent: "mint" },
};

const VIEW_KEY = "polenca-tarefas-view";
type View = "lista" | "kanban" | "casa";
type ListFilter = "todas" | "geral" | "casa-compras" | "casa" | "compras";
interface TaskFilters {
  projectId: string;
  tag: string;
  priority: "" | Priority;
}
const DEFAULT_FILTERS: TaskFilters = { projectId: "", tag: "", priority: "" };

function matchesListFilter(task: Task, filter: ListFilter, casaOn: boolean): boolean {
  switch (filter) {
    case "todas":
      return casaOn || task.list === "geral";
    case "geral":
      return task.list === "geral";
    case "casa-compras":
      return task.list !== "geral";
    case "casa":
    case "compras":
      return task.list === filter;
  }
}
const isCasaFilter = (filter: ListFilter) =>
  filter === "casa-compras" || filter === "casa" || filter === "compras";
const defaultListFor = (filter: ListFilter): TaskList =>
  filter === "compras" ? "compras" : filter === "casa" || filter === "casa-compras" ? "casa" : "geral";

function sortGroupedTasks(items: Task[]): Task[] {
  return [...items].sort((a, b) =>
    Number(b.pinned) - Number(a.pinned) ||
    `${a.dueDate ?? "9999"}`.localeCompare(`${b.dueDate ?? "9999"}`) ||
    (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99") ||
    Number(b.priority === "alta") - Number(a.priority === "alta") ||
    a.createdAt.localeCompare(b.createdAt),
  );
}

const byCompletedDesc = (items: Task[]): Task[] =>
  [...items].sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));

const selectedRowStyle = {
  outline: "2px solid var(--marker)",
  outlineOffset: "-2px",
  borderRadius: "225px 12px 255px 12px / 12px 255px 12px 225px",
} as const;

function postpone(update: ReturnType<typeof useData>["update"], task: Task, days: number) {
  const today = todayStr();
  update((d) => {
    const t = d.tasks.find((x) => x.id === task.id);
    if (t) {
      t.dueDate = addDays(today, days);
      t.snoozed = false;
      t.pinned = false;
    }
  }, days === 1 ? `Adiada para amanhã: ${task.title}` : `Adiada para a semana que vem: ${task.title}`);
}

function PostponeButtons({ task }: { task: Task }) {
  const { update } = useData();
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      <span className="flex items-center gap-1 text-[13px] font-bold text-[var(--muted)]">
        <ClockCounterClockwise size={15} aria-hidden />
        Adiar:
      </span>
      <button className="btn-ghost min-h-11 px-3 text-sm" onClick={() => postpone(update, task, 1)}>
        Amanhã
      </button>
      <button className="btn-ghost min-h-11 px-3 text-sm" onClick={() => postpone(update, task, 7)}>
        Semana que vem
      </button>
    </div>
  );
}

function TaskDetails({ task, part }: { task: Task; part: "subtasks" | "fields" }) {
  const { data, update } = useData();
  const [tagText, setTagText] = useState<string | null>(null);
  const [subTitle, setSubTitle] = useState("");
  const [notes, setNotes] = useState<string | null>(null);
  // fechar a folha no Esc/fundo sem blur não perde etiqueta/nota
  const pendingFields = useRef<{ tags: string | null; notes: string | null }>({
    tags: null,
    notes: null,
  });
  pendingFields.current = { tags: tagText, notes };
  useEffect(
    () => () => {
      const pending = pendingFields.current;
      if (pending.tags === null && pending.notes === null) return;
      update((d) => {
        const t = d.tasks.find((x) => x.id === task.id);
        if (!t) return;
        if (pending.tags !== null) {
          const nextTags = [...new Set(pending.tags.split(/[,\s]+/).map((x) => x.replace(/^#/, "").toLowerCase()).filter(Boolean))];
          t.tags = nextTags;
          if (d.settings.modules.casa) t.list = nextTags.includes("compras") ? "compras" : nextTags.includes("casa") ? "casa" : "geral";
        }
        if (pending.notes !== null) t.notes = pending.notes;
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const subtasks = task.subtasks ?? [];
  if (part === "fields") {
    return (
      <div className="space-y-2.5">
        <div className="grid gap-2.5 sm:grid-cols-2">
          {data.settings.modules.projetos && (
            <Field label="Projeto">
              <NotebookSelect label={`Projeto de ${task.title}`} value={task.projectId ?? ""}
                onChange={(v) => update((d) => { const t = d.tasks.find((x) => x.id === task.id); if (t) t.projectId = v || null; })}
                options={[{ value: "", label: "Sem projeto" }, ...data.projects.map((p) => ({ value: p.id, label: p.name }))]} />
            </Field>
          )}
          <Field label="Etiquetas">
            <input className="input" placeholder="Ex.: casa, urgente"
              value={tagText ?? (task.tags ?? []).join(", ")}
              onChange={(e) => setTagText(e.target.value)}
              onBlur={() => { if (tagText !== null) { const nextTags = [...new Set(tagText.split(/[,\s]+/).map((x) => x.replace(/^#/, "").toLowerCase()).filter(Boolean))]; update((d) => { const t = d.tasks.find((x) => x.id === task.id); if (t) { t.tags = nextTags; if (d.settings.modules.casa) t.list = nextTags.includes("compras") ? "compras" : nextTags.includes("casa") ? "casa" : "geral"; } }); setTagText(null); } }}
              aria-label={`Etiquetas de ${task.title}`} />
          </Field>
        </div>
        <Field label="Notas da tarefa">
          <input className="input" placeholder="Detalhes da tarefa…"
            value={notes ?? task.notes ?? ""}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => { if (notes !== null) { update((d) => { const t = d.tasks.find((x) => x.id === task.id); if (t) t.notes = notes; }); setNotes(null); } }}
            aria-label={`Notas de ${task.title}`} />
        </Field>
      </div>
    );
  }
  return (
    <div className="mt-3 space-y-2.5 border-t border-dashed border-[var(--pencil)] pt-3">
      {subtasks.length > 0 && (
        <ul className="divide-y divide-dashed divide-[var(--line)]">
          {subtasks.map((st) => (
            <li key={st.id} className="flex items-center gap-1 py-0.5 pl-1 pr-1.5 text-sm">
              <label className="flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--lavender-soft)]">
                <input
                  type="checkbox"
                  className="check-note"
                  checked={st.done}
                  aria-label={`Subtarefa ${st.title}`}
                  onChange={() =>
                    update((d) => {
                      const t = d.tasks.find((x) => x.id === task.id);
                      const sub = t?.subtasks.find((x) => x.id === st.id);
                      if (sub) sub.done = !sub.done;
                    })
                  }
                />
              </label>
              <span className={`min-w-0 flex-1 break-words font-semibold ${st.done ? "line-through text-[var(--muted)]" : ""}`}>{st.title}</span>
              <button
                className="btn-ghost min-h-11 min-w-11 px-2 !text-[var(--rose)]"
                aria-label={`Excluir subtarefa ${st.title}`}
                onClick={() =>
                  update((d) => {
                    const t = d.tasks.find((x) => x.id === task.id);
                    if (t) t.subtasks = t.subtasks.filter((x) => x.id !== st.id);
                  }, `Subtarefa excluída: ${st.title}`)
                }
              >
              <Trash size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!subTitle.trim()) return;
          update((d) => {
            const t = d.tasks.find((x) => x.id === task.id);
            if (t) t.subtasks = [...(t.subtasks ?? []), { id: uid(), title: subTitle.trim(), done: false }];
          });
          setSubTitle("");
        }}
      >
        <Field label="Nova subtarefa" className="min-w-0 flex-1">
          <input className="input" placeholder="Ex.: separar o material" value={subTitle}
            onChange={(e) => setSubTitle(e.target.value)} aria-label={`Nova subtarefa de ${task.title}`} />
        </Field>
        <button className="btn-ghost min-h-11 shrink-0 px-3.5 text-sm" type="submit">
          Adicionar subtarefa
        </button>
      </form>
    </div>
  );
}

function TaskMeta({
  task,
  showList = false,
  hideDate = false,
}: {
  task: Task;
  showList?: boolean;
  hideDate?: boolean;
}) {
  const { data } = useData();
  const today = todayStr();
  const tomorrow = addDays(today, 1);
  const project = data.settings.modules.projetos
    ? data.projects.find((p) => p.id === task.projectId)
    : undefined;
  const subs = task.subtasks ?? [];
  const tags = (task.tags ?? []).filter((t) => t !== "casa" && t !== "compras");
  const parts: string[] = [];
  if (task.done) {
    const doneDay = task.completedAt ? dataLocal(task.completedAt) : null;
    parts.push(doneDay ? `feita ${shortDate(doneDay)}` : "feita");
  } else if (task.dueDate && !hideDate) {
    const when = task.dueDate < today
      ? `atrasada · ${shortDate(task.dueDate)}`
      : task.dueDate === today
        ? "hoje"
        : task.dueDate === tomorrow
          ? "amanhã"
          : shortDate(task.dueDate);
    parts.push(task.dueTime ? `${when} às ${task.dueTime}` : when);
  } else if (task.dueTime) {
    parts.push(`às ${task.dueTime}`);
  }
  if (!task.done && task.pinned) parts.push("fixada pra hoje");
  if (!task.done && task.snoozed) parts.push("adiada");
  if (showList && task.list !== "geral") parts.push(LIST_LABEL[task.list]);
  if (project) parts.push(project.name);
  if (tags.length > 0) {
    parts.push(tags.slice(0, 2).map((t) => `#${t}`).join(" ") + (tags.length > 2 ? ` +${tags.length - 2}` : ""));
  }
  if (subs.length > 0) parts.push(`${subs.filter((x) => x.done).length}/${subs.length} subtarefas`);
  if (task.recurrence !== "nenhuma") parts.push(RECURRENCE_LABEL[task.recurrence].toLowerCase());
  if (task.notes) parts.push("tem notas");
  const alta = !task.done && task.priority === "alta";
  if (!alta && parts.length === 0) return null;
  return (
    <span className="mt-0.5 block break-words text-[13px] font-semibold text-[var(--muted)]">
      {alta && <span className="font-bold text-[var(--rose)]">prioridade alta{parts.length > 0 ? " · " : ""}</span>}
      {parts.join(" · ")}
    </span>
  );
}

function TaskRow({
  task,
  onOpen,
  selected = false,
  showList = false,
  hideDate = false,
}: {
  task: Task;
  onOpen: (t: Task) => void;
  selected?: boolean;
  showList?: boolean;
  hideDate?: boolean;
}) {
  const { data, update } = useData();
  const pinnedCount = data.tasks.filter((t) => t.pinned && !t.done).length;
  const today = todayStr();
  const canPostpone = !task.done && task.dueDate != null && task.dueDate <= today;

  return (
    <li
      data-task-row={task.id}
      className={`px-1 py-1.5 ${selected ? "bg-[var(--butter-soft)]" : ""}`}
      style={selected ? selectedRowStyle : undefined}
    >
      <div className="flex items-center gap-1">
        <label className="-ml-1 flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--lavender-soft)]">
          <input
            type="checkbox"
            className="check-note"
            checked={task.done}
            onChange={() => update((d) => toggleTask(d, task.id), task.done ? `Tarefa reaberta: ${task.title}` : `Tarefa concluída: ${task.title}`)}
            aria-label={task.done ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
          />
        </label>
        <button
          onClick={() => onOpen(task)}
          aria-haspopup="dialog"
          aria-current={selected ? "true" : undefined}
          aria-label={`Abrir tarefa ${task.title}${selected ? " (selecionada)" : ""}`}
          className="min-h-11 min-w-0 flex-1 basis-32 py-0.5 text-left"
        >
          <span className={`block break-words font-bold leading-snug hover:underline ${task.done ? "text-[var(--muted)]" : ""}`}>
            <span className="strike-draw" data-done={task.done || undefined}>{task.title}</span>
          </span>
          <TaskMeta task={task} showList={showList} hideDate={hideDate} />
        </button>
        {canPostpone && (
          <button
            className="btn-ghost min-h-11 shrink-0 px-3 text-sm"
            aria-label={`Adiar ${task.title} para amanhã`}
            title="Adiar para amanhã"
            onClick={() => postpone(update, task, 1)}
          >
            Amanhã
          </button>
        )}
        {!task.done && (
          <button
            className={`btn-ghost min-h-11 min-w-11 shrink-0 px-2 ${task.pinned ? "!border-[var(--pink)] !bg-[var(--pink-soft)] !text-[var(--pink)]" : "text-[var(--muted)]"}`}
            aria-pressed={task.pinned}
            aria-label={
              task.pinned
                ? `Desfixar ${task.title} de hoje`
                : pinnedCount >= PIN_LIMIT
                  ? `Fixar ${task.title} pra hoje. Já tem ${PIN_LIMIT} fixadas, desfixe uma pra trocar`
                  : `Fixar ${task.title} pra hoje`
            }
            title={task.pinned ? "Fixada pra hoje" : pinnedCount >= PIN_LIMIT ? `Já tem ${PIN_LIMIT} fixadas pra hoje. Desfixe uma pra trocar` : "Fixar pra hoje (top 3)"}
            onClick={() =>
              update((d) => {
                const t = d.tasks.find((x) => x.id === task.id);
                if (t) {
                  t.pinned = !t.pinned;
                  if (t.pinned) t.snoozed = false;
                }
              })
            }
            disabled={!task.pinned && pinnedCount >= PIN_LIMIT}
          >
            <PushPin size={18} aria-hidden />
          </button>
        )}
      </div>
    </li>
  );
}

function GroupedTaskList({
  tasks,
  onOpen,
  selectedId,
  showList = false,
}: {
  tasks: Task[];
  onOpen: (t: Task) => void;
  selectedId: string | null;
  showList?: boolean;
}) {
  const [showDone, setShowDone] = useState(false);
  const [showSnoozed, setShowSnoozed] = useState(false);
  const today = todayStr();
  const tomorrow = addDays(today, 1);
  const open = tasks.filter((t) => !t.done && !t.snoozed);
  const snoozed = tasks.filter((t) => !t.done && t.snoozed);
  const done = byCompletedDesc(tasks.filter((t) => t.done));
  const inGroup = sortGroupedTasks;
  const groups: { id: string; label: string; ritmo: string; items: Task[]; hideDate: boolean }[] = [
    { id: "atrasadas", label: "Atrasadas", ritmo: "resolver ou adiar", hideDate: true, items: inGroup(open.filter((t) => !t.pinned && t.dueDate != null && t.dueDate < today)) },
    { id: "hoje", label: "Hoje", ritmo: "pra hoje", hideDate: true, items: inGroup(open.filter((t) => t.pinned || t.dueDate === today)) },
    { id: "amanha", label: "Amanhã", ritmo: "pra amanhã", hideDate: true, items: inGroup(open.filter((t) => !t.pinned && t.dueDate === tomorrow)) },
    { id: "depois", label: "Depois", ritmo: "mais pra frente", hideDate: false, items: inGroup(open.filter((t) => !t.pinned && t.dueDate != null && t.dueDate > tomorrow)) },
    { id: "sem-data", label: "Sem data", ritmo: "quando der", hideDate: false, items: inGroup(open.filter((t) => !t.pinned && t.dueDate == null)) },
  ].filter((g) => g.items.length > 0);

  const recolhidas = (
    label: string,
    items: Task[],
    openState: boolean,
    setOpenState: (v: boolean) => void,
  ) => (
    <div className="border-t border-dashed border-[var(--pencil)] pt-3">
      <button
        className="btn-ghost min-h-11 px-3 text-sm"
        aria-expanded={openState}
        onClick={() => setOpenState(!openState)}
      >
        {label} ({items.length})
        {openState ? <CaretUp size={15} aria-hidden /> : <CaretDown size={15} aria-hidden />}
      </button>
      {openState && (
        <ul className="animate-rise mt-1 divide-y divide-dashed divide-[var(--line)]">
          {items.map((t) => (
            <TaskRow key={t.id} task={t} onOpen={onOpen} selected={t.id === selectedId} showList={showList} />
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {open.length === 0 && (done.length > 0 || snoozed.length > 0) && (
        <p className="flex items-center gap-2 text-sm font-semibold text-[var(--muted)]">
          <CheckCircle size={18} className="shrink-0 text-[var(--ink)] opacity-75" aria-hidden />
          Nada pra hoje. Tudo concluído ou adiado.
        </p>
      )}
      {groups.map((g) => (
        <div key={g.id}>
          <h2 className="section-hand mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="marker">{g.label}</span>
            <span className="num text-[13px] text-[var(--muted)]">
              {g.items.length} {g.items.length === 1 ? "tarefa" : "tarefas"} · {g.ritmo}
            </span>
          </h2>
          <ul className="divide-y divide-dashed divide-[var(--line)]">
            {g.items.map((t) => (
              <TaskRow key={t.id} task={t} onOpen={onOpen} selected={t.id === selectedId} showList={showList} hideDate={g.hideDate && !(t.pinned && t.dueDate !== today)} />
            ))}
          </ul>
        </div>
      ))}
      {snoozed.length > 0 && recolhidas("Adiadas", snoozed, showSnoozed, setShowSnoozed)}
      {done.length > 0 && recolhidas("Concluídas", done, showDone, setShowDone)}
    </div>
  );
}

function CheckoffRow({
  task,
  onOpen,
  selected = false,
}: {
  task: Task;
  onOpen: (t: Task) => void;
  selected?: boolean;
}) {
  const { update } = useData();
  const today = todayStr();
  const overdue = !task.done && task.dueDate != null && task.dueDate < today;
  return (
    <li
      data-task-row={task.id}
      className={`px-1 py-1 ${selected ? "bg-[var(--butter-soft)]" : ""}`}
      style={selected ? selectedRowStyle : undefined}
    >
      <div className="flex items-stretch gap-2">
        <button
          type="button"
          aria-pressed={task.done}
          aria-label={task.done ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
          title={task.done ? "Reabrir" : "Riscar da lista"}
          onClick={() =>
            update(
              (d) => toggleTask(d, task.id),
              task.done ? `Tarefa reaberta: ${task.title}` : `Riscado: ${task.title}`,
            )
          }
          className="pressable flex min-h-14 min-w-14 shrink-0 items-center justify-center rounded-full hover:bg-[var(--mint-soft)]"
        >
          <span
            aria-hidden
            className={`flex h-9 w-9 items-center justify-center rounded-full border-[2.5px] transition-colors ${
              task.done
                ? "border-transparent bg-[var(--viz-3)] text-[var(--ink)]"
                : "border-[var(--pencil)] bg-[var(--card)] text-transparent"
            }`}
          >
            <Check size={20} className={task.done ? "animate-pop" : undefined} />
          </span>
        </button>
        <button
          type="button"
          onClick={() => onOpen(task)}
          aria-haspopup="dialog"
          aria-current={selected ? "true" : undefined}
          aria-label={`Abrir tarefa ${task.title}${selected ? " (selecionada)" : ""}`}
          className="min-h-14 min-w-0 flex-1 px-1 py-1.5 text-left"
        >
          <span
            className={`block break-words text-base font-bold leading-snug hover:underline ${task.done ? "text-[var(--muted)]" : ""}`}
          >
            <span className="strike-draw" data-done={task.done || undefined}>{task.title}</span>
          </span>
          <TaskMeta task={task} />
        </button>
      </div>
      {overdue && (
        <div className="pb-1 pl-16">
          <PostponeButtons task={task} />
        </div>
      )}
    </li>
  );
}

function CasaCheckoff({
  tasks,
  filter,
  onOpen,
  selectedId,
}: {
  tasks: Task[];
  filter: ListFilter;
  onOpen: (t: Task) => void;
  selectedId: string | null;
}) {
  const { update } = useData();
  const [showDone, setShowDone] = useState(false);
  const open = tasks.filter((t) => !t.done);
  const done = byCompletedDesc(tasks.filter((t) => t.done));
  const progress = casaProgress(tasks, todayStr());
  const sections: { id: TaskList; label: string; icon: AppIcon; accent: Accent }[] = (
    [
      { id: "casa", label: "Casa", icon: House, accent: "peach" },
      { id: "compras", label: "Compras", icon: Carrot, accent: "butter" },
    ] as const
  ).filter((s) => filter === "casa-compras" || filter === s.id);
  const visibleSections = sections
    .map((section) => ({ section, items: open.filter((t) => t.list === section.id) }))
    .filter(({ items }) => items.length > 0);

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1.5 text-sm font-bold" role="status">
          {open.length === 0
            ? "Tudo feito."
            : `Faltam ${open.length} ${open.length === 1 ? "item" : "itens"}${progress.doneToday > 0 ? ` · ${progress.doneToday} de ${progress.doneToday + open.length} feitos hoje` : ""}`}
        </p>
        <ProgressBar label="Progresso de Casa & compras" ratio={progress.ratio} color="var(--viz-3)" />
      </div>

      {visibleSections.length > 0 && (
      <div className={visibleSections.length > 1 ? "grid items-start gap-4 lg:grid-cols-2 lg:gap-8" : undefined}>
        {visibleSections.map(({ section, items }) => {
          const SectionIcon = section.icon;
          return (
            <div key={section.id} className="min-w-0">
              <h2 className="section-hand mb-2 flex items-center gap-2">
                <SectionIcon size={19} className="shrink-0 text-[var(--ink)] opacity-75" aria-hidden />
                <span className="marker">{section.label}</span>
              </h2>
              <ul className="divide-y divide-dashed divide-[var(--line)]">
                {items.map((t) => (
                  <CheckoffRow key={t.id} task={t} onOpen={onOpen} selected={t.id === selectedId} />
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      )}

      {done.length > 0 && (
        <div className="border-t border-dashed border-[var(--pencil)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              className="btn-ghost min-h-11 px-3 text-sm"
              aria-expanded={showDone}
              onClick={() => setShowDone((v) => !v)}
            >
              
              Concluídas ({done.length})
              {showDone ? <CaretUp size={15} aria-hidden /> : <CaretDown size={15} aria-hidden />}
            </button>
            <button
              className="btn-ghost min-h-11 px-3 text-sm !text-[var(--rose)]"
              onClick={() => {
                const ids = new Set(done.map((t) => t.id));
                update(
                  (d) => {
                    d.tasks = d.tasks.filter((t) => !ids.has(t.id));
                  },
                  done.length === 1
                    ? "1 concluída limpa da lista"
                    : `${done.length} concluídas limpas da lista`,
                );
              }}
            >
              Limpar concluídas
            </button>
          </div>
          {showDone && (
            <ul className="animate-rise mt-1 divide-y divide-dashed divide-[var(--line)]">
              {done.map((t) => (
                <CheckoffRow key={t.id} task={t} onOpen={onOpen} selected={t.id === selectedId} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function KanbanCard({
  task,
  onMove,
  onOpen,
  onFocus,
  selected = false,
  visibleIds,
}: {
  task: Task;
  onMove: (task: Task, target: KanbanColumn) => void;
  onOpen: (t: Task) => void;
  onFocus: (t: Task) => void;
  selected?: boolean;
  visibleIds: ReadonlySet<string>;
}) {
  const { update } = useData();
  const column = columnOf(task);
  const otherColumns = KANBAN_COLUMNS.filter(
    (c) => c.id !== column && c.id !== "feito",
  );

  return (
    <li
      draggable
      onDragStart={(e) => {
        if ((e.target as HTMLElement).closest("[data-no-drag]")) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.setData("text/plain", task.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const draggedId = e.dataTransfer.getData("text/plain");
        if (!draggedId || draggedId === task.id) return;
        // metade de baixo = depois dele (senão último era inalcançável).
        const rect = e.currentTarget.getBoundingClientRect();
        const after = e.clientY > rect.top + rect.height / 2;
        update((d) => {
          const dragged = d.tasks.find((x) => x.id === draggedId);
          if (!dragged) return;
          if (columnOf(dragged) !== columnOf(task)) {
            moveTaskToColumn(d, draggedId, columnOf(task));
          }
          const column = columnOf(task);
          const ordered = sortColumnTasks(
            d.tasks.filter((x) => columnOf(x) === column && visibleIds.has(x.id)),
            column,
          ).filter((x) => x.id !== draggedId);
          const at = ordered.findIndex((x) => x.id === task.id);
          ordered.splice(at < 0 ? ordered.length : at + (after ? 1 : 0), 0, dragged);
          ordered.forEach((x, i) => {
            const real = d.tasks.find((y) => y.id === x.id);
            if (real) real.sortOrder = (i + 1) * 10;
          });
        });
      }}
      data-task-row={task.id}
      style={{
        borderRadius: "1.15rem 0.8rem 1.25rem 0.8rem / 0.8rem 1.25rem 0.8rem 1.15rem",
        ...(selected ? { outline: "2px solid var(--marker)", outlineOffset: "-2px" } : {}),
      }}
      className={`relative min-w-0 cursor-grab border-[1.5px] border-[var(--pencil)] bg-[var(--card)] p-2 shadow-[2.5px_3px_0_rgb(223_160_184/0.35)] transition-shadow active:cursor-grabbing hover:shadow-[var(--shadow)] ${selected ? "!bg-[var(--butter-soft)]" : ""}`}
    >
      <div className="flex items-center gap-0.5">
        <span title="Arraste para mover" aria-hidden className="-ml-1 shrink-0 cursor-grab">
          <DotsSixVertical size={18} className="text-[var(--muted)]" />
        </span>
        <label data-no-drag className="flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--lavender-soft)]">
          <input
            type="checkbox"
            className="check-note"
            checked={task.done}
            onChange={() =>
              update(
                (d) => toggleTask(d, task.id),
                task.done ? `Tarefa reaberta: ${task.title}` : `Tarefa concluída: ${task.title}`,
              )
            }
            aria-label={task.done ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
          />
        </label>
        {!task.done && (
          <button
            type="button"
            data-no-drag
            className="ml-auto min-h-11 px-2 font-hand text-lg leading-none text-[var(--muted)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4 hover:text-[var(--ink)]"
            aria-label={`Focar em ${task.title}`}
            title="Abrir o modo foco nesta tarefa"
            onClick={() => onFocus(task)}
          >
            focar
          </button>
        )}
        <span data-no-drag className={task.done ? "ml-auto" : undefined}>
        <MenuContexto
          label={`Mais ações de ${task.title}`}
          titulo={task.title}
          items={[
            ...otherColumns.map((col) => ({
              label: `Mover para ${col.label}`,
              icon: COLUMN_STYLE[col.id].icon,
              ariaLabel: `Mover ${task.title} para ${col.label}`,
              onClick: () => onMove(task, col.id),
            })),
            ...(column !== "feito"
              ? [
                  {
                    label: "Subir na coluna",
                    icon: ArrowUp,
                    ariaLabel: `Subir ${task.title} na coluna`,
                    onClick: () => update((d) => { reorderTaskInColumn(d, task.id, -1, todayStr(), visibleIds); }),
                  },
                  {
                    label: "Descer na coluna",
                    icon: ArrowDown,
                    ariaLabel: `Descer ${task.title} na coluna`,
                    onClick: () => update((d) => { reorderTaskInColumn(d, task.id, 1, todayStr(), visibleIds); }),
                  },
                ]
              : []),
            ...(!task.done
              ? [
                  {
                    label: "Adiar 1 semana",
                    icon: Calendar,
                    ariaLabel: `Adiar ${task.title} para a semana que vem`,
                    onClick: () => postpone(update, task, 7),
                  },
                ]
              : []),
            {
              label: "Excluir",
              icon: Trash,
              ariaLabel: `Excluir ${task.title}`,
              danger: true,
              onClick: () =>
                update((d) => {
                  d.tasks = d.tasks.filter((x) => x.id !== task.id);
                }, `Tarefa excluída: ${task.title}`),
            },
          ]}
        />
        </span>
      </div>
      <button
        onClick={() => onOpen(task)}
        aria-haspopup="dialog"
        aria-current={selected ? "true" : undefined}
        aria-label={`Abrir tarefa ${task.title}${selected ? " (selecionada)" : ""}`}
        className="min-h-11 w-full min-w-0 px-1 py-1 text-left"
      >
        <span className={`block break-words font-bold leading-snug hover:underline ${task.done ? "text-[var(--muted)]" : ""}`}>
          <span className="strike-draw" data-done={task.done || undefined}>{task.title}</span>
        </span>
        <TaskMeta task={task} showList />
      </button>
    </li>
  );
}

function KanbanBoard({
  tasks,
  onOpen,
  onFocus,
  selectedId,
}: {
  tasks: Task[];
  onOpen: (t: Task) => void;
  onFocus: (t: Task) => void;
  selectedId: string | null;
}) {
  const { data, update } = useData();
  const [dragOver, setDragOver] = useState<KanbanColumn | null>(null);
  const [showAllDone, setShowAllDone] = useState(false);

  function move(task: Task, target: KanbanColumn) {
    if (columnOf(task) === target) return;
    update((d) => {
      moveTaskToColumn(d, task.id, target);
    }, target === "depois" ? `Tarefa adiada para depois: ${task.title}` : undefined);
  }

  function moveToEnd(task: Task, target: KanbanColumn) {
    const sameColumn = columnOf(task) === target;
    update(
      (d) => {
        moveTaskToColumnEnd(d, task.id, target);
      },
      !sameColumn && target === "depois"
        ? `Tarefa adiada para depois: ${task.title}`
        : undefined,
    );
  }

  return (
    // dragend borbulha: cancelar limpa o destaque preso.
    <div className="@container" onDragEnd={() => setDragOver(null)}>
      <p className="mb-3 px-0.5 text-[13px] font-semibold text-[var(--muted)]">
        Mover de coluna muda o prazo.
      </p>
      {tasks.length === 0 ? (
        <p role="status" className="flex items-center gap-2 text-sm font-semibold text-[var(--muted)]">
          <CheckCircle size={18} className="shrink-0 text-[var(--ink)] opacity-75" aria-hidden />
          Nenhuma tarefa neste filtro. Adicione pelo campo acima ou limpe os filtros.
        </p>
      ) : (
      <div className="grid grid-cols-1 gap-3 @[36rem]:grid-cols-2 @[58rem]:grid-cols-4">
        {KANBAN_COLUMNS.map((col) => {
          const columnTasks = sortColumnTasks(
            tasks.filter((t) => columnOf(t) === col.id),
            col.id,
          );
          const { icon: ColIcon } = COLUMN_STYLE[col.id];
          return (
            <section
              key={col.id}
              aria-label={`Coluna ${col.label}`}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                setDragOver(col.id);
              }}
              onDragLeave={(e) => {
                // dragleave de filho não limpa; só sair de verdade.
                if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                setDragOver((c) => (c === col.id ? null : c));
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(null);
                const id = e.dataTransfer.getData("text/plain");
                const task = data.tasks.find((t) => t.id === id);
                if (task) moveToEnd(task, col.id);
              }}
              className="min-w-0 border-[1.5px] border-dashed border-[var(--pencil)] bg-[color-mix(in_srgb,var(--surface)_55%,transparent)] p-2 transition-colors"
              style={{
                borderRadius: "1.15rem 0.8rem 1.25rem 0.8rem / 0.8rem 1.25rem 0.8rem 1.15rem",
                ...(dragOver === col.id
                  ? { borderColor: "var(--pink)", borderStyle: "solid", background: "var(--pink-soft)" }
                  : {}),
              }}
            >
              <h2 className="flex items-center gap-2 px-1 pb-2 pt-0.5">
                <ColIcon size={21} className="shrink-0 text-[var(--ink)] opacity-75" aria-hidden />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="section-hand block leading-tight"><span className="marker">{col.label}</span></span>
                  <span className="block text-xs font-semibold text-[var(--muted)]">{col.hint}</span>
                </span>
                {columnTasks.length > 0 && (
                  <span className="num shrink-0 border-[1.5px] border-[var(--pencil)] bg-[var(--card)] px-2 py-0.5 text-[13px] font-bold [border-radius:225px_10px_255px_10px/10px_255px_10px_225px]">
                    {columnTasks.length}
                  </span>
                )}
              </h2>
              {columnTasks.length === 0 ? (
                <p className="px-1 py-1 font-hand text-base leading-tight text-[var(--muted)]">
                  {col.id === "hoje"
                    ? "Nada para hoje."
                    : col.id === "amanha"
                      ? "Nada para amanhã."
                      : col.id === "depois"
                        ? "Nada pra depois."
                        : "Nada concluído ainda."}
                </p>
              ) : (
                <>
                  <ul className="space-y-2.5">
                    {(col.id === "feito" && !showAllDone ? columnTasks.slice(0, 8) : columnTasks).map((t) => (
                      <KanbanCard key={t.id} task={t} onMove={move} onOpen={onOpen} onFocus={onFocus} selected={t.id === selectedId} visibleIds={new Set(tasks.map((x) => x.id))} />
                    ))}
                  </ul>
                  {col.id === "feito" && columnTasks.length > 8 && (
                    <button
                      type="button"
                      className="btn-ghost mt-2 min-h-11 px-3 text-sm"
                      aria-expanded={showAllDone}
                      onClick={() => setShowAllDone((v) => !v)}
                    >
                      {showAllDone ? "ver menos" : `ver mais ${columnTasks.length - 8} concluídas`}
                    </button>
                  )}
                </>
              )}
            </section>
          );
        })}
      </div>
      )}
    </div>
  );
}

export function Tarefas({ openItemId = null, onConsumeItem, vista, onVista }: {
  openItemId?: string | null;
  onConsumeItem?: (id: string) => void;
  vista?: string | null;
  onVista?: (vista: string) => void;
} = {}) {
  const { data, update, demo } = useData();
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [priority, setPriority] = useState<Priority>("media");
  const [recurrence, setRecurrence] = useState<Recurrence>("nenhuma");
  const [list, setList] = useState<TaskList>("geral");
  const [listTouched, setListTouched] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  // preferência antiga migra: "kanban"/"lista"/"casa".
  const [initialView] = useState<View>(() => {
    if (vista === "lista" || vista === "kanban") return vista;
    if (vista === "casa") return data.settings.modules.casa ? "casa" : "lista";
    try {
      const saved = demo ? "" : localStorage.getItem(VIEW_KEY) ?? "";
      const [savedView, savedFilter] = saved.split(":");
      const casaOn = data.settings.modules.casa;
      if (savedView === "casa" || (savedView === "lista" && isCasaFilter(savedFilter as ListFilter))) {
        return casaOn ? "casa" : "lista";
      }
      return savedView === "kanban" ? "kanban" : "lista";
    } catch {
      return "lista";
    }
  });
  const [view, setView] = useState<View>(initialView);
  const [filters, setFilters] = useState<TaskFilters>(DEFAULT_FILTERS);
  const [newProjectId, setNewProjectId] = useState("");
  const [newTags, setNewTags] = useState("");
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [filterSheet, setFilterSheet] = useState(false);
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const openTask = data.tasks.find((t) => t.id === openTaskId) ?? null;
  useEffect(() => {
    if (openItemId && data.tasks.some((t) => t.id === openItemId)) {
      setOpenTaskId(openItemId);
      onConsumeItem?.(openItemId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openItemId, data.tasks]);
  /* sem filtrar done: concluir no foco não desmonta o overlay */
  const focusTask = data.tasks.find((t) => t.id === focusTaskId) ?? null;

  function openFocus(task: Task) {
    setOpenTaskId(null);
    setFocusTaskId(task.id);
  }

  useEffect(() => {
    if (demo) return;
    try {
      localStorage.setItem(VIEW_KEY, `${view}:todas`);
    } catch {
    }
  }, [view, demo]);

  useEffect(() => {
    setList(initialView === "casa" ? "casa" : "geral");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const parsed = parseCapture(title.trim(), todayStr());
    const fromParser = parsed.kind === "tarefa" ? parsed : null;
    const fromEvent = parsed.kind === "evento" ? parsed : null;
    const manualTags = newTags.split(/[,\s]+/).map((x) => x.replace(/^#/, "").toLowerCase()).filter(Boolean);
    // Casa desligada: tudo cai na geral, senão a tarefa some.
    const effectiveList: TaskList = !data.settings.modules.casa
      ? "geral"
      : listTouched
        ? list
        : manualTags.includes("compras")
          ? "compras"
          : manualTags.includes("casa")
            ? "casa"
            : view === "casa"
              ? (fromParser?.list === "compras" ? "compras" : "casa")
              : (fromParser?.list ?? list);
    const finalTitle = fromParser?.title ?? fromEvent?.title ?? title.trim();
    let projectId = data.settings.modules.projetos ? newProjectId || null : null;
    update((d) => {
      if (!projectId && fromParser?.projectName && d.settings.modules.projetos) {
        const found = d.projects.find((x) => x.name.toLowerCase() === fromParser.projectName!.toLowerCase());
        if (found) projectId = found.id;
        else {
          projectId = uid();
          d.projects.push({ id: projectId, name: fromParser.projectName, description: "", status: "ideia", progress: 0, deadline: null, color: "#f5a26b", icon: "pasta", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
        }
      }
      d.tasks.push({
        id: uid(),
        title: finalTitle,
        done: false,
        priority,
        dueDate: dueDate || fromParser?.date || fromEvent?.date || null,
        dueTime: dueTime || fromParser?.time || fromEvent?.time || null,
        pinned: false,
        list: effectiveList,
        recurrence: recurrence !== "nenhuma" ? recurrence : (fromParser?.recurrence ?? fromEvent?.recurrence ?? "nenhuma"),
        completedAt: null,
        createdAt: new Date().toISOString(),
        subtasks: [],
        notes: "",
        sortOrder: 0,
        snoozed: false,
        projectId,
        tags: [...new Set([
          ...manualTags.filter((t) => t !== "casa" && t !== "compras"),
          ...(fromParser?.tags ?? []).filter((t) => t !== "casa" && t !== "compras"),
          ...(effectiveList === "geral" ? [] : [effectiveList]),
        ])],
      });
    }, effectiveList === "geral"
      ? `Tarefa adicionada: ${finalTitle}`
      : `Adicionado em Casa & compras · ${LIST_LABEL[effectiveList]}: ${finalTitle}`);
    setTitle("");
    setDueDate("");
    setDueTime("");
    setPriority("media");
    setRecurrence("nenhuma");
    setList(view === "casa" ? "casa" : "geral");
    setListTouched(false);
    setNewProjectId("");
    setNewTags("");
    setShowDetails(false);
  }
  const addPreview = title.trim() ? parseCapture(title.trim(), todayStr()) : null;

  const sortTasks = (tasks: Task[]) =>
    [...tasks].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      const ordem = (t: Task) =>
        t.sortOrder && t.sortOrder > 0 ? t.sortOrder : Number.MAX_SAFE_INTEGER;
      if (ordem(a) !== ordem(b)) return ordem(a) - ordem(b);
      const byDue = `${a.dueDate ?? "9999"}${a.dueTime ?? ""}`.localeCompare(
        `${b.dueDate ?? "9999"}${b.dueTime ?? ""}`,
      );
      return byDue !== 0 ? byDue : a.createdAt.localeCompare(b.createdAt);
    });

  const casaOn = data.settings.modules.casa;
  const projetosOn = data.settings.modules.projetos;
  const allTags = [...new Set(data.tasks.flatMap((t) => t.tags ?? []))].sort();
  const activeView: View = view === "casa" && !casaOn ? "lista" : view;
  const activeListFilter: ListFilter = activeView === "casa" ? "casa-compras" : "todas";
  const matchesFilters = (t: Task) =>
    matchesListFilter(t, activeListFilter, casaOn) &&
    (!projetosOn || !filters.projectId || t.projectId === filters.projectId) &&
    (!filters.tag || (t.tags ?? []).includes(filters.tag)) &&
    (!filters.priority || t.priority === filters.priority);
  const visibleTasks = sortTasks(data.tasks.filter(matchesFilters));
  const casaMode = activeView === "casa";

  // filtro que sumiu limpa, senão lista vazia sem desfazer.
  const tagFilterGone = Boolean(filters.tag) && !allTags.includes(filters.tag);
  const projectFilterGone =
    Boolean(filters.projectId) && !data.projects.some((p) => p.id === filters.projectId);
  useEffect(() => {
    if (!tagFilterGone && !projectFilterGone) return;
    setFilters((f) => ({
      ...f,
      tag: tagFilterGone ? "" : f.tag,
      projectId: projectFilterGone ? "" : f.projectId,
    }));
  }, [tagFilterGone, projectFilterGone]);

  const selectableTasks: Task[] = (() => {
    if (activeView === "kanban") {
      return KANBAN_COLUMNS.filter((c) => c.id !== "feito").flatMap((c) =>
        sortColumnTasks(visibleTasks.filter((t) => columnOf(t) === c.id), c.id),
      ).filter((t) => !t.done);
    }
    if (casaMode) {
      return (["casa", "compras"] as const).flatMap((list) =>
        visibleTasks.filter((t) => !t.done && t.list === list),
      );
    }
    const today = todayStr();
    const tomorrow = addDays(today, 1);
    const open = visibleTasks.filter((t) => !t.done && !t.snoozed);
    return [
      ...sortGroupedTasks(open.filter((t) => !t.pinned && t.dueDate != null && t.dueDate < today)),
      ...sortGroupedTasks(open.filter((t) => t.pinned || t.dueDate === today)),
      ...sortGroupedTasks(open.filter((t) => !t.pinned && t.dueDate === tomorrow)),
      ...sortGroupedTasks(open.filter((t) => !t.pinned && t.dueDate != null && t.dueDate > tomorrow)),
      ...sortGroupedTasks(open.filter((t) => !t.pinned && t.dueDate == null)),
    ];
  })();

  useEffect(() => {
    if (selectedTaskId && !selectableTasks.some((t) => t.id === selectedTaskId)) {
      setSelectedTaskId(null);
    }
  });

  useEffect(() => {
    if (!selectedTaskId) return;
    document
      .querySelector(`[data-task-row="${CSS.escape(selectedTaskId)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selectedTaskId]);

  /* atalhos reconferem digitação/overlay aqui */
  const shortcutRef = useRef({ selectableTasks, selectedTaskId, openTaskId, filterSheet, focusTaskId });
  shortcutRef.current = { selectableTasks, selectedTaskId, openTaskId, filterSheet, focusTaskId };
  useEffect(() => {
    const typingIn = (el: EventTarget | null) =>
      el instanceof HTMLElement &&
      Boolean(el.closest('input, textarea, select, [contenteditable="true"]'));
    const onShortcut = (event: Event) => {
      const detail = (event as CustomEvent).detail as
        | { action?: string; direction?: number }
        | undefined;
      if (!detail?.action) return;
      if (typingIn(event.target) || typingIn(document.activeElement)) return;
      const { selectableTasks: tasks, selectedTaskId: selectedId, openTaskId: openId, filterSheet: filtering, focusTaskId: focusing } =
        shortcutRef.current;
      if (openId || filtering || focusing) return;
      const selectedIndex = tasks.findIndex((t) => t.id === selectedId);
      if (detail.action === "move-selection") {
        if (tasks.length === 0) return;
        const direction = detail.direction != null && detail.direction < 0 ? -1 : 1;
        const next =
          selectedIndex < 0
            ? direction > 0
              ? 0
              : tasks.length - 1
            : Math.min(tasks.length - 1, Math.max(0, selectedIndex + direction));
        setSelectedTaskId(tasks[next].id);
      } else if (detail.action === "complete-task") {
        const today = todayStr();
        const target =
          (selectedIndex >= 0 ? tasks[selectedIndex] : undefined) ??
          tasks.find((t) => t.dueDate != null && t.dueDate <= today);
        if (!target) return;
        update(
          (d) => toggleTask(d, target.id),
          `Tarefa concluída: ${target.title}`,
        );
        if (selectedIndex >= 0) {
          const next = tasks[selectedIndex + 1] ?? tasks[selectedIndex - 1] ?? null;
          setSelectedTaskId(next?.id ?? null);
        }
      } else if (detail.action === "activate") {
        /* Enter com botão focado já é o clique nativo */
        const active = document.activeElement;
        if (
          active instanceof HTMLElement &&
          active.closest('button, a, summary, [role="button"]')
        ) {
          return;
        }
        if (selectedIndex >= 0) setOpenTaskId(tasks[selectedIndex].id);
      }
    };
    window.addEventListener("polenca-shortcut", onShortcut);
    return () => window.removeEventListener("polenca-shortcut", onShortcut);
  }, [update]);
  const activeFilterCount = [projetosOn ? filters.projectId : "", filters.tag, filters.priority].filter(Boolean).length;
  const filtersActive = activeFilterCount > 0;

  const tabs: { id: View; label: string }[] = [
    { id: "lista", label: "Lista" },
    { id: "kanban", label: "Quadro" },
    ...(casaOn ? [{ id: "casa" as const, label: "Casa & compras" }] : []),
  ];
  function changeView(next: View) {
    setView(next);
    setList(next === "casa" ? "casa" : "geral");
    setListTouched(false);
  }
  useEffect(() => { onVista?.(activeView); }, [activeView]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if ((vista === "lista" || vista === "kanban" || vista === "casa") && vista !== activeView) changeView(vista);
  }, [vista]); // eslint-disable-line react-hooks/exhaustive-deps
  function clearFilters() {
    setFilters(DEFAULT_FILTERS);
  }
  // lista de verdade do add(), pra prévia não mentir.
  const previewTags = newTags.split(/[,\s]+/).map((x) => x.replace(/^#/, "").toLowerCase()).filter(Boolean);
  const effectiveListPreview: TaskList = !casaOn
    ? "geral"
    : listTouched
      ? list
      : previewTags.includes("compras")
        ? "compras"
        : previewTags.includes("casa")
          ? "casa"
          : view === "casa"
            ? (addPreview?.kind === "tarefa" && addPreview.list === "compras" ? "compras" : "casa")
            : (addPreview?.kind === "tarefa" ? addPreview.list : list);
  const detailChips: string[] = [
    ...(dueDate ? [dueDate === todayStr() ? "Hoje" : shortDate(dueDate)] : []),
    ...(dueTime ? [dueTime] : []),
    ...(priority !== "media" ? [PRIORITY_LABEL[priority]] : []),
    ...(recurrence !== "nenhuma" ? [RECURRENCE_LABEL[recurrence]] : []),
    ...(effectiveListPreview !== defaultListFor(activeListFilter) ? [LIST_LABEL[effectiveListPreview]] : []),
    ...(previewTags.length ? [`${previewTags.length} etiqueta${previewTags.length === 1 ? "" : "s"}`] : []),
  ];
  const formExpanded = inputFocused || title.trim().length > 0 || showDetails;

  return (
    <div className={`mx-auto w-full space-y-4 ${activeView === "kanban" ? "max-w-[1280px]" : "max-w-4xl"}`}>
      <div className="mx-auto w-full max-w-4xl">
        <PageHeader title="Tarefas" subtitle="Hoje primeiro." />
      </div>
      <section className="card animate-rise mx-auto w-full max-w-4xl" style={{ padding: "0.75rem" }} aria-label="Adicionar tarefa">
        <form
          onSubmit={add}
          onFocus={() => setInputFocused(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setInputFocused(false);
            }
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="nova-tarefa" className="sr-only">
              Nova tarefa
            </label>
            <input
              id="nova-tarefa"
              className="input min-h-11 min-w-44 flex-1"
              placeholder={
                isCasaFilter(activeListFilter)
                  ? "Adicionar à Casa & compras…"
                  : "Nova tarefa… ex.: prova sexta 10h"
              }
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            {formExpanded && (
              <button
                type="button"
                className="btn-ghost ml-auto min-h-11 shrink-0 px-3 text-sm"
                aria-expanded={showDetails}
                onClick={() => setShowDetails((v) => !v)}
              >
                Detalhes
                {showDetails ? <CaretUp size={15} aria-hidden /> : <CaretDown size={15} aria-hidden />}
              </button>
            )}
            <button type="submit" className="btn min-h-11 shrink-0 justify-center px-3.5 max-sm:ml-auto" aria-label="Adicionar tarefa">
              Adicionar
            </button>
          </div>
          {formExpanded && !showDetails && detailChips.length > 0 && (
            <p className="animate-rise mt-2 text-[13px] font-semibold text-[var(--muted)]">
              Vai para {LIST_LABEL[effectiveListPreview]} · {detailChips.join(" · ")}
            </p>
          )}
          {addPreview && addPreview.kind === "tarefa" && (addPreview.date || addPreview.tags.length > 0 || addPreview.recurrence !== "nenhuma" || addPreview.list !== "geral") && (
            <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-[var(--muted)]" role="status">
              <span className="marker shrink-0">Vai virar</span>{" "}
              <span className="min-w-0 break-words">{addPreview.summary}</span>
            </p>
          )}
          {addPreview && addPreview.kind !== "tarefa" && (
            <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-[var(--muted)]" role="status">
              <span className="marker shrink-0">Vai virar</span>{" "}
              <span className="min-w-0 break-words">
                {addPreview.kind === "evento"
                  ? `Tarefa: ${addPreview.title} · ${shortDate(addPreview.date)}${addPreview.time ? ` às ${addPreview.time}` : ""}`
                  : `Tarefa: ${title.trim()}`}
              </span>
            </p>
          )}
          {showDetails && (
            <div className="animate-rise mt-2.5 grid gap-2.5 sm:grid-cols-2">
              <DateField label="Data (opcional)" value={dueDate} onChange={setDueDate} shortcut="amanha" />
              <TimeField label="Hora (opcional, 24h)" value={dueTime} onChange={setDueTime} />
              <Field label="Prioridade">
                <NotebookSelect label="Prioridade" value={priority} onChange={(v) => setPriority(v as Priority)}
                  options={[
                    { value: "alta", label: "Prioridade alta" },
                    { value: "media", label: "Prioridade média" },
                    { value: "baixa", label: "Prioridade baixa" },
                  ]} />
              </Field>
              <Field label="Repetição">
                <NotebookSelect label="Repetição" value={recurrence} onChange={(v) => setRecurrence(v as Recurrence)}
                  options={[
                    { value: "nenhuma", label: "Não repete" },
                    { value: "diaria", label: "Repete todo dia" },
                    { value: "semanal", label: "Repete toda semana" },
                    { value: "mensal", label: "Repete todo mês" },
                  ]} />
              </Field>
              <Field label="Lista">
                <NotebookSelect label="Lista" value={effectiveListPreview}
                  onChange={(v) => { setList(v as TaskList); setListTouched(true); }}
                  options={[
                    { value: "geral", label: "Lista geral" },
                    ...(casaOn
                      ? [
                          { value: "casa", label: "Casa" },
                          { value: "compras", label: "Compras" },
                        ]
                      : []),
                  ]} />
              </Field>
              {projetosOn && (
                <Field label="Projeto">
                  <NotebookSelect label="Projeto da tarefa" value={newProjectId} onChange={setNewProjectId}
                    options={[{ value: "", label: "Sem projeto" }, ...data.projects.map((p) => ({ value: p.id, label: p.name }))]} />
                </Field>
              )}
              <Field label="Etiquetas" className="sm:col-span-2">
                <input className="input" placeholder="Ex.: casa, urgente" value={newTags} onChange={(e) => setNewTags(e.target.value)} aria-label="Etiquetas da tarefa" />
              </Field>
            </div>
          )}
        </form>
      </section>

      <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center gap-x-3 gap-y-2">
        <SubTabs tabs={tabs} value={activeView} onChange={(id) => changeView(id as View)} label="Modo de visualização das tarefas" />
        <button
          type="button"
          className="btn-ghost ml-auto min-h-11 px-3 text-sm"
          aria-haspopup="dialog"
          onClick={() => setFilterSheet(true)}
        >
          Filtrar{activeFilterCount > 0 ? ` · ${activeFilterCount} ativo${activeFilterCount > 1 ? "s" : ""}` : ""}
        </button>
        {filtersActive && (
          <button className="btn-ghost min-h-11 px-3 text-sm" onClick={clearFilters}>
            Limpar filtros
          </button>
        )}
        <span className="sr-only" role="status">
          Mostrando {visibleTasks.filter((t) => !t.done).length} abertas e {visibleTasks.filter((t) => t.done).length} concluídas
        </span>
      </div>
      {filterSheet && (
        <Sheet title="Filtrar tarefas" onClose={() => setFilterSheet(false)}>
          <div className="space-y-3">
            {projetosOn && (
              <Field label="Projeto">
                <NotebookSelect label="Filtrar por projeto" value={filters.projectId}
                  onChange={(v) => setFilters((f) => ({ ...f, projectId: v }))}
                  options={[{ value: "", label: "Todos os projetos" }, ...data.projects.map((p) => ({ value: p.id, label: p.name }))]} />
              </Field>
            )}
            <Field label="Etiqueta">
              <NotebookSelect label="Filtrar por etiqueta" value={filters.tag}
                onChange={(v) => setFilters((f) => ({ ...f, tag: v }))}
                options={[{ value: "", label: "Todas as etiquetas" }, ...allTags.map((tag) => ({ value: tag, label: `#${tag}` }))]} />
            </Field>
            <div>
              <span className="field-label">Prioridade</span>
              <ChoiceChips label="Filtrar por prioridade"
                options={[
                  { id: "", label: "Qualquer" },
                  { id: "alta", label: "Alta" },
                  { id: "media", label: "Média" },
                  { id: "baixa", label: "Baixa" },
                ]}
                value={filters.priority}
                onChange={(v) => setFilters((f) => ({ ...f, priority: v as TaskFilters["priority"] }))} />
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" className="btn min-h-11 px-5" onClick={() => setFilterSheet(false)}>
                 Ver tarefas
              </button>
              {filtersActive && (
                <button type="button" className="btn-ghost min-h-11 px-4" onClick={clearFilters}>
                  Limpar filtros
                </button>
              )}
            </div>
          </div>
        </Sheet>
      )}

      {activeView === "kanban" ? (
        <section className="animate-rise" aria-label="Quadro de tarefas">
          <KanbanBoard tasks={visibleTasks} onOpen={(t) => setOpenTaskId(t.id)} onFocus={openFocus} selectedId={selectedTaskId} />
        </section>
      ) : casaMode ? (
        <section className="card animate-rise" aria-label="Casa & compras">
          {visibleTasks.length === 0 ? (
            <Empty
              icon={House}
              accent="peach"
              text={
                filtersActive
                  ? "Nada aqui com esse filtro."
                  : "Nada aqui ainda. Adicione pelo campo acima."
              }
            />
          ) : (
            <CasaCheckoff tasks={visibleTasks} filter={activeListFilter} onOpen={(t) => setOpenTaskId(t.id)} selectedId={selectedTaskId} />
          )}
        </section>
      ) : (
        <section className="card animate-rise" aria-label="Lista de tarefas">
          {visibleTasks.length === 0 ? (
            <Empty
              icon={CheckCircle}
              accent="mint"
              text={
                filtersActive
                  ? "Nenhuma tarefa com esse filtro."
                  : "Nenhuma tarefa ainda. Adicione pelo campo acima."
              }
              hint={filtersActive ? undefined : "A data pode ficar pra depois."}
            />
          ) : (
            <GroupedTaskList
              tasks={visibleTasks}
              onOpen={(t) => setOpenTaskId(t.id)}
              selectedId={selectedTaskId}
              showList={activeListFilter === "todas"}
            />
          )}
        </section>
      )}
      {openTask && (
        <TaskSheet task={openTask} onClose={() => setOpenTaskId(null)} onFocus={openFocus} />
      )}
      {focusTask && (
        <ModoFoco
          key={focusTask.id}
          task={focusTask}
          minutes={25}
          onExit={() => setFocusTaskId(null)}
        />
      )}
    </div>
  );
}

function TaskSheet({
  task,
  onClose,
  onFocus,
}: {
  task: Task;
  onClose: () => void;
  onFocus: (t: Task) => void;
}) {
  const { data, update } = useData();
  const today = todayStr();
  const overdue = !task.done && task.dueDate != null && task.dueDate < today;
  const pinnedCount = data.tasks.filter((t) => t.pinned && !t.done).length;
  const [title, setTitle] = useState(task.title);
  function patch(changes: Partial<Task>, toast?: string) {
    update((d) => {
      const t = d.tasks.find((x) => x.id === task.id);
      if (t) Object.assign(t, changes);
    }, toast);
  }
  return (
    <Sheet title="Tarefa" subtitle={task.done ? "Concluída" : task.snoozed ? "Adiada" : overdue ? "Atrasada" : "Aberta"} onClose={onClose}>
      <div className="space-y-3">
        <Field label="Título da tarefa">
          <input className="input" value={title} required aria-label="Título da tarefa"
            onChange={(e) => { setTitle(e.target.value); if (e.target.value.trim()) patch({ title: e.target.value.trim() }); }}
            onBlur={() => setTitle(task.title)} />
        </Field>
        <p className="text-[13px] font-semibold text-[var(--muted)]">Salva sozinho.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <DateField label="Data (opcional)" value={task.dueDate ?? ""} onChange={(v) => patch({ dueDate: v || null })} shortcut="amanha" />
          <TimeField label="Hora (opcional, 24h)" value={task.dueTime ?? ""} onChange={(v) => patch({ dueTime: v || null })} />
        </div>
      </div>

      <TaskDetails task={task} part="subtasks" />

      <div className="mt-3">
        <VerMais
          label="Mais detalhes"
          openLabel="Menos detalhes"
          defaultOpen={Boolean(task.projectId || (task.tags ?? []).some((t) => t !== "casa" && t !== "compras") || task.notes)}
        >
          <div className="space-y-3">
            <ChoiceChips
              label="Prioridade"
              options={[
                { id: "alta", label: "Alta" },
                { id: "media", label: "Média" },
                { id: "baixa", label: "Baixa" },
              ]}
              value={task.priority}
              onChange={(id) => patch({ priority: id })}
            />
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Lista">
                <NotebookSelect label="Lista" value={task.list}
                  onChange={(v) => { const next = v as TaskList; patch({ list: next, tags: [...new Set([...(task.tags ?? []).filter((t) => t !== "casa" && t !== "compras"), ...(next === "geral" ? [] : [next])])] }); }}
                  options={[
                    { value: "geral", label: "Lista geral" },
                    ...(data.settings.modules.casa || task.list !== "geral"
                      ? [
                          { value: "casa", label: "Casa" },
                          { value: "compras", label: "Compras" },
                        ]
                      : []),
                  ]} />
              </Field>
              <Field label="Repetição">
                <NotebookSelect label="Repetição" value={task.recurrence} onChange={(v) => patch({ recurrence: v as Recurrence })}
                  options={[
                    { value: "nenhuma", label: "Não repete" },
                    { value: "diaria", label: "Todo dia" },
                    { value: "semanal", label: "Toda semana" },
                    { value: "mensal", label: "Todo mês" },
                  ]} />
              </Field>
            </div>
            <TaskDetails task={task} part="fields" />
          </div>
        </VerMais>
      </div>

      {!task.done && <PostponeButtons task={task} />}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-dashed border-[var(--pencil)] pt-4">
        <button
          className="btn min-h-11 px-4 text-sm"
          onClick={() => {
            update((d) => toggleTask(d, task.id), task.done ? `Tarefa reaberta: ${task.title}` : `Tarefa concluída: ${task.title}`);
            onClose();
          }}
        >
           {task.done ? "Reabrir" : "Concluir"}
        </button>
        {!task.done && (
          <button
            type="button"
            className="btn-ghost min-h-11 px-4 text-sm"
            aria-label={`Focar em ${task.title}`}
            title="Abrir o modo foco nesta tarefa"
            onClick={() => onFocus(task)}
          >
            Focar
          </button>
        )}
        {!task.done && (
          <button
            className="btn-ghost min-h-11 px-4 text-sm"
            aria-pressed={task.pinned}
            disabled={!task.pinned && pinnedCount >= PIN_LIMIT}
            onClick={() => patch(task.pinned ? { pinned: false } : { pinned: true, snoozed: false })}
          >
             {task.pinned ? "Desfixar de hoje" : "Fixar pra hoje"}
          </button>
        )}
        <button
          className="btn-danger min-h-11 px-4 text-sm"
          onClick={() => {
            update((d) => {
              d.tasks = d.tasks.filter((x) => x.id !== task.id);
            }, `Tarefa excluída: ${task.title}`);
            onClose();
          }}
        >
          Excluir tarefa
        </button>
      </div>
      {!task.done && !task.pinned && pinnedCount >= PIN_LIMIT && (
        <p className="mt-2 text-sm font-semibold text-[var(--muted)]">
          Já tem {PIN_LIMIT} fixadas pra hoje. Desfixe uma pra trocar.
        </p>
      )}
    </Sheet>
  );
}
