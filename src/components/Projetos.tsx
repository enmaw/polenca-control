"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Folder,
  ListChecks,
  Note as NoteIcon,
  Sparkle,
  Target,
} from "./icons";
import { PASTEL_COLORS } from "./icons";
import { toggleTask } from "@/lib/actions";
import { todayStr } from "@/lib/dates";
import { projectEffectiveProgress, projectTaskProgress } from "@/lib/v4";
import { notePreview, notesForProject, noteTitle, plainLine, relativeNoteDate } from "@/lib/notes-v20";
import { uid, type Priority, type Project, type ProjectStatus, type Task } from "@/lib/types";
import { useData } from "./DataContext";
import { DateField, Empty, Field, NotebookSelect, PageHeader, ProgressBar, VerMais, writtenDate, type Navigate } from "./ui";
import { Sheet } from "./Sheet";

const STATUS: Record<ProjectStatus, string> = {
  ideia: "Ideia", "em-andamento": "Em andamento", pausado: "Pausado", concluido: "Concluído",
};
const COLORS = PASTEL_COLORS;
const COLOR_NAMES: Record<string, string> = {
  "#f28bb4": "Rosa", "#a78bfa": "Violeta", "#5ec8a5": "Verde", "#f6c453": "Amarelo",
  "#6cb8e8": "Azul", "#f5a26b": "Laranja", "#f27d93": "Vermelho rosado", "#9fd08a": "Verde-claro",
  "#e56b9c": "Rosa", "#8b7cf0": "Violeta", "#3aa37e": "Verde", "#e0a83e": "Amarelo",
  "#4a9fd8": "Azul", "#ef8f5a": "Laranja", "#e5637c": "Vermelho rosado", "#7cb85c": "Verde-claro",
};
const colorName = (c: string) => COLOR_NAMES[c] ?? "Cor personalizada";

function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const selected = COLORS.indexOf(value);
  const tabbable = selected >= 0 ? selected : 0;
  function onKey(e: React.KeyboardEvent, index: number) {
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (index + 1) % COLORS.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (index - 1 + COLORS.length) % COLORS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = COLORS.length - 1;
    if (next == null) return;
    e.preventDefault();
    onChange(COLORS[next]);
    refs.current[next]?.focus();
  }
  return (
    <span className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Cor do projeto">
      {COLORS.map((c, i) => (
        <button key={c} type="button" role="radio" aria-checked={value === c}
          aria-label={`Cor ${colorName(c)}`} title={colorName(c)}
          tabIndex={i === tabbable ? 0 : -1}
          ref={(el) => { refs.current[i] = el; }}
          onKeyDown={(e) => onKey(e, i)}
          className={`pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] text-[var(--dark)] ${value === c ? "scale-110 shadow-[2px_2.5px_0_rgb(61_47_40/0.25)]" : ""}`}
          style={{ background: c, borderColor: value === c ? "var(--ink)" : "var(--pencil)" }}
          onClick={() => onChange(c)}>
          {value === c && <Check size={18} aria-hidden className="animate-pop" />}
        </button>
      ))}
    </span>
  );
}

const PRIORITY_RANK: Record<Priority, number> = { alta: 0, media: 1, baixa: 2 };

function sortProjectTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate && !b.dueDate) return -1;
    if (!a.dueDate && b.dueDate) return 1;
    return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.createdAt.localeCompare(b.createdAt);
  });
}

function nextAction(tasks: Task[]): Task | null {
  // adiada de propósito fica fora do foco: não vira "próxima ação"
  return sortProjectTasks(tasks).find((t) => !t.done && !t.snoozed) ?? null;
}

