"use client";

import { brl, greeting, longDate, shortDate } from "@/lib/dates";
import { MOOD_NAMES } from "@/lib/humor";
import { widgetSummary } from "@/lib/pwa-v30";
import { useData } from "./DataContext";
import { NumeroGirando } from "./ui";
import {
  Calendar, CheckSquare, House, Leaf, LogoMark, MOOD_FACES, Receipt, Smiley,
  type AppIcon,
} from "./icons";

export function WidgetHoje({ today }: { today: string }) {
  const { data } = useData();
  const modules = data.settings.modules;
  const s = widgetSummary(data, today);
  // humor fora de 1–5 (sync/cache quebrado) não pode derrubar a página
  const moodOk = s.mood != null && s.mood >= 1 && s.mood <= 5 ? s.mood : null;
  const MoodFace = moodOk != null ? MOOD_FACES[moodOk - 1] : null;

  const actions: { label: string; href: string; icon: AppIcon }[] = [
    { label: "Abrir Hoje", href: "/hoje", icon: House },
    { label: "Nova tarefa", href: "/tarefas?atalho=tarefa", icon: CheckSquare },
    ...(modules.financas
      ? [{ label: "Novo gasto", href: "/financas?atalho=gasto", icon: Receipt }]
      : []),
    ...(modules.humor
      ? [{ label: "Humor", href: "/humor?atalho=humor", icon: Smiley }]
      : []),
  ];

  return (
    <main className="mx-auto w-full max-w-md px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))]">
      <header className="mb-4 flex items-start gap-3 px-0.5">
        <LogoMark size={40} />
        <div className="min-w-0">
          <h1 className="font-hand break-words text-2xl leading-tight">
            {greeting()}
            {data.settings.name ? `, ${data.settings.name}` : ""}.
          </h1>
          <p className="mt-1 text-sm font-semibold text-[var(--muted)]">{longDate(today)}</p>
          <p className="mt-1.5 text-sm font-semibold leading-snug">
            <span className="marker">
              {s.tasksOverdue.length + s.tasksToday.length === 0
                ? "nenhuma tarefa pra hoje"
                : `${s.tasksOverdue.length + s.tasksToday.length} tarefa${s.tasksOverdue.length + s.tasksToday.length === 1 ? "" : "s"}${s.tasksOverdue.length ? ` (${s.tasksOverdue.length} atrasada${s.tasksOverdue.length === 1 ? "" : "s"})` : ""}`}
              {modules.calendario ? ` · ${s.agenda.length} compromisso${s.agenda.length === 1 ? "" : "s"}` : ""}
              {s.habitsTotal > 0 ? ` · hábitos ${s.habitsDone}/${s.habitsTotal}` : ""}
            </span>
          </p>
        </div>
      </header>

      <section className="card" aria-label="Resumo de hoje">
        <div>
          <h2 className="section-hand flex items-center gap-1.5">
            <CheckSquare size={19} aria-hidden className="shrink-0 text-[var(--ink)] opacity-75" />
            <span className="marker">Tarefas</span>
          </h2>
          {s.tasksOverdue.length === 0 && s.tasksToday.length === 0 ? (
            <p className="mt-2 text-sm font-semibold leading-relaxed text-[var(--muted)]">
              Nada atrasado nem pra hoje.
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-sm font-semibold">
              {s.tasksOverdue.slice(0, 3).map((t) => (
                <li key={t.id} className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 break-words">{t.title}</span>
                  <span className="shrink-0 text-[13px] text-[var(--rose)]">
                    era {shortDate(t.dueDate!)}
                  </span>
                </li>
              ))}
              {s.tasksOverdue.length > 3 && (
                <li className="text-[13px] text-[var(--rose)]">
                  e mais {s.tasksOverdue.length - 3}{" "}
                  {s.tasksOverdue.length - 3 === 1 ? "atrasada" : "atrasadas"}
                </li>
              )}
              {s.tasksToday.slice(0, 4).map((t) => (
                <li key={t.id} className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 break-words">{t.title}</span>
                  {t.dueTime && (
                    <span className="shrink-0 text-[13px] text-[var(--muted)]">{t.dueTime}</span>
                  )}
                </li>
              ))}
              {s.tasksToday.length > 4 && (
                <li className="text-[13px] text-[var(--muted)]">
                  e mais {s.tasksToday.length - 4} pra hoje
                </li>
              )}
            </ul>
          )}
        </div>

        {modules.calendario && (
          <div className="mt-4 border-t-[1.5px] border-dashed border-[var(--pencil)] pt-4">
            <h2 className="section-hand flex items-center gap-1.5">
              <Calendar size={19} aria-hidden className="shrink-0 text-[var(--ink)] opacity-75" />
              <span className="marker">Agenda de hoje</span>
            </h2>
            {s.agenda.length === 0 ? (
              <p className="mt-2 text-sm font-semibold leading-relaxed text-[var(--muted)]">
                Nenhum compromisso hoje.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-sm font-semibold">
                {s.agenda.slice(0, 4).map((e, i) => (
                  <li key={`${e.title}-${i}`} className="flex items-baseline gap-2">
                    <span className="min-w-12 shrink-0 whitespace-nowrap text-[13px] text-[var(--muted)]">
                      {e.time ?? "sem hora"}
                    </span>
                    <span className="min-w-0 flex-1 break-words">{e.title}</span>
                  </li>
                ))}
                {s.agenda.length > 4 && (
                  <li className="text-[13px] text-[var(--muted)]">
                    e mais {s.agenda.length - 4} hoje
                  </li>
                )}
              </ul>
            )}
          </div>
        )}

        {(s.habitsTotal > 0 || modules.humor) && (
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3 border-t-[1.5px] border-dashed border-[var(--pencil)] pt-4">
            {s.habitsTotal > 0 && (
              <p className="flex items-center gap-2 text-sm font-semibold">
                <Leaf size={19} aria-hidden className="shrink-0 text-[var(--ink)] opacity-75" />
                Hábitos de hoje:{" "}
                <span className="font-bold">
                  {s.habitsDone} de {s.habitsTotal}
                </span>
              </p>
            )}
            {modules.humor && (
              <p className="flex items-center gap-2 text-sm font-semibold">
                {MoodFace ? (
                  <>
                    <MoodFace size={24} aria-hidden className="shrink-0" />
                    Humor: <span className="font-bold">{MOOD_NAMES[moodOk! - 1]}</span>
                  </>
                ) : (
                  <>
                    <Smiley size={19} aria-hidden className="shrink-0 text-[var(--ink)] opacity-75" />
                    Humor ainda não marcado
                  </>
                )}
              </p>
            )}
          </div>
        )}

        {s.spentTodayCents != null && s.spentMonthCents != null && (
          <div className="mt-4 border-t-[1.5px] border-dashed border-[var(--pencil)] pt-4">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
              <Receipt size={19} aria-hidden className="shrink-0 text-[var(--ink)] opacity-75" />
              Gasto hoje: <span className="marker"><NumeroGirando valor={s.spentTodayCents} formatar={(n) => brl(Math.round(n))} /></span>
              <span className="text-[var(--muted)]">
                · no mês: <NumeroGirando valor={s.spentMonthCents} formatar={(n) => brl(Math.round(n))} />
              </span>
            </p>
          </div>
        )}
      </section>

      <nav className="mt-4 grid grid-cols-2 gap-2" aria-label="Abrir no Polenca Control">
        {actions.map(({ label, href, icon: Icon }, i) => (
          <a key={label} href={href}
            className={`btn min-h-11 justify-center px-3 text-sm ${actions.length % 2 === 1 && i === actions.length - 1 ? "col-span-2" : ""}`}>
            <Icon size={19} aria-hidden className="shrink-0" />
            {label}
          </a>
        ))}
      </nav>

      <p className="mt-4 px-1 text-[13px] font-semibold leading-relaxed text-[var(--muted)]">
        Pra deixar na tela inicial: menu do navegador → adicionar à tela inicial.
      </p>
    </main>
  );
}
