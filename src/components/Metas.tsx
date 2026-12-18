"use client";

import { useEffect, useState } from "react";
import {
  BookOpen,
  CaretLeft,
  CaretRight,
  CheckSquare,
  Drop,
  Gauge,
  Heart,
  Minus,
  PiggyBank,
  Plus,
  Repeat,
  Sparkle,
} from "./icons";
import { addDays, addMonths, monthName, monthOf, todayStr } from "@/lib/dates";
import { visibleHabits } from "@/lib/habits-v20";
import { goalPace, goalProgress, goalRisk } from "@/lib/stats";
import { GOAL_PILLARS, uid, type GoalPillar, type GoalSource } from "@/lib/types";
import { useData } from "./DataContext";
import { clampMonth, earliestDataMonth } from "@/lib/month-floor";
import type { AppIcon } from "./icons";
import { DateField, Empty, Field, NotebookSelect, PageHeader, ProgressBar, SectionTitle, VerMais, writtenDate, type AppTab, type Navigate } from "./ui";
import { Sheet } from "./Sheet";
import type { Goal } from "@/lib/types";

const SOURCE_LABEL: Record<GoalSource, string> = {
  manual: "Você atualiza",
  habito: "Pelo hábito",
  tarefas: "Pelas tarefas feitas",
  economia: "Pela economia do mês",
  paginas: "Pelas páginas lidas",
  agua: "Pelos copos de água",
};

const SOURCE_FEED: Record<GoalSource, { icon: AppIcon; label: string; tab: AppTab | null }> = {
  manual: { icon: Gauge, label: "Você atualiza", tab: null },
  habito: { icon: Repeat, label: "Conta pelo hábito", tab: "habitos" },
  tarefas: { icon: CheckSquare, label: "Conta pelas tarefas feitas", tab: "tarefas" },
  economia: { icon: PiggyBank, label: "Conta pela economia do mês", tab: "financas" },
  paginas: { icon: BookOpen, label: "Conta pelas páginas lidas", tab: "estudos" },
  agua: { icon: Drop, label: "Conta pelos copos de água", tab: "habitos" },
};

const PACEABLE: GoalSource[] = ["manual", "habito", "tarefas", "agua"];

const SOURCE_TARGET_HINT: Record<GoalSource, string> = {
  manual: "Quantidade que você vai marcar na mão, com − e +.",
  habito: "Vezes no mês em que o hábito conta.",
  tarefas: "Tarefas feitas dentro do mês da meta.",
  economia: "Reais economizados no mês: orçamento menos gastos.",
  paginas: "Página atual do livro: bate quando chegar nela.",
  agua: "Copos de água dentro do mês da meta.",
};

const MONTH_BOUND: GoalSource[] = ["habito", "tarefas", "economia", "agua"];

