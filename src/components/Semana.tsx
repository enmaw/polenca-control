"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CalendarCheck,
  ChartLine,
  Check,
  ClipboardText,
  Fire,
  ListChecks,
  MoonStars,
  Smiley,
  Sparkle,
  Trophy,
  Wallet,
} from "./icons";
import {
  HabitIcon,
  accentVars,
  type Accent,
  type AppIcon,
} from "./icons";
import { addDays, addMonths, brl, hourNow, monthName, monthTitle, monthOf, shortDate, todayStr, weekStart, weekday } from "@/lib/dates";
import { mesDesbloqueado, semanaDesbloqueada } from "@/lib/revisao";
import {
  habitStreak,
  habitWeekCount,
  historicalMonthAverage,
  monthSummary,
  weekSummary,
} from "@/lib/stats";
import { uid } from "@/lib/types";
import { useData } from "./DataContext";
import { Collapsible, Empty, Field, NumeroGirando, SectionTitle } from "./ui";
import { Sheet } from "./Sheet";

function useHoraAtual(): number {
  const [hora, setHora] = useState(hourNow);
  useEffect(() => {
    const id = setInterval(() => {
      const h = hourNow();
      setHora((atual) => (atual === h ? atual : h));
    }, 30_000);
    return () => clearInterval(id);
  }, []);
  return hora;
}

