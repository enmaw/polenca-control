"use client";

// interno continua "estudos" pra não quebrar layout/URL/sync.
import { useEffect, useRef, useState } from "react";
import {
  CalendarDots,
  Fire,
  Timer,
  Trash,
} from "./icons";
import { todayStr } from "@/lib/dates";
import { focusGoalLabel, focusStats } from "@/lib/v22";
import { PLANNED_DURATIONS, focusSeedFor, plannedMinutesOf, plannedStudyItems, type FocusSeed } from "@/lib/foco-planejado";
import { uid } from "@/lib/types";
import { useData } from "./DataContext";
import { Foco } from "./Foco";
import { DateField, Empty, Field, PageHeader, SectionTitle, TimeField, VerMais, writtenDate, type Navigate } from "./ui";

export function Estudos({ onNavigate, openItemId = null, onConsumeItem }: {
  onNavigate?: Navigate;
  openItemId?: string | null;
  onConsumeItem?: (id: string) => void;
} = {}) {
  const { data, update } = useData();
  const today = todayStr();
  const stats = focusStats(data, today);
  const [seed, setSeed] = useState<(FocusSeed & { nonce: number }) | null>(null);
  const [planTitle, setPlanTitle] = useState("");
  const [planDate, setPlanDate] = useState(today);
  const [planTime, setPlanTime] = useState("");
  const [showPlan, setShowPlan] = useState(false);
  const [planMinutes, setPlanMinutes] = useState(25);

  const planned = plannedStudyItems(data, today, { limit: 8 });

  const seededFor = useRef<string | null>(null);
  useEffect(() => {
    if (!openItemId || seededFor.current === openItemId) return;
    const item = data.studyItems.find((i) => i.id === openItemId);
    if (!item) return;
    seededFor.current = openItemId;
    onConsumeItem?.(openItemId);
    setSeed({ ...focusSeedFor(item), nonce: Date.now() });
  }, [openItemId, data.studyItems]);
  const hasAnything = data.focusLogs.length > 0 || planned.length > 0;

  function addPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!planTitle.trim() || !planDate) return;
    update((d) => {
      // balde é sempre "Estudo", não a primeira matéria antiga.
      let sid = d.subjects.find((s) => s.name.trim().toLowerCase() === "estudo")?.id;
      if (!sid) {
        sid = uid();
        d.subjects.push({
          id: sid, name: "Estudo", color: "#a78bfa", status: "em-andamento",
          description: "", createdAt: new Date().toISOString(),
        });
      }
      d.studyItems.push({
        id: uid(), subjectId: sid, title: planTitle.trim(), kind: "atividade",
        date: planDate, time: planTime || null, done: false, notes: "",
        plannedMinutes: planMinutes,
        createdAt: new Date().toISOString(),
      });
    }, "Estudo planejado");
    setPlanTitle("");
    setPlanTime("");
    setShowPlan(false);
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <PageHeader title="Foco" subtitle="Sessões de estudo com tempo definido." />

      <Foco seed={seed} />

      <section className="card animate-rise" aria-label="Resumo das sessões">
        <SectionTitle icon={Fire} accent="peach">Resumo</SectionTitle>
        {hasAnything ? (
          <>
            <p className="section-hand" role="status">
              <span className="marker">
                {stats.todaySessions === 0
                  ? "nenhuma sessão hoje ainda"
                  : <>hoje: <span className="num">{stats.todaySessions}</span> {stats.todaySessions === 1 ? "sessão" : "sessões"} · <span className="num">{stats.todayMinutes}</span> min</>}
              </span>
            </p>
            {(stats.weekSessions > 0 || stats.streakDays > 0) && (
              <p className="mt-1 text-sm font-semibold text-[var(--muted)]">
                {[
                  stats.weekSessions > 0
                    ? `nesta semana: ${stats.weekSessions} ${stats.weekSessions === 1 ? "sessão" : "sessões"} · ${stats.weekMinutes} min`
                    : null,
                  stats.streakDays > 0
                    ? `sequência de ${stats.streakDays} ${stats.streakDays === 1 ? "dia" : "dias"}`
                    : null,
                ].filter(Boolean).join(" · ")}.
              </p>
            )}
            {stats.recent.length > 0 && (
              <div className="mt-2">
                <VerMais ariaLabel="últimas sessões">
                  <ul className="divide-y divide-dashed divide-[var(--line)] text-sm">
                    {stats.recent.map((log) => (
                      <li key={log.id} className="flex min-h-11 flex-wrap items-center gap-x-2 py-1.5">
                        <span className="min-w-0 flex-1 break-words font-semibold">
                          {focusGoalLabel(log, data.subjects)}
                        </span>
                        <span className="shrink-0 font-semibold text-[var(--muted)]">
                          {log.date === today ? "hoje" : writtenDate(log.date)}{" "}
                          <span className="chip bg-[var(--mint-soft)] num tabular-nums text-[var(--ink)]">{log.minutes} min</span>
                        </span>
                        <button
                          type="button"
                          className="btn-ghost flex min-h-11 min-w-11 items-center justify-center px-2"
                          title="Excluir esta sessão"
                          aria-label={`Excluir sessão ${focusGoalLabel(log, data.subjects)} de ${writtenDate(log.date)}`}
                          onClick={() =>
                            update((d) => { d.focusLogs = d.focusLogs.filter((x) => x.id !== log.id); }, "Sessão excluída")
                          }
                        >
                          <Trash size={17} aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                </VerMais>
              </div>
            )}
          </>
        ) : (
          <Empty icon={Timer} accent="peach" text="Nenhuma sessão registrada." />
        )}
      </section>

      <section className="card animate-rise" style={{ animationDelay: "60ms" }} aria-label="Estudo planejado">
        <SectionTitle
          icon={CalendarDots}
          accent="sky"
          action={
            <button type="button" className="btn-ghost min-h-11 px-3 text-sm"
              aria-expanded={showPlan} aria-controls="planejar-estudo" onClick={() => {
                if (!showPlan) setPlanDate(todayStr());
                setShowPlan((v) => !v);
              }}>
               {showPlan ? "Fechar planejamento" : "Planejar estudo"}
            </button>
          }
        >
          Planejado
        </SectionTitle>
        {planned.length === 0 && !showPlan && (
          <p className="text-sm font-semibold text-[var(--muted)]">
            Nenhum estudo planejado.
          </p>
        )}
        {planned.length > 0 && (
          <ul className="divide-y divide-dashed divide-[var(--line)]">
            {planned.map((item) => (
              <li key={item.id} className="flex min-h-11 flex-wrap items-center gap-2 py-1.5">
                <label className="flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--mint-soft)]">
                  <input
                    type="checkbox"
                    className="check-note"
                    checked={item.done}
                    aria-label={`Concluir estudo planejado ${item.title}`}
                    onChange={() =>
                      update((d) => {
                        const x = d.studyItems.find((y) => y.id === item.id);
                        if (x) x.done = !x.done;
                      }, item.done ? "Estudo desmarcado" : "Estudo concluído")
                    }
                  />
                </label>
                <span className="min-w-0 flex-1 basis-32">
                  <span className={`block break-words font-semibold ${item.done ? "line-through text-[var(--muted)]" : ""}`}>{item.title}</span>
                  <span className="block text-[13px] font-semibold text-[var(--muted)]">
                    <span className={!item.done && item.date && item.date <= today ? "marker font-bold text-[var(--ink)]" : undefined}>
                      {item.date === today ? "hoje" : item.date && item.date < today ? `atrasado (${writtenDate(item.date)})` : item.date ? writtenDate(item.date) : ""}
                    </span>
                    {item.time ? ` · ${item.time}` : ""} · {plannedMinutesOf(item)} min
                    {item.done ? " · feito" : ""}
                  </span>
                </span>
                <span className="ml-auto flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  className="btn min-h-11 shrink-0 px-4 text-sm"
                  aria-label={`Começar sessão de foco: ${item.title}`}
                  onClick={() => {
                    setSeed({ ...focusSeedFor(item), nonce: Date.now() });
                    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                    window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
                  }}
                >
                   Estudar
                </button>
                <button
                  type="button"
                  className="btn-ghost flex min-h-11 min-w-11 shrink-0 items-center justify-center px-2"
                  title="Excluir este planejado"
                  aria-label={`Excluir estudo planejado ${item.title}`}
                  onClick={() =>
                    update((d) => { d.studyItems = d.studyItems.filter((x) => x.id !== item.id); }, "Planejado excluído")
                  }
                >
                  <Trash size={17} aria-hidden />
                </button>
                </span>
              </li>
            ))}
          </ul>
        )}
        {showPlan && (
          <form id="planejar-estudo" className="animate-rise mt-3 space-y-2.5" onSubmit={addPlan}>
            <Field label="Estudo para planejar">
              <input className="input min-h-11" placeholder="Ex.: revisar frações"
                value={planTitle} onChange={(e) => setPlanTitle(e.target.value)}
                aria-label="Estudo para planejar" />
            </Field>
            <div className="grid gap-2 sm:grid-cols-2">
              <DateField label="Dia" value={planDate} onChange={setPlanDate} required shortcut="amanha" />
              <TimeField label="Hora (opcional, 24h)" value={planTime} onChange={setPlanTime} />
            </div>
            <div>
              <span className="field-label">Duração da sessão</span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Duração planejada">
                {PLANNED_DURATIONS.map((m) => (
                  <button key={m} type="button" className="choice-chip min-h-11 px-3.5"
                    aria-pressed={planMinutes === m} aria-label={`${m} minutos de sessão`} onClick={() => setPlanMinutes(m)}>
                    {m} min
                  </button>
                ))}
              </div>
            </div>
            {!planTitle.trim() && (
              <p className="text-[13px] font-semibold text-[var(--muted)]">Falta o que você vai estudar.</p>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn min-h-12 px-5 text-base" disabled={!planTitle.trim() || !planDate}>
                 Planejar estudo
              </button>
              <button type="button" className="btn-ghost min-h-11 px-4" onClick={() => setShowPlan(false)}>
                Cancelar
              </button>
            </div>
          </form>
        )}
        {onNavigate && (
          <p className="mt-3 text-sm font-semibold text-[var(--muted)]">
            Também está no calendário.{" "}
            <button type="button" className="pressable min-h-11 font-bold text-[var(--ink)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4"
              onClick={() => onNavigate("calendario")}>
              Abrir Calendário
            </button>
          </p>
        )}
      </section>
    </div>
  );
}