function deadlineLabel(deadline: string, today: string): string {
  const diff = Math.round(
    (new Date(`${deadline}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86400000,
  );
  if (diff === 0) return "vence hoje";
  if (diff === 1) return "vence amanhã";
  if (diff > 1) return `faltam ${diff} dias`;
  if (diff === -1) return "atrasado há 1 dia";
  return `atrasado há ${-diff} dias`;
}

export function Projetos({ onNavigate, openItemId = null, onConsumeItem }: {
  onNavigate?: Navigate;
  openItemId?: string | null;
  onConsumeItem?: (id: string) => void;
} = {}) {
  const { data, update } = useData();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<ProjectStatus>("em-andamento");
  const [deadline, setDeadline] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [taskTitle, setTaskTitle] = useState("");
  const [showForm, setShowForm] = useState(false);
  function openCreate(prefill = "") {
    setName(prefill); setDescription(""); setDeadline("");
    setStatus("em-andamento"); setColor(COLORS[0]); setShowForm(true);
  }
  const [confirmDelete, setConfirmDelete] = useState(false);
  function openProject(id: string) {
    // título digitado num projeto não aparece pronto pra cair em outro
    setConfirmDelete(false); setTaskTitle(""); setSelectedId(id);
  }
  function closeProject() { setConfirmDelete(false); setTaskTitle(""); setSelectedId(null); }
  const selected = data.projects.find((p) => p.id === selectedId) ?? null;
  useEffect(() => {
    if (openItemId && data.projects.some((p) => p.id === openItemId)) {
      openProject(openItemId);
      onConsumeItem?.(openItemId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openItemId, data.projects]);
  const selectedNextId = selected
    ? nextAction(data.tasks.filter((t) => t.projectId === selected.id))?.id ?? null
    : null;
  const selectedTasks = selected ? projectTaskProgress(data, selected.id) : null;
  const selectedProgress = selected ? projectEffectiveProgress(data, selected) : 0;
  const progressLocked = Boolean(
    selected && (selected.status === "concluido" || (selectedTasks?.total ?? 0) > 0),
  );
  const today = todayStr();

  function patch(project: Project, changes: Partial<Project>) {
    update((d) => {
      const p = d.projects.find((x) => x.id === project.id);
      if (p) Object.assign(p, changes, { updatedAt: new Date().toISOString() });
    });
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Projetos" subtitle="Projetos e suas tarefas." actionLabel={data.projects.length > 0 ? "Novo projeto" : undefined} onAction={() => openCreate()} />
      <section className={data.projects.length === 0 ? "px-1" : "card animate-rise"}>
        {data.projects.length === 0 ? (
          <Empty icon={Folder} accent="peach" text="Nenhum projeto ainda." actionLabel="Criar projeto" onAction={() => openCreate()} hint="Tarefas e notas ficam ligadas ao projeto." />
        ) : (
          <>
          <p className="section-hand px-1 pb-1" role="status">
            <span className="marker">
              <span className="num">{data.projects.length}</span> {data.projects.length === 1 ? "projeto" : "projetos"}
            </span>{" "}
            <span className="text-base text-[var(--muted)]">
              {[
                data.projects.filter((p) => p.status === "em-andamento").length > 0
                  ? `${data.projects.filter((p) => p.status === "em-andamento").length} em andamento`
                  : null,
                data.projects.filter((p) => p.status === "ideia").length > 0
                  ? `${data.projects.filter((p) => p.status === "ideia").length} ${data.projects.filter((p) => p.status === "ideia").length === 1 ? "ideia" : "ideias"}`
                  : null,
                data.projects.filter((p) => p.status === "pausado").length > 0
                  ? `${data.projects.filter((p) => p.status === "pausado").length} ${data.projects.filter((p) => p.status === "pausado").length === 1 ? "pausado" : "pausados"}`
                  : null,
                data.projects.filter((p) => p.status === "concluido").length > 0
                  ? `${data.projects.filter((p) => p.status === "concluido").length} ${data.projects.filter((p) => p.status === "concluido").length === 1 ? "concluído" : "concluídos"}`
                  : null,
              ].filter(Boolean).join(" · ")}
            </span>
          </p>
          <ul className="grid gap-x-6 md:grid-cols-2">
            {data.projects.map((p, projectIndex) => {
              const progress = projectEffectiveProgress(data, p);
              const tasks = projectTaskProgress(data, p.id);
              const next = nextAction(data.tasks.filter((t) => t.projectId === p.id));
              return (
                <li key={p.id} className="animate-rise border-b border-dashed border-[var(--line)] px-2 py-4 transition-colors [border-radius:225px_12px_255px_12px/12px_255px_12px_225px] hover:bg-[var(--surface)]" style={{ animationDelay: `${Math.min(projectIndex, 6) * 45}ms` }}>
                  <div className="flex items-start gap-3">
                    <span aria-hidden className="icon-chip !h-11 !w-11" style={{ color: p.color }}>
                      {p.status === "concluido" ? <Sparkle size={24} /> : <Folder size={24} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        className="section-hand min-h-11 w-full break-words text-left hover:underline"
                        aria-haspopup="dialog"
                        aria-label={`Abrir projeto ${p.name || "sem nome"}`}
                        onClick={() => openProject(p.id)}
                      >
                        {p.name || "Projeto sem nome"}
                      </button>
                      {p.description && <p className="mt-0.5 break-words text-sm text-[var(--muted)]">{p.description}</p>}
                      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] font-semibold text-[var(--muted)]">
                        <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full border border-[var(--pencil)]" style={{ background: p.color }} />
                        <span className="font-bold text-[var(--ink)]">{STATUS[p.status]}</span>
                        {p.deadline && (
                          <span>
                            {"· prazo "}{writtenDate(p.deadline)}
                            {p.status !== "concluido" && (
                              <>{" · "}<span className={p.deadline <= today ? "marker font-bold text-[var(--ink)]" : undefined}>{deadlineLabel(p.deadline, today)}</span></>
                            )}
                          </span>
                        )}
                        {tasks.total > 0 && <span>· {tasks.done} de {tasks.total} {tasks.total === 1 ? "tarefa feita" : "tarefas feitas"}</span>}
                      </p>
                    </div>
                    <span className="chip shrink-0 border-[1.5px] border-dashed border-[var(--pencil)] num tabular-nums" style={{ background: `color-mix(in srgb, ${p.color} 30%, var(--card))` }} aria-label={`${progress} por cento`}>{progress}%</span>
                  </div>
                  <div className="mt-3"><ProgressBar label={`Progresso do projeto ${p.name}`} ratio={progress / 100} color={p.color} /></div>
                  <p className="mt-2.5 flex flex-wrap items-center gap-1.5 text-sm">
                    <ArrowRight size={16} aria-hidden className="shrink-0" style={{ color: p.color }} />
                    {next ? (
                      <>
                        <span className="marker font-bold">Próxima ação:</span>
                        <span className="min-w-0 break-words font-semibold">{next.title}</span>
                        <span className="text-xs font-semibold text-[var(--muted)]">
                          {[next.dueDate ? writtenDate(next.dueDate) : null,
                            next.priority === "alta" ? "prioridade alta" : null].filter(Boolean).join(" · ")}
                        </span>
                      </>
                    ) : (
                      tasks.total > tasks.done ? (
                        <span className="font-semibold text-[var(--muted)]">Tarefas adiadas por enquanto.</span>
                      ) : tasks.total > 0 ? (
                        <span className="font-semibold text-[var(--muted)]">Todas as tarefas concluídas.</span>
                      ) : (
                        <button type="button" onClick={() => openProject(p.id)}
                          className="pressable min-h-11 font-semibold text-[var(--muted)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4">
                          Adicionar a primeira tarefa
                        </button>
                      )
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
          </>
        )}
      </section>

      {selected && (
        <Sheet title={selected.name || "Projeto sem nome"} wide onClose={closeProject}>
          {(() => {
            const projectTasks = data.tasks.filter((t) => t.projectId === selected.id);
            const tasks = projectTaskProgress(data, selected.id);
            const progress = projectEffectiveProgress(data, selected);
            const next = nextAction(projectTasks);
            return (
              <div className="mb-4 border-b border-dashed border-[var(--pencil)] pb-4">
                <p className="text-sm font-semibold text-[var(--muted)]">
                  {[STATUS[selected.status],
                    tasks.total > 0 ? `${tasks.done}/${tasks.total} tarefas · ${progress}%` : `${progress}%`,
                    selected.deadline ? `prazo ${writtenDate(selected.deadline)}${selected.status !== "concluido" ? ` · ${deadlineLabel(selected.deadline, today)}` : ""}` : null]
                    .filter(Boolean).join(" · ")}
                </p>
                <div className="mt-2.5"><ProgressBar label={`Progresso do projeto ${selected.name}`} ratio={progress / 100} color={selected.color} /></div>
                <p className="mt-2.5 flex flex-wrap items-center gap-1.5 text-sm">
                  <ArrowRight size={16} aria-hidden className="shrink-0" style={{ color: selected.color }} />
                  {next ? (
                    <>
                      <span className="marker font-bold">Próxima ação:</span>
                      <span className="min-w-0 break-words font-semibold">{next.title}</span>
                      <span className="text-xs font-semibold text-[var(--muted)]">
                        {[next.dueDate ? `${writtenDate(next.dueDate)} · ${deadlineLabel(next.dueDate, today)}` : null,
                          next.priority === "alta" ? "prioridade alta" : null].filter(Boolean).join(" · ")}
                      </span>
                    </>
                  ) : (
                    <span className="font-semibold text-[var(--muted)]">
                      {tasks.total > tasks.done
                        ? "Tarefas adiadas por enquanto."
                        : tasks.total > 0
                          ? "Todas as tarefas concluídas."
                          : "Nenhuma tarefa ainda."}
                    </span>
                  )}
                </p>
              </div>
            );
          })()}
          <VerMais ariaLabel="editar projeto" hint="editar nome, situação, prazo e cor">
          <p className="mb-2 text-[13px] font-semibold text-[var(--muted)]">Salva sozinho ao editar.</p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Field label="Nome">
              <input className="input min-h-11" placeholder="Nome do projeto" value={selected.name} onChange={(e) => patch(selected, { name: e.target.value })} aria-label="Nome do projeto" />
            </Field>
            <Field label="Situação">
              <NotebookSelect label="Situação do projeto" value={selected.status}
                onChange={(v) => patch(selected, { status: v as ProjectStatus })}
                options={(Object.keys(STATUS) as ProjectStatus[]).map((x) => ({ value: x, label: STATUS[x] }))} />
            </Field>
            <Field label="Descrição">
              <input className="input" value={selected.description} onChange={(e) => patch(selected, { description: e.target.value })} placeholder="Descrição curta" />
            </Field>
            <DateField label="Prazo (opcional)" value={selected.deadline ?? ""} onChange={(v) => patch(selected, { deadline: v || null })} />
            {progressLocked ? (
              <Field
                label={`Progresso (${selectedProgress}%)`}
                hint={
                  selected.status === "concluido"
                    ? "Projeto concluído: o progresso fica em 100%."
                    : `Vem das tarefas: ${selectedTasks?.done ?? 0} de ${selectedTasks?.total ?? 0} feitas. Concluir tarefa mexe aqui.`
                }
              >
                <span className="flex min-h-11 items-center">
                  <input
                    type="range" min={0} max={100} step={1} disabled
                    className="range-note h-11 w-full"
                    value={selectedProgress}
                    aria-label={
                      selected.status === "concluido"
                        ? "Progresso do projeto concluído"
                        : "Progresso do projeto, calculado pelas tarefas"
                    }
                    aria-valuetext={`${selectedProgress}%`}
                  />
                </span>
              </Field>
            ) : (
              <Field label={`Progresso manual (${selectedProgress}%)`} hint="Sem tarefas, você marca na mão.">
                <span className="flex min-h-11 items-center"><input type="range" min={0} max={100} step={1} className="range-note h-11 w-full" value={selectedProgress} onChange={(e) => patch(selected, { progress: Number(e.target.value) })} aria-label="Progresso manual do projeto" /></span>
              </Field>
            )}
            <div>
              <p className="field-label">Cor</p>
              <ColorPicker value={selected.color} onChange={(c) => patch(selected, { color: c })} />
            </div>
          </div>
          </VerMais>

          <h3 className="section-hand mb-2 mt-5 flex flex-wrap items-center gap-2"><ListChecks size={20} className="shrink-0 text-[var(--ink)] opacity-75" aria-hidden /><span>Tarefas do projeto</span>{projectTaskProgress(data, selected.id).total > 0 && <span className="text-base text-[var(--muted)]">{projectTaskProgress(data, selected.id).done} de {projectTaskProgress(data, selected.id).total} feitas</span>}</h3>
          {data.tasks.filter((t) => t.projectId === selected.id).length === 0 ? (
            <p className="text-sm font-semibold text-[var(--muted)]">Nenhuma tarefa ainda. Adicione abaixo.</p>
          ) : (
            <ul className="divide-y divide-dashed divide-[var(--line)]">
              {sortProjectTasks(data.tasks.filter((t) => t.projectId === selected.id)).map((t) => {
                const isNext = t.id === selectedNextId;
                return (
                <li key={t.id} className="flex min-h-11 flex-wrap items-center gap-2.5 px-1 py-2 text-sm">
                  <label className="-ml-2 flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--peach-soft)]"><input type="checkbox" className="check-note" checked={t.done} aria-label={`${t.done ? "Reabrir" : "Concluir"} ${t.title}`} onChange={() => update((d) => toggleTask(d, t.id))} /></label>
                  <button type="button" onClick={() => onNavigate?.("tarefas", t.id)} aria-label={`Abrir tarefa ${t.title}`} className={`min-h-11 min-w-0 flex-1 break-words text-left font-semibold underline decoration-dotted decoration-[var(--pencil)] underline-offset-4 ${t.done ? "line-through text-[var(--muted)]" : ""}`}><span className={isNext && !t.done ? "marker" : undefined}>{t.title}</span></button>
                  <span className="min-w-0 break-words text-xs font-semibold text-[var(--muted)]">
                    {[isNext ? "próxima" : null,
                      !t.done && t.snoozed ? "adiada" : null,
                      t.dueDate ? writtenDate(t.dueDate) : null,
                      !t.done && t.priority === "alta" ? "prioridade alta" : null,
                      ...(t.tags ?? []).map((tag) => `#${tag}`)].filter(Boolean).join(" · ")}
                  </span>
                </li>
                );
              })}
            </ul>
          )}
          <form className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end" onSubmit={(e) => {
            e.preventDefault(); if (!taskTitle.trim()) return;
            update((d) => d.tasks.push({ id: uid(), title: taskTitle.trim(), done: false, priority: "media", dueDate: null, dueTime: null, pinned: false, list: "geral", recurrence: "nenhuma", completedAt: null, createdAt: new Date().toISOString(), subtasks: [], notes: "", sortOrder: 0, snoozed: false, projectId: selected.id, tags: [] }));
            setTaskTitle("");
          }}>
            <Field label="Nova tarefa do projeto" className="min-w-0 flex-1">
              <input className="input min-h-11" placeholder="Ex.: montar o roteiro" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} aria-label="Nova tarefa do projeto" />
            </Field>
            <button className="btn min-h-11 shrink-0 justify-center" type="submit" disabled={!taskTitle.trim()}>Adicionar tarefa</button>
          </form>

          {data.settings.modules.notas && (<>
          <h3 className="section-hand mb-2 mt-5 flex flex-wrap items-center gap-2"><NoteIcon size={20} className="shrink-0 text-[var(--ink)] opacity-75" aria-hidden /><span>Notas do projeto</span>{notesForProject(data.notes, selected).length > 0 && <span className="text-base text-[var(--muted)]">{notesForProject(data.notes, selected).length} {notesForProject(data.notes, selected).length === 1 ? "nota" : "notas"}</span>}</h3>
          {notesForProject(data.notes, selected).length === 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-[var(--muted)]">Nenhuma nota ligada ainda.</p>
              <button type="button" className="btn-ghost min-h-11 px-3.5 text-sm"
                onClick={() => {
                  const now = new Date().toISOString();
                  const id = uid();
                  update((d) => d.notes.push({ id, title: "", body: "", pinned: false, tags: [], createdAt: now, updatedAt: now, archivedAt: null, projectId: selected.id, subjectId: null }));
                  onNavigate?.("notas", id);
                }}>
                Nova nota
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-dashed divide-[var(--line)]">
              {notesForProject(data.notes, selected).map((n) => (
                <li key={n.id}><button type="button" onClick={() => onNavigate?.("notas", n.id)} aria-label={`Abrir nota ${n.pinned ? "fixada " : ""}${noteTitle(n)}`} className="pressable block min-h-11 w-full px-2 py-2.5 text-left text-sm [border-radius:225px_12px_255px_12px/12px_255px_12px_225px] hover:bg-[var(--surface)]">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 break-words font-semibold">{noteTitle(n)}</span>
                    <span className="text-xs font-semibold text-[var(--muted)]">{relativeNoteDate(n.updatedAt)}</span>
                  </span>
                  {notePreview(n, 2).lines.map((line, i) => (
                    <span key={i} className="mt-0.5 block truncate text-[var(--muted)]">{plainLine(line)}</span>
                  ))}
                </button></li>
              ))}
            </ul>
          )}
          </>)}

          {data.goals.filter((g) => g.projectId === selected.id).length > 0 && (
            <p className="mt-5 flex items-center gap-2 text-sm font-semibold text-[var(--muted)]"><Target size={18} aria-hidden className="shrink-0 text-[var(--ink)] opacity-75" /><span className="min-w-0 break-words">Metas ligadas: {data.goals.filter((g) => g.projectId === selected.id).map((g) => g.title).join(" · ")}</span></p>
          )}
          {confirmDelete ? (
            <div className="mt-5 border-t border-dashed border-[var(--pencil)] pt-4" role="alert">
              <p className="text-sm font-semibold"><span className="marker">Excluir este projeto?</span> Tarefas, metas e notas ficam, sem o vínculo.</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button type="button" className="btn-danger min-h-11 px-4" aria-label={`Confirmar exclusão do projeto ${selected.name || "sem nome"}`}
                  onClick={() => { const id = selected.id; setSelectedId(null); setConfirmDelete(false); update((d) => {
                    d.projects = d.projects.filter((x) => x.id !== id);
                    for (const t of d.tasks) if (t.projectId === id) t.projectId = null;
                    for (const g of d.goals) if (g.projectId === id) g.projectId = null;
                    for (const n of d.notes) if (n.projectId === id) n.projectId = null;
                  }, "Projeto excluído"); }}>
                  Excluir mesmo
                </button>
                <button type="button" className="btn-ghost min-h-11 px-4" onClick={() => setConfirmDelete(false)}>Manter projeto</button>
              </div>
            </div>
          ) : (
            <button type="button" className="btn-danger mt-5 min-h-11" aria-label={`Excluir projeto ${selected.name || "sem nome"}`}
              onClick={() => setConfirmDelete(true)}>
              Excluir projeto
            </button>
          )}
        </Sheet>
      )}

      {showForm && (
      <Sheet title="Novo projeto" subtitle="Nome e descrição. O resto é opcional." onClose={() => setShowForm(false)}>
        <form className="grid gap-2 sm:grid-cols-2" onSubmit={(e) => {
          e.preventDefault(); if (!name.trim()) return;
          const now = new Date().toISOString();
          update((d) => d.projects.push({ id: uid(), name: name.trim(), description: description.trim(), status, progress: 0, deadline: deadline || null, color, icon: "pasta", createdAt: now, updatedAt: now }), "Projeto criado");
          setName(""); setDescription(""); setDeadline(""); setShowForm(false);
        }}>
          <Field label="Nome do projeto">
            <input className="input" placeholder="Ex.: Reformar o quarto" value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <Field label="Descrição curta">
            <input className="input" placeholder="Ex.: terminar a reforma" value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <div className="sm:col-span-2">
            <VerMais ariaLabel="mais opções do projeto" hint="situação, prazo e cor (opcional)">
              <div className="grid gap-2 sm:grid-cols-2">
          <Field label="Situação inicial">
            <NotebookSelect label="Situação inicial" value={status} onChange={(v) => setStatus(v as ProjectStatus)}
              options={(Object.keys(STATUS) as ProjectStatus[]).map((st) => ({ value: st, label: STATUS[st] }))} />
          </Field>
          <DateField label="Prazo (opcional)" value={deadline} onChange={setDeadline} />
          <div>
            <p className="field-label">Cor</p>
            <ColorPicker value={color} onChange={setColor} />
          </div>
              </div>
            </VerMais>
          </div>
          {!name.trim() && (
            <p className="text-[13px] font-semibold text-[var(--muted)] sm:col-span-2" role="status">Falta o nome do projeto.</p>
          )}
          <button className="btn min-h-12 justify-center self-end text-base sm:col-span-2" type="submit" disabled={!name.trim()}>Criar projeto</button>
        </form>
      </Sheet>
      )}
    </div>
  );
}