function daysBetween(from: string, to: string): number {
  return Math.round(
    (new Date(`${to}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86400000,
  );
}

function HeartBurst() {
  return (
    <span className="heart-burst pointer-events-none absolute -top-2 right-4 flex gap-1" aria-hidden>
      <span style={{ animationDelay: "0s", color: "var(--viz-1)" }}>
        <Heart size={15} />
      </span>
      <span style={{ animationDelay: "0.15s", color: "var(--rose)" }}>
        <Heart size={20} />
      </span>
      <span style={{ animationDelay: "0.3s", color: "var(--viz-7)" }}>
        <Heart size={15} />
      </span>
    </span>
  );
}

export function Metas({ onNavigate, openItemId = null, onConsumeItem }: {
  onNavigate?: Navigate;
  openItemId?: string | null;
  onConsumeItem?: (id: string) => void;
} = {}) {
  const ctx = useData();
  const { data, update } = ctx;
  const accountCreatedMonth = ctx.accountCreatedMonth;
  const today = todayStr();
  const currentMonth = monthOf(today);
  const [viewMonth, setViewMonth] = useState(currentMonth);
  const floor = earliestDataMonth(data, accountCreatedMonth, currentMonth);
  const month = clampMonth(viewMonth, floor);
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("10");
  const [source, setSource] = useState<GoalSource>("manual");
  const [habitId, setHabitId] = useState("");
  const [deadline, setDeadline] = useState("");
  const [pillar, setPillar] = useState<"" | GoalPillar>("");
  const [projectId, setProjectId] = useState("");
  const [sheetId, setSheetId] = useState<string | null>(null);
  const sheetGoal = sheetId && sheetId !== "nova" ? data.goals.find((g) => g.id === sheetId) ?? null : null;
  // editando e a meta sumiu (excluída em outro aparelho): não vira "nova"
  const sheetGone = sheetId !== null && sheetId !== "nova" && !sheetGoal;
  const habitOptions = [...visibleHabits(data)];
  const linkedHabit = data.habits.find((h) => h.id === habitId);
  if (linkedHabit && !habitOptions.some((h) => h.id === linkedHabit.id)) {
    habitOptions.push(linkedHabit);
  }
  const progressCache = new WeakMap<Goal, number>();
  const progressOf = (g: Goal) => {
    const cached = progressCache.get(g);
    if (cached != null) return cached;
    const value = Math.max(0, goalProgress(data, g) || 0);
    progressCache.set(g, value);
    return value;
  };
  function openCreate(prefill = "") {
    const visible = visibleHabits(data);
    setTitle(prefill); setTarget("10");
    setSource(visible.length > 0 ? "habito" : "manual");
    setHabitId(visible[0]?.id ?? "");
    setDeadline(""); setPillar(""); setProjectId(""); setSheetId("nova");
  }
  function openEdit(g: Goal) {
    setTitle(g.title); setTarget(String(g.target));
    setSource(g.source in SOURCE_LABEL ? g.source : "manual");
    setHabitId(data.habits.some((h) => h.id === g.habitId) ? g.habitId ?? "" : "");
    setDeadline(g.deadline ?? "");
    setPillar(GOAL_PILLARS.some((x) => x.id === g.pillar) ? g.pillar ?? "" : "");
    setProjectId(data.projects.some((x) => x.id === g.projectId) ? g.projectId ?? "" : "");
    setSheetId(g.id);
  }

  const goals = data.goals.filter((g) => g.month === month && !g.archivedAt);
  const sourceBlocked = (src: GoalSource) =>
    (src === "habito" && habitOptions.length === 0) ||
    (src === "economia" && !data.settings.modules.financas) ||
    (src === "paginas" && !data.settings.modules.estudos);
  useEffect(() => {
    const g = openItemId ? data.goals.find((x) => x.id === openItemId) : null;
    if (g && openItemId) {
      setViewMonth(g.month);
      openEdit(g);
      onConsumeItem?.(openItemId);
    } else if (openItemId) {
      // meta já excluída: consome, senão o id fica pendurado
      onConsumeItem?.(openItemId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openItemId, data.goals]);
  const viewedMonthLabel = month.slice(0, 4) === currentMonth.slice(0, 4)
    ? monthName(month).split(" de ")[0]
    : monthName(month);
  const goalsDone = goals.filter((g) => g.target > 0 && progressOf(g) >= g.target).length;
  const closest = goals
    .filter((g) => g.target > 0 && progressOf(g) < g.target)
    .sort((a, b) => progressOf(b) / b.target - progressOf(a) / a.target)[0];
  // "1e100" é inteiro pro Number, mas alvo impossível.
  const targetNum = Number(target);
  const targetValid = Number.isSafeInteger(targetNum) && targetNum > 0;
  const sheetMonth = sheetGoal ? sheetGoal.month : month;
  const deadlineOutsideMonth = Boolean(
    deadline && MONTH_BOUND.includes(source) && monthOf(deadline) !== sheetMonth,
  );

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <PageHeader
        title="Metas"
        subtitle="Metas do mês e quanto falta."
        actionLabel={goals.length > 0 ? `Nova meta · ${viewedMonthLabel}` : undefined}
        onAction={goals.length > 0 ? () => openCreate() : undefined}
      />
      <section className="card animate-rise">
        <div className="flex flex-nowrap items-center gap-1">
          <button type="button" className="btn-ghost min-h-11 min-w-11 shrink-0 !px-2 disabled:opacity-35 disabled:shadow-none" aria-label="Mês anterior" disabled={month <= floor} onClick={() => setViewMonth(addMonths(month, -1))}><CaretLeft size={20} aria-hidden /></button>
          <div className="min-w-0 flex-1 text-center [&>div]:mb-0 [&>div]:justify-center [&_h2]:min-w-0 [&_.marker]:min-w-0">
            <SectionTitle accent="violet">Metas de {viewedMonthLabel}</SectionTitle>
          </div>
          <button type="button" className="btn-ghost min-h-11 min-w-11 shrink-0 !px-2" aria-label="Mês seguinte" onClick={() => setViewMonth(addMonths(month, 1))}><CaretRight size={20} aria-hidden /></button>
        </div>
        {month !== currentMonth && (
          <div className="mt-1 flex justify-center">
            <button type="button" className="btn-ghost min-h-11 px-3 text-sm" onClick={() => setViewMonth(currentMonth)}>Voltar a este mês</button>
          </div>
        )}
        {goals.length > 0 && (
          <p className="font-hand mt-1 break-words text-center text-[19px] leading-snug" aria-live="polite">
            <span className="marker">
              {goalsDone} de {goals.length} {goals.length === 1 ? "meta batida" : "metas batidas"}
            </span>
            {closest && (
              <span className="text-[var(--muted)]">
                {" "}· a mais perto: {closest.title} ({progressOf(closest)}/{closest.target})
              </span>
            )}
          </p>
        )}
        {goals.length === 0 ? (
          <div className="mt-2 border-t border-dashed border-[var(--line)] pt-2 [&>div]:py-1 [&_button]:w-auto">
            <Empty icon={Sparkle} accent="violet" text="Nenhuma meta neste mês." actionLabel="Criar meta" onAction={() => openCreate()} hint="Você escolhe como medir." />
          </div>
        ) : (
          <ul className="divide-y divide-dashed divide-[var(--line)]">
            {goals.map((g) => {
              const current = progressOf(g);
              const ratio = g.target > 0 ? current / g.target : 0;
              const done = g.target > 0 && ratio >= 1;
              const feed = SOURCE_FEED[g.source] ?? SOURCE_FEED.manual;
              const feedHabit = g.source === "habito" ? data.habits.find((h) => h.id === g.habitId) : null;
              const feedLabel = feedHabit
                ? `Hábito: ${feedHabit.name}`
                : g.source === "habito"
                  ? "Hábito apagado — edite a meta"
                  : feed.label;
              const pillarLabel = GOAL_PILLARS.find((x) => x.id === g.pillar)?.label;
              const feedProject = g.projectId && data.settings.modules.projetos
                ? data.projects.find((x) => x.id === g.projectId)
                : null;
              const feedTab = feed.tab && !(g.source === "habito" && !feedHabit) && (
                feed.tab === "financas" ? data.settings.modules.financas
                : feed.tab === "estudos" ? data.settings.modules.estudos
                : true
              ) ? feed.tab : null;
              return (
                <li key={g.id} className="relative px-1 py-3.5">
                  {done && <HeartBurst />}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="min-h-11 min-w-0 flex-1 basis-32 break-words text-left font-bold hover:underline"
                      aria-haspopup="dialog"
                      aria-label={`Editar meta ${g.title}`}
                      onClick={() => openEdit(g)}
                    >
                      <span className={done ? "marker" : undefined}>{g.title}</span>
                    </button>
                    <span className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">
                      <span className="num text-base">{current}/{g.target}</span>
                      <span className="ml-1.5 font-semibold text-[var(--muted)]">
                        {done ? "batida" : <span className="num">{Math.min(100, Math.round(ratio * 100))}%</span>}
                      </span>
                    </span>
                    {g.source === "manual" && (
                      <span className="flex gap-1.5">
                        <button
                          type="button"
                          className="btn-ghost min-h-11 min-w-11 px-2"
                          aria-label={`Diminuir progresso de ${g.title}`}
                          disabled={current <= 0}
                          onClick={() => {
                            update((d) => {
                              const goal = d.goals.find((x) => x.id === g.id);
                              if (goal) goal.current = Math.max(0, goal.current - 1);
                            });
                          }}
                        >
                          <Minus size={17} aria-hidden />
                        </button>
                        <button
                          type="button"
                          className="btn-ghost min-h-11 min-w-11 px-2"
                          aria-label={`Aumentar progresso de ${g.title}`}
                          onClick={() => {
                            update((d) => {
                              const goal = d.goals.find((x) => x.id === g.id);
                              if (goal) goal.current += 1;
                            });
                          }}
                        >
                        <Plus size={17} aria-hidden />
                        </button>
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] font-semibold text-[var(--muted)]">
                    {feedTab && onNavigate ? (
                      <button
                        type="button"
                        className="min-h-11 min-w-0 max-w-full text-left underline decoration-dotted decoration-[var(--pencil)] underline-offset-4 [overflow-wrap:anywhere] hover:text-[var(--ink)]"
                        aria-label={`Abrir a fonte da meta ${g.title}: ${feedLabel}`}
                        onClick={() => onNavigate(feedTab, g.source === "habito" ? g.habitId ?? undefined : undefined)}
                      >
                        {feedLabel}
                      </button>
                    ) : <span className="min-w-0 [overflow-wrap:anywhere]">{feedLabel}</span>}
                    {pillarLabel && <span>· {pillarLabel}</span>}
                    {feedProject && onNavigate ? (
                      <button
                        type="button"
                        className="min-h-11 min-w-0 max-w-full text-left underline decoration-dotted decoration-[var(--pencil)] underline-offset-4 [overflow-wrap:anywhere] hover:text-[var(--ink)]"
                        aria-label={`Abrir projeto ${feedProject.name}`}
                        onClick={() => onNavigate("projetos", feedProject.id)}
                      >
                        projeto {feedProject.name}
                      </button>
                    ) : feedProject ? <span className="min-w-0 [overflow-wrap:anywhere]">· projeto {feedProject.name}</span> : null}
                  </p>
                  <div className="mt-2.5">
                    <ProgressBar label={`Progresso da meta ${g.title}`} ratio={ratio} color={done ? "var(--viz-3)" : "var(--viz-2)"} />
                  </div>
                  {(() => {
                    const pace = goalPace(g, current, today);
                    const elapsed = Math.max(1, daysBetween(`${g.month}-01`, today) + 1);
                    const actualPerDay = PACEABLE.includes(g.source) ? current / elapsed : null;
                    const projected =
                      g.month === currentMonth && actualPerDay && actualPerDay > 0 && pace.remaining > 0
                        ? addDays(today, Math.ceil(pace.remaining / actualPerDay))
                        : null;
                    const risk = goalRisk(g, current, today, g.source === "habito" ? 1 : null);
                    const future = g.month > currentMonth;
                    const atRisk = risk.level === "risco" || risk.level === "impossivel";
                    return (
                      <p className={`mt-2 break-words text-[13px] font-semibold ${(pace.overdue || atRisk) && !pace.done ? "text-[var(--rose)]" : "text-[var(--muted)]"}`}>
                        <span>
                          {!(g.target > 0)
                            ? "Alvo inválido — edite a meta pra corrigir."
                            : pace.done
                              ? "Meta batida."
                              : pace.overdue
                                ? <>Prazo de <span className="num">{writtenDate(pace.deadline)}</span> passou. Faltam <span className="num">{pace.remaining}</span>.</>
                                : future
                                  ? <>Começa em {monthName(g.month)}: faltam <span className="num">{pace.remaining}</span> em <span className="num">{risk.availableDays}</span> {risk.availableDays === 1 ? "dia" : "dias"} do mês, ritmo de <span className="num">{String(risk.requiredPerDay).replace(".", ",")}</span> por dia{risk.level === "impossivel" ? " — não cabe no mês" : risk.level === "risco" ? " — apertado" : ""}.</>
                                  : <>Faltam <span className="num">{pace.remaining}</span> em <span className="num">{pace.daysLeft}</span> {pace.daysLeft === 1 ? "dia" : "dias"}{projected && <> · no ritmo atual, fecha <span className="num">{writtenDate(projected)}</span></>}{risk.level === "impossivel" ? " — não cabe mais" : risk.level === "risco" ? " — apertado" : ""}.</>}
                        </span>
                      </p>
                    );
                  })()}
                </li>
              );
            })}
          </ul>
        )}

      </section>

      {sheetId && (
        <Sheet
          title={sheetGone ? "Meta não encontrada" : sheetGoal ? "Editar meta" : "Nova meta"}
          subtitle={sheetGone
            ? "Ela pode ter sido excluída em outro aparelho."
            : `Meta de ${monthName(sheetGoal ? sheetGoal.month : month)}.`}
          onClose={() => setSheetId(null)}
        >
        {sheetGone ? (
          <button type="button" className="btn min-h-11 w-full justify-center" onClick={() => setSheetId(null)}>
            Fechar
          </button>
        ) : (
        <>
        {sheetGoal?.archivedAt && (
          <p className="mb-2.5 text-sm font-semibold text-[var(--muted)]">
            Meta arquivada: salvar mantém arquivada, fora da lista do mês.
          </p>
        )}
        <form
          className="grid gap-2.5 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim() || !targetValid) return;
            update((d) => {
              if (sheetGoal) {
                const goal = d.goals.find((x) => x.id === sheetGoal.id);
                if (goal) Object.assign(goal, {
                  title: title.trim(), source,
                  habitId: source === "habito" && d.habits.some((h) => h.id === habitId) ? habitId : null,
                  target: targetNum, deadline: deadline || null,
                  pillar: pillar || null,
                  projectId: d.projects.some((x) => x.id === projectId) ? projectId : null,
                });
              } else {
                d.goals.push({
                  id: uid(),
                  title: title.trim(),
                  source,
                  habitId: source === "habito" && d.habits.some((h) => h.id === habitId) ? habitId : null,
                  target: targetNum,
                  current: 0,
                  month,
                  createdAt: new Date().toISOString(),
                  deadline: deadline || null,
                  archivedAt: null,
                  pillar: pillar || null,
                  projectId: d.projects.some((x) => x.id === projectId) ? projectId : null,
                });
              }
            }, sheetGoal ? "Meta salva" : "Meta criada");
            setTitle("");
            setSheetId(null);
          }}
        >
          <Field label="Meta" className="sm:col-span-2">
            <input className="input" placeholder="Ex.: Treinar 12 vezes" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} required />
          </Field>
          <Field label="Alvo (quantidade)"
            hint={target !== "" && !targetValid
              ? "Use um número inteiro maior que zero."
              : SOURCE_TARGET_HINT[source]}
            hintTone={target !== "" && !targetValid ? "rose" : "muted"}>
            <input className="input" type="number" min={1} step={1} inputMode="numeric" placeholder="Ex.: 12" value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Alvo numérico" />
          </Field>
          <Field label="Como medir">
            <NotebookSelect label="Como medir" value={source}
              onChange={(v) => { if (!sourceBlocked(v as GoalSource)) setSource(v as GoalSource); }}
              options={(Object.keys(SOURCE_LABEL) as GoalSource[]).map((src) => ({
                value: src,
                label: SOURCE_LABEL[src] +
                  (src === "habito" && habitOptions.length === 0 ? " (crie um hábito antes)" : "") +
                  (src === "economia" && !data.settings.modules.financas ? " (Finanças desligada)" : "") +
                  (src === "paginas" && !data.settings.modules.estudos ? " (Foco desligado)" : ""),
              }))} />
          </Field>
          {source === "habito" && (
            <Field label="Hábito ligado"
              hint={habitId && !habitOptions.some((h) => h.id === habitId)
                ? "Esse hábito não existe mais — escolha outro."
                : undefined}
              hintTone="rose">
              <NotebookSelect label="Hábito ligado" value={habitOptions.some((h) => h.id === habitId) ? habitId : ""} onChange={setHabitId}
                options={[{ value: "", label: "Escolha o hábito…" }, ...habitOptions.map((h) => ({ value: h.id, label: h.name }))]} />
            </Field>
          )}
          <div className="sm:col-span-2">
            <VerMais ariaLabel="mais opções da meta" hint="prazo, área da vida e projeto ligado" defaultOpen={Boolean(deadline || pillar || projectId)}>
              <div className="grid gap-2.5 sm:grid-cols-2">
          <div>
            <DateField label="Prazo (opcional)" value={deadline} onChange={setDeadline} />
            {deadlineOutsideMonth && (
              <p className="mt-1 text-[13px] font-semibold leading-snug text-[var(--muted)]">
                Prazo fora do mês da meta: o progresso conta só dentro do mês, o prazo só muda o ritmo.
              </p>
            )}
          </div>
          <Field label="Área da vida">
            <NotebookSelect label="Área da vida da meta" value={pillar} onChange={(v) => setPillar(v as "" | GoalPillar)}
              options={[{ value: "", label: "Sem área" }, ...GOAL_PILLARS.map((x) => ({ value: x.id, label: x.label }))]} />
          </Field>
          {data.settings.modules.projetos && (
            <Field label="Projeto ligado">
              <NotebookSelect label="Projeto ligado à meta" value={data.projects.some((x) => x.id === projectId) ? projectId : ""} onChange={setProjectId}
                options={[{ value: "", label: "Sem projeto ligado" }, ...data.projects.map((x) => ({ value: x.id, label: x.name }))]} />
            </Field>
          )}
              </div>
            </VerMais>
          </div>
          <button className="btn min-h-11 justify-center sm:col-span-2" type="submit" disabled={!title.trim() || !targetValid || (source === "habito" && !data.habits.some((h) => h.id === habitId))}>
            {sheetGoal ? "Salvar meta" : "Criar meta"}
          </button>
        </form>
        {sheetGoal && (
          <button
            type="button"
            className="btn-danger mt-3 min-h-11 w-full justify-center text-sm"
            onClick={() => {
              update((d) => { d.goals = d.goals.filter((x) => x.id !== sheetGoal.id); }, "Meta excluída");
              setSheetId(null);
            }}
          >
             Excluir meta
          </button>
        )}
        </>
        )}
        </Sheet>
      )}

    </div>
  );
}