export function RevisaoSemana({ weekStartDate }: { weekStartDate: string }) {
  const { data, update } = useData();
  const today = todayStr();
  const ws = weekStart(weekStartDate);
  const summary = weekSummary(data, ws);
  const semanaPassada = ws < weekStart(today);
  const hora = useHoraAtual();
  const desbloqueada = semanaDesbloqueada(ws, today, hora);
  const existingNote = data.weeklyNotes.find((n) => n.weekStart === ws);
  const [note, setNote] = useState<string | null>(null);
  const noteValue = note ?? existingNote?.note ?? "";
  const [planFocus, setPlanFocus] = useState<string | null>(null);
  const [planHabits, setPlanHabits] = useState<string[] | null>(null);
  const planFocusValue = planFocus ?? existingNote?.focus ?? "";
  const planHabitIds = planHabits ?? existingNote?.habitIds ?? [];

    const heatDays = useMemo(() => {
      const first = addDays(weekStart(today), -25 * 7);
      return Array.from({ length: 26 * 7 }, (_, i) => addDays(first, i))
        .filter((day) => day <= today);
    }, [today]);
  const activity = useMemo(() => {
    const negativos = new Set(
      data.habits.filter((h) => (h.kind ?? "positivo") === "negativo").map((h) => h.id),
    );
    const map = new Map<string, number>();
    for (const l of data.habitLogs) {
      if (!negativos.has(l.habitId)) map.set(l.date, (map.get(l.date) ?? 0) + 1);
    }
    return map;
  }, [data.habitLogs, data.habits]);
  const maxActivity = Math.max(1, ...activity.values());
  const activityDays = heatDays.filter((day) => (activity.get(day) ?? 0) > 0);
  const activityTotal = heatDays.reduce((sum, day) => sum + (activity.get(day) ?? 0), 0);
  const bestActivityDay = activityDays.reduce<string | null>(
    (best, day) => !best || (activity.get(day) ?? 0) > (activity.get(best) ?? 0) ? day : best,
    null,
  );

    const marcos: { label: string; detail: string; icon: AppIcon; accent: Accent }[] = [];
  for (const h of data.habits.filter((x) => (x.kind ?? "positivo") === "positivo")) {
    const streak = habitStreak(data, h.id, today);
    if (streak >= 3) marcos.push({ label: `${h.name}: ${streak} dias seguidos`, detail: "Sequência ativa", icon: Fire, accent: "peach" });
    const total = data.habitLogs.filter((l) => l.habitId === h.id).length;
    if (total >= 10) marcos.push({ label: `${h.name}: ${total} registros`, detail: "Desde o começo", icon: Sparkle, accent: "mint" });
  }
  for (const g of data.goals.filter((x) => x.archivedAt)) {
    marcos.push({ label: `Meta batida: ${g.title}`, detail: monthName(g.month), icon: Trophy, accent: "butter" });
  }
  const tasksDoneTotal = data.tasks.filter((t) => t.done).length;
  if (tasksDoneTotal >= 10) marcos.push({ label: `${tasksDoneTotal} tarefas concluídas`, detail: "Desde o começo", icon: ListChecks, accent: "lavender" });
  const diaryDays = data.settings.modules.humor
    ? data.checkins.filter((c) => c.diary.trim()).length
    : 0;
  if (diaryDays >= 7) marcos.push({ label: `${diaryDays} dias de diário`, detail: "Uma linha de cada vez", icon: Sparkle, accent: "pink" });
  if (summary.bestDay && summary.bestScore >= 80) {
    marcos.push({
      label: `Melhor dia da semana: ${shortDate(summary.bestDay)}`,
      detail: `Nota do dia: ${summary.bestScore}`,
      icon: Trophy,
      accent: "butter",
    });
  }

  const stats: { label: string; value: string; icon: AppIcon; accent: Accent }[] = [
    { label: "Hábitos", value: summary.habitsPct != null ? `${summary.habitsPct}%` : "—", icon: Sparkle, accent: "mint" },
    { label: "Tarefas feitas", value: String(summary.tasksDone), icon: ListChecks, accent: "lavender" },
    ...(data.settings.modules.financas
      ? [{ label: "Gastos", value: brl(summary.spentCents), icon: Wallet, accent: "butter" as const }]
      : []),
    ...(data.settings.modules.humor
      ? [{ label: "Humor médio", value: summary.avgMood != null ? `${String(summary.avgMood).replace(".", ",")}/5` : "—", icon: Smiley, accent: "rose" as const }]
      : []),
  ];

  return (
    <div className="space-y-4">
      <section className="card">
        <SectionTitle icon={Calendar} accent="lavender">Revisão da semana</SectionTitle>
        <p className="mb-1 text-[13px] font-semibold text-[var(--muted)]">
          {shortDate(ws)} a {shortDate(summary.days[6])}
        </p>
        {!desbloqueada ? (
          <p className="flex items-start gap-2.5 text-sm font-semibold text-[var(--muted)]">
            <MoonStars size={20} aria-hidden className="mt-0.5 shrink-0 text-[var(--ink)] opacity-75" />
            <span>{ws > weekStart(today)
              ? "A revisão abre no domingo à noite dessa semana."
              : "A revisão abre domingo à noite. O plano fica abaixo."}</span>
          </p>
        ) : (
        <ul className="flex flex-wrap gap-1.5" aria-label="Resumo da semana">
          {stats.map((st, i) => {
            const StatIcon = st.icon;
            return (
              <li
                key={st.label}
                className="inline-flex min-h-9 items-center gap-1.5 border-[1.5px] border-[var(--pencil)] px-3 text-sm font-semibold [border-radius:225px_12px_255px_12px/12px_255px_12px_225px]"
                style={{
                  background: accentVars(st.accent).soft,
                  transform: i % 2 ? "rotate(0.6deg)" : "rotate(-0.6deg)",
                }}
              >
                <StatIcon size={17} aria-hidden className="shrink-0 text-[var(--ink)] opacity-75" />
                {st.label.toLowerCase()}{" "}
                <span className="font-bold text-[var(--ink)]">{st.value}</span>
              </li>
            );
          })}
        </ul>
        )}
        {desbloqueada && summary.insight && (
          <p className="mt-3 flex items-start gap-2.5 border-t border-dashed border-[var(--pencil)] px-1 pt-3 text-sm font-semibold">
            <Sparkle size={20} aria-hidden className="mt-0.5 shrink-0 text-[var(--ink)] opacity-75" />
            <span>{summary.insight}</span>
          </p>
        )}
        {desbloqueada && (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
          <Field label="Nota da semana" className="min-w-0 flex-1">
            <input id="nota-semana" className="input" placeholder="Como foi a semana?"
              value={noteValue} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <button
            className="btn min-h-11 shrink-0 justify-center"
            disabled={note === null || note === (existingNote?.note ?? "")}
            onClick={() => {
              update((d) => {
                const existing = d.weeklyNotes.find((n) => n.weekStart === ws);
                if (existing) existing.note = noteValue;
                else d.weeklyNotes.push({ id: uid(), weekStart: ws, note: noteValue, focus: "", habitIds: [] });
              }, "Nota da semana salva");
              setNote(null);
            }}
          >
            {note === null && existingNote?.note ? "Nota salva" : "Salvar nota"}
          </button>
        </div>
        )}
      </section>

      {!semanaPassada && (
      <section className="card">
        <SectionTitle icon={ClipboardText} accent="lavender">Planejamento da semana</SectionTitle>
        <Field label="Foco da semana">
          <input id="foco-semana" className="input" placeholder="Ex.: fechar o projeto X, dormir cedo…"
            value={planFocusValue} onChange={(e) => setPlanFocus(e.target.value)} />
        </Field>
        {data.habits.length > 0 && (
          <>
            <p className="mb-1.5 mt-3 text-sm font-semibold">Hábitos-alvo da semana <span className="font-semibold text-[var(--muted)]">· toque pra escolher</span></p>
            <div className="flex flex-wrap gap-1.5">
              {data.habits
                .filter((h) => (h.kind ?? "positivo") === "positivo")
                .map((h) => {
                  const active = planHabitIds.includes(h.id);
                  const count = habitWeekCount(data, h.id, ws);
                  const target = h.targetPerWeek ?? 7;
                  return (
                    <button
                      key={h.id}
                      aria-pressed={active}
                      className="choice-chip inline-flex items-center gap-1.5 text-sm"
                      onClick={() =>
                        setPlanHabits(
                          active
                            ? planHabitIds.filter((x) => x !== h.id)
                            : [...planHabitIds, h.id],
                        )
                      }
                    >
                      {active && <Check size={15} aria-hidden />}
                      <HabitIcon icon={h.icon} color={h.color} size={15} />
                      {h.name} · {count}/{target}
                    </button>
                  );
                })}
            </div>
          </>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            className="btn min-h-11 justify-center max-sm:w-full"
            disabled={planFocus === null && planHabits === null}
            onClick={() => {
              update((d) => {
                const existing = d.weeklyNotes.find((n) => n.weekStart === ws);
                if (existing) {
                  existing.focus = planFocusValue;
                  existing.habitIds = planHabitIds;
                } else {
                  d.weeklyNotes.push({
                    id: uid(),
                    weekStart: ws,
                    note: "",
                    focus: planFocusValue,
                    habitIds: planHabitIds,
                  });
                }
              }, "Plano da semana salvo");
              setPlanFocus(null);
              setPlanHabits(null);
            }}
          >
            {planFocus === null && planHabits === null && (existingNote?.focus || (existingNote?.habitIds.length ?? 0) > 0)
              ? "Plano salvo"
              : "Salvar plano"}
          </button>
        </div>
      </section>
      )}

      {desbloqueada && (
      <Collapsible title="Ver mais da revisão" hint="Atividade e marcos">
      <section className="px-1" aria-label="Atividade">
        <SectionTitle icon={Fire} accent="mint">Atividade · últimos 6 meses</SectionTitle>
        {activityTotal === 0 ? (
          <Empty icon={Fire} accent="mint" text="Sem atividade ainda." />
        ) : (
          <div className="overflow-x-auto pb-1">
            <div
              className="grid w-max grid-flow-col gap-[3px]"
              style={{ gridTemplateRows: "repeat(7, 12px)" }}
              role="img"
              aria-label={`Mapa de atividade dos últimos 6 meses: ${activityTotal} marcações em ${activityDays.length} dias${bestActivityDay ? `; melhor dia ${shortDate(bestActivityDay)}, com ${activity.get(bestActivityDay)} marcações` : ""}`}
            >
              {heatDays.map((day) => {
                const count = activity.get(day) ?? 0;
                const intensity = count === 0 ? 0 : 0.3 + 0.7 * (count / maxActivity);
                return (
                  <span
                    key={day}
                    aria-hidden
                    title={`${day.slice(8)}/${day.slice(5, 7)}/${day.slice(0, 4)}: ${count} hábito(s) marcado(s)`}
                    className="h-3 w-3 [border-radius:6px_2px_7px_2px/2px_7px_2px_6px]"
                    style={{
                      background: count === 0
                        ? "var(--surface)"
                        : `color-mix(in srgb, var(--viz-3) ${Math.round(intensity * 100)}%, var(--mint-soft))`,
                      gridRowStart: ((weekday(day) + 6) % 7) + 1,
                    }}
                  />
                );
              })}
            </div>
          </div>
        )}
        {activityTotal > 0 && (
          <p className="mt-1.5 text-[13px] font-semibold text-[var(--muted)]">
            Quanto mais escuro, mais hábitos no dia. Arraste pro lado pra ver meses anteriores.
          </p>
        )}
      </section>

      <section className="px-1" aria-label="Marcos">
        <SectionTitle icon={Trophy} accent="butter">Marcos</SectionTitle>
        {marcos.length === 0 ? (
          <Empty icon={Trophy} accent="butter" text="Nenhum marco ainda." />
        ) : (
          <ul className="divide-y divide-dashed divide-[var(--line)]">
            {marcos.slice(0, 6).map((m) => {
              const MarcoIcon = m.icon;
              return (
              <li key={m.label} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-0.5 px-1 py-2">
                <span className="shrink-0 text-[var(--ink)] opacity-75" aria-hidden>
                  <MarcoIcon size={20} />
                </span>
                <span className="min-w-0 flex-1 basis-44 break-words font-semibold">{m.label}</span>
                <span className="shrink-0 text-[13px] font-semibold text-[var(--muted)]">{m.detail}</span>
              </li>
              );
            })}
          </ul>
        )}
      </section>
      </Collapsible>
      )}
    </div>
  );
}

function fmtAvg(v: number | null, suffix: string): string {
  return v == null ? "—" : `${String(v).replace(".", ",")}${suffix}`;
}

function delta(current: number | null, previous: number | null, invert = false): string {
  if (current == null || previous == null || current === previous) return "";
  const diff = Math.round((current - previous) * 10) / 10;
  const better = invert ? diff < 0 : diff > 0;
  const sign = diff > 0 ? "+" : "";
  return ` (${sign}${String(diff).replace(".", ",")} em relação ao mês anterior${better ? ", melhor" : ""})`;
}

export function RevisaoMes({ month: shownMonth }: { month: string }) {
  const { data } = useData();
  const today = todayStr();
  const month = shownMonth;
  const hora = useHoraAtual();
  const desbloqueado = mesDesbloqueado(month, today, hora);
  const summary = monthSummary(data, month, today);
  const previous = monthSummary(data, addMonths(month, -1), today);
  const historical = historicalMonthAverage(data, month, today);
  const [aberto, setAberto] = useState(false);
  const [passo, setPasso] = useState(0);

  const rows: { label: string; value: string }[] = [
    {
      label: "Hábitos",
      value: `${summary.habitsPct != null ? `${summary.habitsPct}%` : "—"}${delta(summary.habitsPct, previous.habitsPct)}`,
    },
    {
      label: "Tarefas feitas",
      value: `${summary.tasksDone}${delta(summary.tasksDone, previous.hasData ? previous.tasksDone : null)}`,
    },
    ...(data.settings.modules.humor
      ? [
          {
            label: "Humor médio",
            value: `${fmtAvg(summary.avgMood, "/5")}${delta(summary.avgMood, previous.avgMood)}`,
          },
          {
            label: "Sono médio",
            value: `${fmtAvg(summary.avgSleep, "h")}${delta(summary.avgSleep, previous.avgSleep)}`,
          },
        ]
      : []),
    ...(data.settings.modules.financas
      ? [
          { label: "Entradas", value: brl(summary.incomeCents) },
          {
            label: "Gastos",
            value: `${brl(summary.spentCents)}${summary.budgetCents > 0 ? ` de ${brl(summary.budgetCents)} de orçamento (${Math.round((summary.spentCents / summary.budgetCents) * 100)}%)` : ""}`,
          },
        ]
      : []),
    {
      label: "Metas do mês",
      value:
        summary.goalsTotal > 0
          ? `${summary.goalsDone} de ${summary.goalsTotal} batidas`
          : "nenhuma meta neste mês",
    },
    {
      label: "Maior sequência",
      value: summary.bestStreak
        ? `${summary.bestStreak.habitName}: ${summary.bestStreak.days} dias`
        : "—",
    },
    ...(data.settings.modules.estudos
      ? [{ label: "Foco", value: `${summary.focusMinutes} min` }]
      : []),
  ];

  type Cartao = {
    titulo: string;
    valor?: number;
    formatar?: (n: number) => string;
    frase: string;
    accent: Accent;
    icon: AppIcon;
  };
  const cartoes: Cartao[] = [
    {
      titulo: monthTitle(month, today),
      frase: "toca pra ver",
      accent: "lavender",
      icon: Sparkle,
    },
    ...(summary.habitsPct != null
      ? [{
          titulo: "Hábitos",
          valor: summary.habitsPct,
          formatar: (n: number) => `${Math.round(n)}%`,
          frase: "dos hábitos do mês",
          accent: "mint" as const,
          icon: Sparkle,
        }]
      : []),
    ...(summary.bestStreak
      ? [{
          titulo: "Maior sequência",
          valor: summary.bestStreak.days,
          formatar: (n: number) => `${Math.round(n)} dias`,
          frase: `seguidos de ${summary.bestStreak.habitName}`,
          accent: "peach" as const,
          icon: Fire,
        }]
      : []),
    ...(summary.tasksDone > 0
      ? [{
          titulo: "Tarefas feitas",
          valor: summary.tasksDone,
          frase: summary.tasksDone === 1 ? "tarefa feita" : "tarefas feitas",
          accent: "lavender" as const,
          icon: ListChecks,
        }]
      : []),
    ...(data.settings.modules.humor && summary.avgMood != null
      ? [{
          titulo: "Humor médio",
          valor: summary.avgMood,
          formatar: (n: number) => `${(Math.round(n * 10) / 10).toFixed(1).replace(".", ",")}/5`,
          frase: summary.avgSleep != null
            ? `com sono médio de ${fmtAvg(summary.avgSleep, "h")} por noite`
            : "nos dias que você marcou",
          accent: "rose" as const,
          icon: Smiley,
        }]
      : []),
    ...(data.settings.modules.financas && (summary.spentCents > 0 || summary.incomeCents > 0)
      ? [{
          titulo: "Gastos do mês",
          valor: summary.spentCents,
          formatar: (n: number) => brl(Math.round(n)),
          frase: summary.budgetCents > 0
            ? `de ${brl(summary.budgetCents)} de orçamento · entraram ${brl(summary.incomeCents)}`
            : `entraram ${brl(summary.incomeCents)} no mês`,
          accent: "butter" as const,
          icon: Wallet,
        }]
      : []),
    ...(data.settings.modules.estudos && summary.focusMinutes > 0
      ? [{
          titulo: "Foco",
          valor: summary.focusMinutes,
          formatar: (n: number) => `${Math.round(n)} min`,
          frase: "de foco registrado no mês",
          accent: "peach" as const,
          icon: Fire,
        }]
      : []),
    ...(summary.goalsTotal > 0
      ? [{
          titulo: "Metas do mês",
          valor: summary.goalsDone,
          formatar: (n: number) => `${Math.round(n)} de ${summary.goalsTotal}`,
          frase: summary.goalsDone === summary.goalsTotal
            ? "todas as metas batidas"
            : "metas batidas no mês",
          accent: "butter" as const,
          icon: Trophy,
        }]
      : []),
  ];
  const cartao = cartoes[Math.min(passo, cartoes.length - 1)];
  const CartaoIcon = cartao.icon;
  const ultimo = passo >= cartoes.length - 1;

  const compartilhar = async () => {
    const texto = [
      `Meu mês no Polenca Control: ${monthTitle(month, today)}`,
      ...rows.filter((r) => r.value !== "—").map((r) => `${r.label}: ${r.value}`),
    ].join("\n");
    try {
      if (navigator.share) await navigator.share({ title: "Revisão do mês", text: texto });
      else await navigator.clipboard.writeText(texto);
    } catch {
      // compartilhar cancelado não é erro pra mostrar
    }
  };

  return (
    <section className="card" id="revisao-mes" aria-label="Revisão do mês">
      <SectionTitle accent="lavender">Revisão do mês</SectionTitle>
      <p className="num mb-1 text-[13px] text-[var(--muted)]">{monthTitle(month, today)}</p>
      {!desbloqueado ? (
        <p className="flex items-start gap-2.5 text-sm font-semibold text-[var(--muted)]">
          <MoonStars size={20} aria-hidden className="mt-0.5 shrink-0 text-[var(--ink)] opacity-75" />
          <span>
            {month > monthOf(today)
              ? "A revisão abre na noite do último dia do mês."
              : `A revisão abre na noite do último dia de ${monthName(month)}.`}
          </span>
        </p>
      ) : !summary.hasData ? (
        <Empty icon={CalendarCheck} accent="lavender" text="Nada registrado neste mês." />
      ) : (
        <>
          <p className="font-hand text-xl leading-snug">
            <span className="marker">seu mês fechou</span>
          </p>
          <button
            type="button"
            className="btn pressable mt-3 min-h-11 justify-center max-sm:w-full"
            onClick={() => { setPasso(0); setAberto(true); }}
          >
            <Sparkle size={18} aria-hidden /> Abrir a revisão do mês
          </button>
          <dl className="mt-4 grid gap-x-6 sm:grid-cols-2">
            {rows.map((r) => (
              <div key={r.label} className="flex flex-col gap-y-0.5 border-t border-dashed border-[var(--line)] px-1 py-2">
                <dt className="font-hand text-lg leading-none text-[var(--muted)]">{r.label}</dt>
                <dd className="num min-w-0 break-words text-[15px]">{r.value}</dd>
              </div>
            ))}
          </dl>
          {historical.months > 0 && (
            <p className="mt-3 flex items-start gap-2.5 border-t border-dashed border-[var(--pencil)] px-1 pt-3 text-sm leading-relaxed">
              <ChartLine size={20} aria-hidden className="mt-0.5 shrink-0 text-[var(--ink)] opacity-75" />
              <span><strong>Comparando com sua média</strong> (<span className="num">{historical.months}</span> mês(es) anteriores):
              {historical.habitsPct != null && summary.habitsPct != null &&
                ` hábitos ${summary.habitsPct}% (média de ${historical.habitsPct}%);`}
              {historical.tasksDone != null &&
                ` tarefas ${summary.tasksDone} (média de ${String(historical.tasksDone).replace(".", ",")});`}
              {historical.avgMood != null && summary.avgMood != null &&
                ` humor ${String(summary.avgMood).replace(".", ",")} (média de ${String(historical.avgMood).replace(".", ",")});`}
              {historical.spentCents != null &&
                ` gastos ${brl(summary.spentCents)} (média de ${brl(Math.round(historical.spentCents))}).`}
              </span>
            </p>
          )}
        </>
      )}

      {aberto && desbloqueado && summary.hasData && (
        <Sheet
          title="Revisão do mês"
          subtitle={monthTitle(month, today)}
          onClose={() => setAberto(false)}
        >
          <div
            className={`sticky-note animate-rise px-5 py-8 text-center ${ultimo ? "" : "cursor-pointer"}`}
            style={{
              background: accentVars(cartao.accent).soft,
              transform: passo % 2 ? "rotate(0.6deg)" : "rotate(-0.6deg)",
            }}
            aria-live="polite"
            onClick={() => {
              if (!ultimo) setPasso((p) => Math.min(cartoes.length - 1, p + 1));
            }}
          >
            <CartaoIcon size={34} aria-hidden className="mx-auto text-[var(--ink)] opacity-75" />
            <p className="font-hand mt-2 text-[22px] leading-tight">
              <span className="marker">{cartao.titulo}</span>
            </p>
            {cartao.valor != null && (
              <p className="mt-3 text-[44px] leading-none">
                <NumeroGirando valor={cartao.valor} formatar={cartao.formatar} />
              </p>
            )}
            <p className="mx-auto mt-3 max-w-xs text-[15px] font-semibold leading-snug text-[var(--muted)]">
              {cartao.frase}
            </p>
          </div>

          <div className="mt-4 flex items-center justify-center gap-1.5" aria-hidden>
            {cartoes.map((c, i) => (
              <span
                key={c.titulo}
                className="h-2.5 border-[1.5px] border-[var(--pencil)] transition-all duration-300"
                style={{
                  width: i === passo ? "1.6rem" : "0.625rem",
                  borderRadius: "225px 8px 255px 8px / 8px 255px 8px 225px",
                  background: i === passo ? "var(--marker)" : "var(--surface)", color: i === passo ? "var(--marker-ink)" : undefined,
                }}
              />
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-ghost min-h-11 justify-center px-4"
              disabled={passo === 0}
              onClick={() => setPasso((p) => Math.max(0, p - 1))}
            >
              Voltar
            </button>
            {!ultimo ? (
              <button
                type="button"
                className="btn pressable min-h-11 flex-1 justify-center"
                onClick={() => setPasso((p) => Math.min(cartoes.length - 1, p + 1))}
              >
                Próximo
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn-ghost min-h-11 justify-center px-4"
                  onClick={compartilhar}
                >
                  Compartilhar
                </button>
                <button
                  type="button"
                  className="btn pressable min-h-11 flex-1 justify-center"
                  onClick={() => setAberto(false)}
                >
                  Fechar
                </button>
              </>
            )}
          </div>
          <p className="num mt-2 text-center text-[13px] text-[var(--muted)]" role="status">
            {passo + 1} de {cartoes.length}
          </p>
        </Sheet>
      )}
    </section>
  );
}
