"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowCounterClockwise,
  CaretDown,
  Check,
  Drop,
  Flag,
  Info,
  Leaf,
  Lightbulb,
  Minus,
  Pause,
  Plus,
  Sparkle,
  Star,
  Trash,
} from "./icons";
import { setWater, toggleHabit } from "@/lib/actions";
import { suggestHabitIcon } from "@/lib/habit-icon";

export { suggestHabitIcon };
import { lastNDays, todayStr, weekStart, weekday } from "@/lib/dates";
import {
  habitDaysClean,
  habitDoneToday,
  habitDueToday,
  habitLoggedOn,
  habitRelapsedToday,
  habitSatisfiedToday,
  habitStreakDays,
  habitWeekProgress,
  isAvoidHabit,
  isWaterCounterName,
  isWaterEnabled,
  visibleHabits as visibleHabitsOf,
  waterProgress,
} from "@/lib/habits-v20";
import { habitBestStreak, habitWeeklyStreak } from "@/lib/stats";
import { allHabitsDoneToday, habitMilestone } from "@/lib/v22";
import { habitStartDate } from "@/lib/v15c";
import { HABIT_SUGGESTIONS, uid, type Habit, type HabitKind } from "@/lib/types";
import {
  applyHabitAdaptation,
  habitAdaptation,
  type HabitAdaptation,
} from "@/lib/v30-plus";
import { useData } from "./DataContext";
import { HABIT_ICONS, HABIT_ICON_KEYS, HabitIcon, PASTEL_COLORS } from "./icons";
import { Empty, Field, MenuContexto, NotebookSelect, NumeroGirando, ProgressBar, VerMais, numericDate } from "./ui";
import { Sheet } from "./Sheet";

const COLOR_NAMES: Record<string, string> = {
  "#dfa0b8": "Rosa", "#b3a6d9": "Lavanda", "#8fc7ae": "Verde", "#e8c97e": "Amarelo",
  "#93bcd6": "Azul", "#e5b08a": "Pêssego", "#df9aa8": "Rosa avermelhado", "#aec98f": "Verde-claro",
  "#f28bb4": "Rosa", "#a78bfa": "Violeta", "#5ec8a5": "Verde", "#f6c453": "Amarelo",
  "#6cb8e8": "Azul", "#f5a26b": "Laranja", "#f27d93": "Vermelho rosado", "#9fd08a": "Verde-claro",
  "#e56b9c": "Rosa", "#8b7cf0": "Violeta", "#3aa37e": "Verde", "#e0a83e": "Amarelo",
  "#4a9fd8": "Azul", "#ef8f5a": "Laranja", "#e5637c": "Vermelho rosado", "#7cb85c": "Verde-claro",
};
const colorName = (c: string) => COLOR_NAMES[c] ?? "Cor personalizada";

const WEEKDAY_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const WATER_ROW_ID = "agua";

/* com contador ativo, hábito antigo de água some mas fica guardado */
const isLegacyWaterHabit = (h: Habit) =>
  !isAvoidHabit(h) && isWaterCounterName(h.name);
const ADAPT_DISMISS_KEY = "polenca-habito-adaptacao-dispensada";
const adaptDismissId = (a: HabitAdaptation, week: string) =>
  `${a.habitId}:${a.suggestedTargetPerWeek}:${week}`;

const ICON_GROUPS: { label: string; keys: string[] }[] = [
  { label: "Corpo e movimento", keys: ["gota", "caminhada", "passos", "corrida", "haltere", "exercicio", "bicicleta", "natacao", "piscina", "corda", "boxe", "skate", "bola", "meditacao", "yoga"] },
  { label: "Rotina e cuidado", keys: ["dormir", "cama", "lua", "sol", "comida", "fruta", "cafe", "dentes", "maos", "limpeza", "coracao"] },
  { label: "Mente e estudo", keys: ["livro", "estudo", "formatura", "ideia", "codigo", "lapis", "foco", "check"] },
  { label: "Natureza e bichos", keys: ["flor", "tulipa", "folha", "planta", "borboleta", "gato", "cachorro", "patinha", "coelho", "passaro", "peixe", "girassol", "cerejeira", "nuvem", "neve", "guarda_chuva"] },
  { label: "Coisas fofas", keys: ["estrela", "estrela_cadente", "baloes", "carta", "musica", "arte", "foto", "jogo", "trofeu", "chama", "cofrinho"] },
];

function IconColorPicker({
  icon,
  color,
  onIcon,
  onColor,
}: {
  icon: string;
  color: string;
  onIcon: (k: string) => void;
  onColor: (c: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const iconRefs = useRef(new Map<string, HTMLButtonElement>());
  const colorRefs = useRef(new Map<string, HTMLButtonElement>());
  const iconKeys = ICON_GROUPS.flatMap((group) =>
    group.keys.filter((k) => HABIT_ICON_KEYS.includes(k)),
  );
  const tabbableIcon = iconKeys.includes(icon) ? icon : iconKeys[0];
  const tabbableColor = PASTEL_COLORS.includes(color) ? color : PASTEL_COLORS[0];

  function move<T extends string>(
    values: T[],
    current: T,
    key: string,
    pick: (value: T) => void,
    refs: Map<string, HTMLButtonElement>,
  ) {
    const from = Math.max(0, values.indexOf(current));
    const next = key === "Home" ? 0
      : key === "End" ? values.length - 1
      : key === "ArrowRight" || key === "ArrowDown" ? (from + 1) % values.length
      : key === "ArrowLeft" || key === "ArrowUp" ? (from - 1 + values.length) % values.length
      : null;
    if (next == null) return;
    pick(values[next]);
    requestAnimationFrame(() => refs.get(values[next])?.focus());
  }
  const moveKeys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];

  return (
    <div>
      <button
        type="button"
        className="btn-ghost min-h-11 text-sm"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <HabitIcon icon={icon} color={color} size={18} />
        Ícone e cor (opcional)
        <CaretDown size={14} aria-hidden className={open ? "rotate-180" : undefined} />
      </button>
      {open && (
        <div className="animate-rise mt-3 space-y-3">
          <div role="radiogroup" aria-label="Ícone do hábito" className="space-y-3">
            {ICON_GROUPS.map((group) => (
              <div key={group.label}>
                <p className="field-label !mb-1.5">{group.label}</p>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                  {group.keys.filter((k) => HABIT_ICON_KEYS.includes(k)).map((k) => (
                    <button
                      key={k}
                      ref={(el) => {
                        if (el) iconRefs.current.set(k, el);
                        else iconRefs.current.delete(k);
                      }}
                      type="button"
                      role="radio"
                      aria-checked={icon === k}
                      aria-label={`Ícone ${HABIT_ICONS[k].label}`}
                      tabIndex={k === tabbableIcon ? 0 : -1}
                      onClick={() => onIcon(k)}
                      onKeyDown={(e) => {
                        if (!moveKeys.includes(e.key)) return;
                        e.preventDefault();
                        move(iconKeys, k, e.key, onIcon, iconRefs.current);
                      }}
                      className={`item pressable flex min-h-11 flex-col items-center justify-center gap-0.5 px-1 py-1.5 ${
                        icon === k ? "!bg-[var(--marker)] text-[var(--marker-ink)] shadow-[var(--shadow)]" : "item-soft"
                      }`}
                    >
                      <span aria-hidden className="inline-flex">
                        <HabitIcon icon={k} color={color} size={23} />
                      </span>
                      <span className="text-[13px] font-bold leading-tight">{HABIT_ICONS[k].label}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="field-label !mb-0">Cor</p>
          <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Cor do hábito">
            {PASTEL_COLORS.map((c) => (
              <button
                key={c}
                ref={(el) => {
                  if (el) colorRefs.current.set(c, el);
                  else colorRefs.current.delete(c);
                }}
                type="button"
                role="radio"
                aria-checked={color === c}
                aria-label={`Cor ${colorName(c)}`}
                title={colorName(c)}
                tabIndex={c === tabbableColor ? 0 : -1}
                onClick={() => onColor(c)}
                onKeyDown={(e) => {
                  if (!moveKeys.includes(e.key)) return;
                  e.preventDefault();
                  move(PASTEL_COLORS, c, e.key, onColor, colorRefs.current);
                }}
                className={`pressable flex h-11 w-11 items-center justify-center rounded-full ${
                  color === c ? "ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--card)]" : ""
                }`}
                style={{ background: c, color: "var(--dark)" }}
              >
                {color === c && <Check size={19} aria-hidden />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function WeekStrip({ habit, today }: { habit: Habit; today: string }) {
  const { data } = useData();
  const negative = isAvoidHabit(habit);
  const days = lastNDays(today, 7);
  const start = habitStartDate(habit, data.habitLogs, today);
  const beforeStart = (day: string) => (start ? day < start : day < today);
  const describe = (day: string) => {
    const when = day === today ? "hoje" : WEEKDAY_SHORT[weekday(day)];
    if (beforeStart(day)) return `${when}: antes de começar`;
    const hit = habitLoggedOn(data, habit.id, day);
    return `${when}: ${negative ? (hit ? "recaída" : "limpo") : hit ? "feito" : "faltou"}`;
  };
  return (
    <div
      role="img"
      aria-label={`Últimos 7 dias de ${habit.name}: ${days.map(describe).join(", ")}`}
    >
      <div className="flex" aria-hidden>
        {days.map((day) => {
          const before = beforeStart(day);
          const hit = !before && habitLoggedOn(data, habit.id, day);
          const isToday = day === today;
          return (
            <span key={day} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <span
                className="h-3.5 w-3.5 rounded-full"
                style={{
                  background: before
                    ? "transparent"
                    : hit
                      ? negative
                        ? "var(--viz-7)"
                        : habit.color
                      : negative
                        ? "var(--mint-soft)"
                        : `${habit.color}26`,
                  border: before ? "1.5px dashed var(--line)" : undefined,
                  outline: isToday ? "2px solid var(--pink)" : undefined,
                  outlineOffset: isToday ? "2px" : undefined,
                }}
              />
              <span
                className={`text-[13px] leading-none ${
                  isToday ? "font-bold text-[var(--ink)]" : "font-semibold text-[var(--muted)]"
                }`}
              >
                {isToday ? "hoje" : WEEKDAY_SHORT[weekday(day)]}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

function Heatmap({ habit, today }: { habit: Habit; today: string }) {
  const { data } = useData();
  const negative = isAvoidHabit(habit);
  const days = lastNDays(today, 35);
  const start = habitStartDate(habit, data.habitLogs, today);
  const states = days.map((day) => {
    const before = start ? day < start : day < today;
    const hit = !before && habitLoggedOn(data, habit.id, day);
    return { day, before, hit };
  });
  const activeDays = states.filter((s) => !s.before);
  const hits = activeDays.filter((s) => s.hit).length;
  const todayState = states[states.length - 1];
  const summary = negative
    ? `${hits} recaída${hits === 1 ? "" : "s"} em ${activeDays.length} dias; hoje ${todayState?.hit ? "teve recaída" : "está limpo"}`
    : `${hits} de ${activeDays.length} dias feitos; hoje ${todayState?.hit ? "feito" : "ainda não feito"}`;
  return (
    <>
      <div
        className="mt-2 grid max-w-md grid-cols-7 gap-1"
        role="img"
        aria-label={`Histórico de ${habit.name}, últimos 35 dias: ${summary}`}
      >
        {days.map((day) => {
          const before = start ? day < start : day < today;
          const hit = !before && habitLoggedOn(data, habit.id, day);
          const br = numericDate(day);
          const desc = `${br}${day === today ? " (hoje)" : ""}: ${
            before ? "antes de começar" : negative ? (hit ? "recaída" : "limpo") : hit ? "feito" : "faltou"
          }`;
          return (
            <span
              key={day}
              title={desc}
              aria-hidden
              className="flex min-h-11 items-center justify-center [border-radius:14px_17px_13px_18px]"
            >
              <span
                aria-hidden
                className="h-5 w-5 [border-radius:6px_8px_5px_9px]"
                style={{
                  background: before
                    ? "transparent"
                    : hit
                      ? negative
                        ? "var(--viz-7)"
                        : habit.color
                      : negative
                        ? "var(--mint-soft)"
                        : `${habit.color}26`,
                  border: before ? "1.5px dashed var(--line)" : undefined,
                  opacity: hit && day !== today ? 0.72 : 1,
                  outline: day === today ? "2px solid var(--pink)" : undefined,
                  outlineOffset: day === today ? "2px" : undefined,
                }}
              />
            </span>
          );
        })}
      </div>
      <ul
        className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-[13px] font-semibold text-[var(--muted)]"
        aria-label="Legenda do histórico de 35 dias"
      >
        <li className="flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 [border-radius:4px_6px_4px_7px]" style={{ background: negative ? "var(--mint-soft)" : habit.color }} aria-hidden />
          {negative ? "Limpo" : "Feito"}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 [border-radius:4px_6px_4px_7px]" style={{ background: negative ? "var(--viz-7)" : `${habit.color}26` }} aria-hidden />
          {negative ? "Recaída" : "Faltou"}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 [border-radius:4px_6px_4px_7px]" style={{ border: "1.5px dashed var(--pencil)" }} aria-hidden />
          Antes de começar
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 [border-radius:4px_6px_4px_7px]" style={{ outline: "2px solid var(--pink)", outlineOffset: "1px" }} aria-hidden />
          Hoje (contorno)
        </li>
      </ul>
    </>
  );
}

function RowShell({
  rowId,
  highlighted,
  children,
  prompt,
  justDone = false,
}: {
  rowId: string;
  highlighted: boolean;
  children: ReactNode;
  prompt?: ReactNode;
  justDone?: boolean;
}) {
  return (
    <li
      id={`habito-linha-${rowId}`}
      className={`relative scroll-mt-24 px-2 py-1.5 ${
        highlighted ? "rounded-[14px_17px_13px_18px] bg-[var(--mint-soft)] outline outline-2 outline-dashed outline-[var(--mint)]" : ""
      }`}
    >
      <div className="flex items-center gap-2.5">{children}</div>
      {justDone && (
        <span className="habit-stamp" aria-hidden>
          feito!
          <span className="habit-burst">
            <Sparkle size={15} /><Star size={13} /><Sparkle size={12} />
          </span>
        </span>
      )}
      {prompt}
    </li>
  );
}

function NameButton({
  name,
  meta,
  struck,
  isNew,
  onOpen,
}: {
  name: string;
  meta: string;
  struck?: boolean;
  isNew?: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="min-h-11 min-w-0 flex-1 px-1 py-1 text-left"
      aria-haspopup="dialog"
      aria-label={`Detalhes de ${name}`}
      onClick={onOpen}
    >
      <span className="flex items-start gap-1.5">
        <span
          className={`min-w-0 flex-1 break-words text-[15px] font-bold leading-snug ${
            struck ? "text-[var(--muted)]" : ""
          }`}
        >
          <span className="strike-draw" data-done={struck || undefined}>{name}</span>
        </span>
        {isNew && (
          <span className="chip shrink-0 bg-[var(--mint-soft)] text-[var(--mint)]">Novo</span>
        )}
        <CaretDown size={14} className="mt-1 shrink-0 -rotate-90 text-[var(--muted)]" aria-hidden />
      </span>
      <span className="mt-0.5 block text-[13px] font-semibold leading-tight text-[var(--muted)]">
        {meta}
      </span>
          </button>
  );
}

function HabitRow({
  habit,
  today,
  highlighted,
  showPrompt,
  onOpen,
  onDismissPrompt,
  justDone = false,
  onCelebrate,
}: {
  habit: Habit;
  today: string;
  highlighted: boolean;
  showPrompt: boolean;
  onOpen: () => void;
  onDismissPrompt: () => void;
  justDone?: boolean;
  onCelebrate?: (habit: Habit) => void;
}) {
  const { data, update } = useData();
  const negative = isAvoidHabit(habit);
  const done = habitDoneToday(data, habit, today);
  const relapsed = habitRelapsedToday(data, habit, today);
  const week = habitWeekProgress(data, habit, today);
  const streak = habitStreakDays(data, habit, today);

  const meta = negative
    ? relapsed
      ? "recaída hoje"
      : `${habitDaysClean(data, habit, today)} dia(s) limpo(s) · evitar todo dia`
    : [
        streak >= 2 ? `sequência de ${streak} dias` : streak === 1 ? "sequência de 1 dia" : "sem sequência ainda",
        week.target >= 7
          ? "meta: todo dia"
          : `${week.count}/${week.target}x na semana${week.met && !done ? " · meta da semana batida" : ""}`,
      ].join(" · ");

  const deleteHabit = () =>
    update((d) => {
      d.habits = d.habits.filter((x) => x.id !== habit.id);
      d.habitLogs = d.habitLogs.filter((l) => l.habitId !== habit.id);
    }, `Hábito excluído: ${habit.name}`);

  return (
    <RowShell
      rowId={habit.id}
      highlighted={highlighted}
      justDone={justDone}
      prompt={
        showPrompt && !negative && !done ? (
          <div className="animate-rise mb-1.5 ml-[54px] flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold">Já fez hoje?</span>
            <button
              type="button"
              className="btn min-h-11 px-4 text-sm"
              aria-label={`Marcar ${habit.name} como feito hoje`}
              onClick={() => {
                update((d) => toggleHabit(d, habit.id, today));
                onCelebrate?.(habit);
                onDismissPrompt();
              }}
            >
              Marcar
            </button>
            <button type="button" className="btn-ghost min-h-11 px-3 text-sm" onClick={onDismissPrompt}>
              Agora não
            </button>
          </div>
        ) : undefined
      }
    >
      {negative ? (
        <span
          aria-hidden
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 ${
            relapsed ? "border-[var(--rose)] bg-[var(--rose-soft)]" : "border-[var(--mint)] bg-[var(--mint-soft)]"
          }`}
        >
          <Leaf size={20} className="text-[var(--ink)] opacity-75" />
        </span>
      ) : (
        <button
          type="button"
          onClick={() => {
            const marking = !done;
            update((d) => toggleHabit(d, habit.id, today));
            if (marking) onCelebrate?.(habit);
          }}
          aria-pressed={done}
          aria-label={
            done
              ? `${habit.name}: feito hoje. Toque para desmarcar`
              : `${habit.name}: não feito hoje. Toque para marcar como feito`
          }
          className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2"
          style={{
            borderColor: habit.color,
            background: done ? "var(--mint-soft)" : "var(--card)",
          }}
        >
          {done ? (
            <Check size={20} className="animate-pop text-[var(--mint)]" aria-hidden />
          ) : (
            <span aria-hidden className="inline-flex">
              <HabitIcon icon={habit.icon} color={habit.color} size={20} />
            </span>
          )}
        </button>
      )}
      <NameButton
        name={negative ? `Evitar ${habit.name}` : habit.name}
        meta={meta}
        struck={done}
        isNew={highlighted}
        onOpen={onOpen}
      />
      <MenuContexto
        label={`Mais ações de ${habit.name}`}
        titulo={habit.name}
        items={[
          { label: "Detalhes", icon: Info, onClick: onOpen },
          ...(negative
            ? [
                {
                  label: relapsed ? "Desfazer recaída" : "Registrar recaída",
                  icon: relapsed ? ArrowCounterClockwise : Flag,
                  ariaLabel: relapsed ? "Desfazer recaída de hoje" : "Registrar recaída de hoje",
                  onClick: () => update((d) => toggleHabit(d, habit.id, today)),
                },
              ]
            : []),
          {
            label: "Excluir hábito",
            icon: Trash,
            ariaLabel: `Excluir hábito ${habit.name}`,
            danger: true,
            onClick: deleteHabit,
          },
        ]}
      />
    </RowShell>
  );
}

function WaterRow({
  today,
  highlighted,
  onOpen,
  justDone = false,
  onCelebrate,
}: {
  today: string;
  highlighted: boolean;
  onOpen: () => void;
  justDone?: boolean;
  onCelebrate?: () => void;
}) {
  const { data, update } = useData();
  const water = waterProgress(data, today);
  const deactivate = () =>
    update((d) => {
      d.settings.waterEnabled = false;
    }, "Contador de água desativado. Os copos ficam guardados.");
  return (
    <RowShell
      rowId={WATER_ROW_ID}
      highlighted={highlighted}
      justDone={justDone}
      prompt={
        <div className="mb-1.5 ml-[54px] flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2 pr-1">
          <span className="flex shrink-0 items-center gap-1" role="group" aria-label="Copos de água de hoje">
            <button
              type="button"
              className="btn-ghost pressable flex min-h-11 min-w-11 items-center justify-center px-1"
              aria-label={`Tirar um copo de água (volta para ${Math.max(0, water.cups - 1)} de ${water.goal})`}
              disabled={water.cups === 0}
              onClick={() => update((d) => setWater(d, today, water.cups - 1))}
            >
              <Minus size={16} aria-hidden />
            </button>
            <span
              className="font-hand min-w-12 text-center text-lg leading-none num tabular-nums"
              role="status"
              aria-label={`${water.cups} de ${water.goal} copos${water.done ? ", meta batida" : `, faltam ${water.remaining}`}`}
            >
              <NumeroGirando valor={water.cups} /> de {water.goal}
            </span>
            <button
              type="button"
              className="btn pressable flex min-h-11 min-w-11 items-center justify-center px-1"
              aria-label={`Beber um copo de água (vai para ${water.cups + 1} de ${water.goal})`}
              disabled={water.cups >= 30}
              onClick={() => {
                update((d) => setWater(d, today, water.cups + 1));
                if (water.cups + 1 >= water.goal && !water.done) onCelebrate?.();
              }}
            >
              <Plus size={17} aria-hidden />
            </button>
          </span>
          <span className="order-3 min-w-0 basis-full" aria-hidden>
            <ProgressBar label="Progresso da água de hoje" ratio={water.ratio} color="var(--sky)" />
          </span>
          <span className="shrink-0 font-hand text-base text-[var(--muted)]" aria-hidden>
            {water.done ? "meta batida" : `faltam ${water.remaining} ${water.remaining === 1 ? "copo" : "copos"}`}
          </span>
        </div>
      }
    >
      <span
        aria-hidden
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 ${
          water.done
            ? "border-[var(--mint)] bg-[var(--mint-soft)]"
            : "border-[var(--sky)] bg-[var(--sky-soft)]"
        }`}
      >
        {water.done ? (
          <Check size={20} className="animate-pop text-[var(--mint)]" />
        ) : (
          <Drop size={20} className="text-[var(--sky)]" />
        )}
      </span>
      <NameButton
        name="Beber água"
        meta={water.done ? "feito hoje" : `meta de ${water.goal} copos hoje`}
        struck={water.done}
        isNew={highlighted}
        onOpen={onOpen}
      />
      <MenuContexto
        label="Mais ações do contador de água"
        titulo="Água"
        items={[
          { label: "Detalhes e meta", icon: Info, ariaLabel: "Detalhes e meta do dia", onClick: onOpen },
          { label: "Desativar contador", icon: Pause, onClick: deactivate },
        ]}
      />
    </RowShell>
  );
}

function HabitDetail({
  habit,
  today,
  onClose,
}: {
  habit: Habit;
  today: string;
  onClose: () => void;
}) {
  const { data, update } = useData();
  const [editName, setEditName] = useState<string | null>(null);
  const [nameHint, setNameHint] = useState<string | null>(null);
  const negative = isAvoidHabit(habit);
  const done = habitDoneToday(data, habit, today);
  const relapsed = habitRelapsedToday(data, habit, today);
  const week = habitWeekProgress(data, habit, today);
  const streak = habitStreakDays(data, habit, today);
  const best = habitBestStreak(data, habit.id);

  const patch = (fn: (h: Habit) => void, toast?: string) =>
    update((d) => {
      const h = d.habits.find((x) => x.id === habit.id);
      if (h) fn(h);
    }, toast);

  return (
    <Sheet
      title={negative ? `Evitar: ${habit.name}` : habit.name}
      subtitle="Detalhes do hábito"
      onClose={onClose}
    >
      <div className="flex flex-wrap items-center gap-3">
        <HabitIcon icon={habit.icon} color={habit.color} size={28} />
        <div className="min-w-40 flex-1">
          <p className="text-sm font-semibold text-[var(--muted)]">
            {negative
              ? relapsed
                ? "Recaída registrada hoje"
                : `${habitDaysClean(data, habit, today)} dia(s) limpo(s)`
              : week.target < 7
                ? `${week.count}/${week.target}x esta semana · ${habitWeeklyStreak(data, habit, today)} semana(s) batendo a meta`
                : streak > 0
                  ? `Sequência de ${streak} dia${streak > 1 ? "s" : ""}`
                  : "Sem sequência ativa"}
            {!negative && best >= 3 ? ` · recorde: ${best} dias` : ""}
          </p>
          {!negative && (
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] font-bold text-[var(--muted)]">
              Meta semanal
              <NotebookSelect
                className="min-w-44 flex-1 sm:max-w-52"
                value={String(week.target)}
                label={`Meta semanal de ${habit.name}`}
                onChange={(v) => patch((h) => { h.targetPerWeek = Number(v); })}
                options={[1, 2, 3, 4, 5, 6, 7].map((n) => ({
                  value: String(n),
                  label: n === 7 ? "Todo dia" : `${n}x por semana`,
                }))}
              />
            </div>
          )}
        </div>
        <MenuContexto
          label={`Mais ações de ${habit.name}`}
          titulo={habit.name}
          items={[
            {
              label: "Excluir hábito",
              icon: Trash,
              ariaLabel: `Excluir hábito ${habit.name}`,
              danger: true,
              onClick: () => {
                onClose();
                update((d) => {
                  d.habits = d.habits.filter((x) => x.id !== habit.id);
                  d.habitLogs = d.habitLogs.filter((l) => l.habitId !== habit.id);
                }, `Hábito excluído: ${habit.name}`);
              },
            },
          ]}
        />
      </div>

      <div className="mt-3">
        {negative ? (
          <button
            type="button"
            className="btn-ghost min-h-11 px-4 text-sm"
            aria-pressed={relapsed}
            onClick={() => update((d) => toggleHabit(d, habit.id, today))}
          >
            {relapsed ? "Desfazer recaída de hoje" : "Registrar recaída de hoje"}
          </button>
        ) : (
          <button
            type="button"
            className={done ? "btn-ghost min-h-11 px-4 text-sm" : "btn min-h-11 px-4 text-sm"}
            aria-pressed={done}
            onClick={() => update((d) => toggleHabit(d, habit.id, today))}
          >
            {done ? "Desmarcar hoje" : "Marcar como feito hoje"}
          </button>
        )}
      </div>

      <p className="section-hand mt-5">
        <span className="marker">Últimos <span className="num">7</span> dias</span>
      </p>
      <div className="mt-2 max-w-md">
        <WeekStrip habit={habit} today={today} />
      </div>

      <div className="mt-5 border-t border-dashed border-[var(--pencil)] pt-3">
        <VerMais ariaLabel="histórico e edição do hábito">
      <p className="section-hand">
        <span className="marker">Últimos <span className="num">35</span> dias</span>
      </p>
      <Heatmap habit={habit} today={today} />

      <div className="mt-5 space-y-3">
        <label className="block text-sm font-bold">
          Nome
          <span className="mt-1 flex gap-2">
            <input
              className="input min-w-0 flex-1"
              value={editName ?? habit.name}
              onChange={(e) => setEditName(e.target.value)}
              aria-label="Nome do hábito"
            />
            <button
              type="button"
              className="btn-ghost min-h-11 shrink-0 px-3.5 text-sm"
              onClick={() => {
                const next = (editName ?? "").trim();
                if (editName != null && !next) {
                  setNameHint("O nome não pode ficar vazio.");
                  return;
                }
                if (next && next !== habit.name && isWaterCounterName(next)) {
                  setNameHint("Água conta em copos pelo contador. Ative em Novo hábito → Beber água.");
                  return;
                }
                if (next) {
                  patch((h) => { h.name = next; }, "Hábito salvo");
                }
                setNameHint(null);
                setEditName(null);
              }}
            >
              Salvar nome
            </button>
          </span>
          {nameHint && (
            <span className="mt-1.5 block text-[13px] font-semibold text-[var(--muted)]" role="status">
              {nameHint}
            </span>
          )}
        </label>
        <IconColorPicker
          icon={habit.icon}
          color={habit.color}
          onIcon={(k) => patch((h) => { h.icon = k; })}
          onColor={(c) => patch((h) => { h.color = c; })}
        />
      </div>
        </VerMais>
      </div>
      <button type="button" className="btn mt-4 min-h-11 w-full justify-center" onClick={onClose}>
        Fechar
      </button>
    </Sheet>
  );
}

function WaterDetail({ today, onClose }: { today: string; onClose: () => void }) {
  const { data, update } = useData();
  const water = waterProgress(data, today);
  const days = lastNDays(today, 7);
  const cupsOn = (day: string) => data.water.find((w) => w.date === day)?.cups ?? 0;
  const legacy = data.habits.find(isLegacyWaterHabit);
  return (
    <Sheet title="Água" subtitle="Contador de copos" onClose={onClose}>
      <div className="flex flex-wrap items-center gap-3">
        <Drop size={26} className="shrink-0 text-[var(--ink)] opacity-75" aria-hidden />
        <p className="font-hand min-w-40 flex-1 text-xl leading-snug" role="status">
          {water.cups} de {water.goal} copos hoje
          {water.done ? " · meta batida" : ` · faltam ${water.remaining}`}
        </p>
        <span className="flex items-center gap-1" role="group" aria-label="Copos de água de hoje">
          <button
            type="button"
            className="btn-ghost flex min-h-11 min-w-11 items-center justify-center px-1"
            aria-label="Tirar um copo de água"
            disabled={water.cups === 0}
            onClick={() => update((d) => setWater(d, today, water.cups - 1))}
          >
            <Minus size={16} aria-hidden />
          </button>
          <span className="font-hand min-w-11 text-center text-lg leading-none tabular-nums" aria-hidden>
            {water.cups} de {water.goal}
          </span>
          <button
            type="button"
            className="btn flex min-h-11 min-w-11 items-center justify-center px-2"
            aria-label={`Beber um copo de água (vai para ${water.cups + 1} de ${water.goal})`}
            disabled={water.cups >= 30}
            onClick={() => update((d) => setWater(d, today, water.cups + 1))}
          >
            <Plus size={16} aria-hidden />
          </button>
        </span>
      </div>
      <div className="mt-3">
        <ProgressBar label="Progresso da água de hoje" ratio={water.ratio} color="var(--sky)" />
      </div>
      {legacy && (
        <p className="mt-2.5 text-[13px] font-semibold leading-snug text-[var(--muted)]">
          O hábito antigo "{legacy.name}" virou este contador, para não contar
          duas vezes. O histórico dele continua guardado.
        </p>
      )}

      <p className="section-hand mt-5">
        <span className="marker">Últimos <span className="num">7</span> dias</span>
      </p>
      <div
        className="mt-2 flex max-w-md"
        role="img"
        aria-label={`Copos de água nos últimos 7 dias: ${days
          .map((day) => `${day === today ? "hoje" : WEEKDAY_SHORT[weekday(day)]}: ${cupsOn(day)} de ${water.goal}`)
          .join(", ")}`}
      >
        {days.map((day) => {
          const cups = cupsOn(day);
          const isToday = day === today;
          return (
            <span key={day} className="flex min-w-0 flex-1 flex-col items-center gap-1" aria-hidden>
              <span
                className="flex h-9 w-9 items-center justify-center rounded-full text-[13px] tabular-nums"
                style={{
                  background: cups >= water.goal ? "var(--sky-soft)" : "var(--surface)",
                  border: "1.5px solid var(--pencil)",
                  outline: isToday ? "2px solid var(--pink)" : undefined,
                  outlineOffset: isToday ? "2px" : undefined,
                }}
              >
                {cups}
              </span>
              <span className={`text-[13px] leading-none ${isToday ? "font-bold" : "font-semibold text-[var(--muted)]"}`}>
                {isToday ? "hoje" : WEEKDAY_SHORT[weekday(day)]}
              </span>
            </span>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-dashed border-[var(--pencil)] pt-4">
        <span className="text-sm font-bold">Meta diária</span>
        <span className="flex items-center gap-1" role="group" aria-label="Meta diária de copos">
          <button
            type="button"
            className="btn-ghost flex min-h-11 min-w-11 items-center justify-center px-1"
            aria-label="Diminuir a meta diária de copos"
            disabled={water.goal <= 1}
            onClick={() => update((d) => { d.settings.waterGoal = Math.max(1, water.goal - 1); })}
          >
            <Minus size={16} aria-hidden />
          </button>
          <span className="num min-w-16 text-center text-base" role="status"
            aria-label={`Meta diária: ${water.goal} copos`}>
            {water.goal} copos
          </span>
          <button
            type="button"
            className="btn-ghost flex min-h-11 min-w-11 items-center justify-center px-1"
            aria-label="Aumentar a meta diária de copos"
            disabled={water.goal >= 20}
            onClick={() => update((d) => { d.settings.waterGoal = Math.min(20, water.goal + 1); })}
          >
            <Plus size={16} aria-hidden />
          </button>
        </span>
      </div>

      <div className="mt-4">
        <button
          type="button"
          className="btn-ghost min-h-11 px-4 text-sm"
          onClick={() => {
            onClose();
            update((d) => {
              d.settings.waterEnabled = false;
            }, "Contador de água desativado. Os copos ficam guardados.");
          }}
        >
          Desativar contador
        </button>
        <p className="mt-1.5 text-[13px] font-semibold text-[var(--muted)]">
          Só esconde o contador; o histórico de copos fica guardado.
          {legacy
            ? ` Seu hábito antigo "${legacy.name}" está guardado. Sem o contador, ele volta pra lista.`
            : ""}
        </p>
      </div>
      <button type="button" className="btn mt-4 min-h-11 w-full justify-center" onClick={onClose}>
        Fechar
      </button>
    </Sheet>
  );
}

function CreateHabitSheet({
  onClose,
  onCreated,
  onWaterActivated,
}: {
  onClose: () => void;
  onCreated: (id: string, kind: HabitKind) => void;
  onWaterActivated: () => void;
}) {
  const { data, update } = useData();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("estrela");
  const [iconTouched, setIconTouched] = useState(false);
  const [color, setColor] = useState(PASTEL_COLORS[2]);
  const [kind, setKind] = useState<HabitKind>("positivo");
  const [targetPerWeek, setTargetPerWeek] = useState(7);
  const step2Ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (step === 2) step2Ref.current?.focus();
  }, [step]);

  const waterEnabled = isWaterEnabled(data);
  const legacyWater = data.habits.find(isLegacyWaterHabit);
  const waterName = isWaterCounterName(name);
  const duplicate = data.habits.some(
    (h) => h.name.trim().toLowerCase() === name.trim().toLowerCase() && name.trim() !== "",
  );

  const activateWater = () => {
    update((d) => {
      d.settings.waterEnabled = true;
    }, "Contador de água ativado");
    onWaterActivated();
  };

  const suggestions = HABIT_SUGGESTIONS.filter((sug) =>
    isWaterCounterName(sug.name)
      ? !waterEnabled
      : !data.habits.some((h) => h.name.toLowerCase() === sug.name.toLowerCase()),
  );

  const create = () => {
    const id = uid();
    const habitName = name.trim();
    update((d) => {
      d.habits.push({
        id,
        name: habitName,
        icon,
        color,
        createdAt: new Date().toISOString(),
        kind,
        targetPerWeek: kind === "negativo" ? 7 : targetPerWeek,
      });
    }, `Hábito criado: ${habitName}`);
    onCreated(id, kind);
  };

  return (
    <Sheet
      title="Novo hábito"
      subtitle={step === 1 ? "Passo 1 de 2 · O quê" : "Passo 2 de 2 · Como conta"}
      onClose={onClose}
    >
      {step === 1 ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) setStep(2);
          }}
        >
          <Field
            label="O que você quer acompanhar?"
            hint={duplicate ? "Já existe um hábito com esse nome." : undefined}
          >
            <input
              id="novo-habito-nome"
              className="input"
              placeholder="Ex.: meditar 5 min, ler…"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!iconTouched) {
                  setIcon(suggestHabitIcon(e.target.value) ?? "estrela");
                }
              }}
              required
            />
          </Field>
          {suggestions.length > 0 && (
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-sm font-bold">
                <Lightbulb size={16} className="text-[var(--ink)] opacity-75" aria-hidden />
                Sugestões
              </p>
              <div className="flex flex-wrap gap-2">
                {suggestions.map((sug) => {
                  const isWater = isWaterCounterName(sug.name);
                  return (
                    <button
                      key={sug.name}
                      type="button"
                      className="btn-ghost pressable min-h-11 py-1.5 pl-2 pr-4 text-sm"
                      aria-label={
                        isWater
                          ? "Beber água: ativar o contador de copos (não cria hábito de marcar)"
                          : `Usar a sugestão ${sug.name}`
                      }
                      onClick={() => {
                        if (isWater) {
                          activateWater();
                          return;
                        }
                        setName(sug.name);
                        setIcon(sug.icon);
                        setIconTouched(true);
                        setColor(sug.color);
                        setKind("positivo");
                        setStep(2);
                      }}
                    >
                      <span aria-hidden className="inline-flex">
                        <HabitIcon icon={sug.icon} color={sug.color} size={19} />
                      </span>
                      {isWater ? "Beber água · contador de copos" : sug.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <button type="submit" className="btn min-h-11 w-full justify-center" disabled={!name.trim()}>
            Continuar
          </button>
        </form>
      ) : waterName ? (
        <div className="space-y-4" ref={(el) => { step2Ref.current = el; }} tabIndex={-1}>
          <div className="item item-soft flex items-start gap-3 p-3.5">
            <Drop size={24} className="mt-0.5 shrink-0 text-[var(--ink)] opacity-75" aria-hidden />
            <p className="text-sm font-semibold">
              <strong>Água conta em copos</strong>, não como feito/não feito. Com o
              contador, ela vira uma linha com − e + na lista.
              {legacyWater
                ? ` Seu hábito "${legacyWater.name}" sai da lista e fica no histórico.`
                : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost min-h-11 px-4 text-sm" onClick={() => setStep(1)}>
              Voltar
            </button>
            <button type="button" className="btn min-h-11 flex-1 justify-center px-4 text-sm" onClick={activateWater}>
              Ativar contador de água
            </button>
          </div>
        </div>
      ) : (
        <form
          className="space-y-4"
          ref={(el) => { step2Ref.current = el; }}
          tabIndex={-1}
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <p className="text-sm font-bold">
            Como “{name.trim()}” conta?
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Como o hábito conta">
            {(
              [
                {
                  id: "positivo" as HabitKind,
                  title: "Marcar como feito",
                  desc: "Você toca no círculo quando fizer.",
                },
                {
                  id: "negativo" as HabitKind,
                  title: "Evitar",
                  desc: "Conta os dias limpos; recaída se registra no detalhe.",
                },
              ]
            ).map((option) => {
              const selected = kind === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setKind(option.id)}
                  className={`item pressable min-h-11 p-3.5 text-left ${
                    selected ? "!bg-[var(--pink-soft)] shadow-[var(--shadow)] ring-2 ring-[var(--pink)]" : "item-soft"
                  }`}
                >
                  <span className="flex items-center gap-1.5 font-bold">
                    {selected && <Check size={16} aria-hidden />}
                    {option.title}
                  </span>
                  <span className="mt-0.5 block text-[13px] font-semibold text-[var(--muted)]">
                    {option.desc}
                  </span>
          </button>
              );
            })}
          </div>

          {kind === "positivo" && (
            <Field label="Meta semanal">
              <NotebookSelect
                value={String(targetPerWeek)}
                label="Meta semanal"
                onChange={(v) => setTargetPerWeek(Number(v))}
                options={[1, 2, 3, 4, 5, 6, 7].map((n) => ({
                  value: String(n),
                  label: n === 7 ? "Todo dia" : `${n}x por semana`,
                }))}
              />
            </Field>
          )}

          <p className="text-[13px] font-semibold text-[var(--muted)]">
            Contar quantidade por enquanto só para água, pelo contador de copos da sugestão
            “Beber água”.
          </p>

          <IconColorPicker icon={icon} color={color} onIcon={(k) => { setIcon(k); setIconTouched(true); }} onColor={setColor} />

          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost min-h-11 px-4 text-sm" onClick={() => setStep(1)}>
              Voltar
            </button>
            <button type="submit" className="btn min-h-11 flex-1 justify-center px-4 text-sm">
              Criar hábito
            </button>
          </div>
        </form>
      )}
    </Sheet>
  );
}

export function Habitos({ openItemId = null, onConsumeItem }: {
  openItemId?: string | null;
  onConsumeItem?: (id: string) => void;
} = {}) {
  const { data, update, demo } = useData();
  const today = todayStr();
  const [creating, setCreating] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [waterDetail, setWaterDetail] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [promptId, setPromptId] = useState<string | null>(null);
  const [doneOpen, setDoneOpen] = useState<boolean | null>(null);
  const [celebration, setCelebration] = useState<{ id: string; text: string; big: boolean } | null>(null);
  useEffect(() => {
    if (!celebration) return;
    const t = setTimeout(() => setCelebration(null), celebration.big ? 5200 : 3400);
    return () => clearTimeout(t);
  }, [celebration]);
  const water = waterProgress(data, today);
  const visibleHabits = visibleHabitsOf(data);
  const due = visibleHabits.filter((h) => habitDueToday(data, h, today) || celebration?.id === h.id);
  const done = visibleHabits.filter((h) => !habitDueToday(data, h, today) && celebration?.id !== h.id);
  const waterCelebrating = celebration?.id === WATER_ROW_ID;

  const detail = visibleHabits.find((h) => h.id === detailId) ?? null;
  useEffect(() => {
    const target = data.habits.find((h) => h.id === openItemId);
    if (openItemId && target) {
      if (water.enabled && isLegacyWaterHabit(target)) setWaterDetail(true);
      else setDetailId(openItemId);
      onConsumeItem?.(openItemId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openItemId, data.habits]);

  const [dismissedAdaptations, setDismissedAdaptations] = useState<Set<string>>(() => {
    try {
      const parsed: unknown = demo ? [] : JSON.parse(localStorage.getItem(ADAPT_DISMISS_KEY) ?? "[]");
      return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : []);
    } catch {
      return new Set();
    }
  });
  const adaptationWeek = weekStart(today);
  const adaptation =
    visibleHabits
      .map((h) => habitAdaptation(data, h, today))
      .find(
        (a): a is HabitAdaptation =>
          a != null && !dismissedAdaptations.has(adaptDismissId(a, adaptationWeek)),
      ) ?? null;

  function dismissAdaptation(a: HabitAdaptation) {
    setDismissedAdaptations((prev) => {
      const next = new Set(
        [...prev].filter((key) => key.endsWith(`:${adaptationWeek}`)),
      );
      next.add(adaptDismissId(a, adaptationWeek));
      try {
        if (!demo) localStorage.setItem(ADAPT_DISMISS_KEY, JSON.stringify([...next]));
      } catch {
      }
      return next;
    });
  }

  function acceptAdaptation(a: HabitAdaptation) {
    update(
      (d) => {
        applyHabitAdaptation(d, a.habitId, a.suggestedTargetPerWeek);
      },
      `Meta de "${a.habitName}" agora é ${a.suggestedTargetPerWeek}x por semana`,
    );
    const probe = structuredClone(data);
    applyHabitAdaptation(probe, a.habitId, a.suggestedTargetPerWeek);
    const habit = probe.habits.find((h) => h.id === a.habitId);
    const followUp = habit ? habitAdaptation(probe, habit, today) : null;
    if (followUp) dismissAdaptation(followUp);
  }
  const isEmpty = visibleHabits.length === 0 && !water.enabled;

  useEffect(() => {
    if (!highlightId || creating) return;
    const t = setTimeout(() => {
      document
        .getElementById(`habito-linha-${highlightId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
    const clear = setTimeout(() => setHighlightId(null), 6000);
    return () => {
      clearTimeout(t);
      clearTimeout(clear);
    };
  }, [highlightId, creating]);

  useEffect(() => {
    if (!celebration) return;
    const valid =
      celebration.id === WATER_ROW_ID
        ? water.done
        : visibleHabits.some((h) => h.id === celebration.id && habitDoneToday(data, h, today));
    if (!valid) setCelebration(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [celebration, data, water.done, today]);

  function celebrateHabit(habit: Habit) {
    const dueHabits = visibleHabits.filter((h) => !isAvoidHabit(h) && habitDueToday(data, h, today));
    const allDone = allHabitsDoneToday({
      dueCount: dueHabits.length,
      doneCount: dueHabits.filter((h) => h.id === habit.id || habitDoneToday(data, h, today)).length,
      waterEnabled: water.enabled,
      waterDone: water.done,
    });
    const milestone = habitMilestone(habitStreakDays(data, habit, today) + 1);
    setCelebration({
      id: habit.id,
      big: allDone,
      text: allDone
        ? "Todos os hábitos de hoje feitos."
        : milestone
          ? `${milestone} dias de sequência em ${habit.name}`
          : `Feito: ${habit.name}`,
    });
  }
  function celebrateWater() {
    const dueHabits = visibleHabits.filter((h) => !isAvoidHabit(h) && habitDueToday(data, h, today));
    const allDone = allHabitsDoneToday({
      dueCount: dueHabits.length,
      doneCount: dueHabits.filter((h) => habitDoneToday(data, h, today)).length,
      waterEnabled: true,
      waterDone: true,
    });
    setCelebration({
      id: WATER_ROW_ID,
      big: allDone,
      text: allDone ? "Água e hábitos de hoje feitos." : "Meta de água batida.",
    });
  }

  const habitRow = (habit: Habit) => (
    <HabitRow
      key={habit.id}
      habit={habit}
      today={today}
      highlighted={highlightId === habit.id}
      justDone={celebration?.id === habit.id}
      onCelebrate={celebrateHabit}
      showPrompt={promptId === habit.id}
      onOpen={() => setDetailId(habit.id)}
      onDismissPrompt={() => setPromptId(null)}
    />
  );

  const totalHoje = visibleHabits.length;
  // evitar limpo conta como ok, senão progresso não fechava.
  const feitosHoje = visibleHabits.filter((h) =>
    habitSatisfiedToday(data, h, today),
  ).length;
  const temParaHoje = due.length > 0 || (water.enabled && (!water.done || waterCelebrating));
  const temFeitos = done.length > 0 || (water.enabled && water.done && !waterCelebrating);
  const feitosAbertos = !temParaHoje || doneOpen === true;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <div className="mb-1 flex items-end justify-between gap-3 px-0.5">
        <div className="min-w-0">
          <h1 className="font-hand text-[1.7rem] leading-tight"><span className="marker">Hábitos</span></h1>
          <p className="mt-1.5 text-sm font-semibold leading-snug text-[var(--muted)]">Um toque marca.</p>
        </div>
        {!isEmpty && (
          <button type="button" className="btn min-h-11 shrink-0 px-4 text-sm" onClick={() => setCreating(true)}>
            <Plus size={16} aria-hidden />
            Novo hábito
          </button>
        )}
      </div>
      <section className="card animate-rise" aria-label="Hábitos de hoje">
        {isEmpty ? (
          <Empty
            icon={Sparkle}
            accent="mint"
            text="Nenhum hábito ainda."
            hint="Comece com um só."
            actionLabel="Criar hábito"
            onAction={() => setCreating(true)}
          />
        ) : (
          <>
            <div className="flex items-center gap-3">
              <h2 className="section-hand min-w-0 flex-1">
                <span className="marker">{temParaHoje ? "Para hoje" : "Tudo feito hoje"}</span>
              </h2>
              {totalHoje > 0 && (
                <p
                  className="shrink-0 border-[1.5px] border-[var(--pencil)] bg-[var(--mint-soft)] px-2.5 py-1 text-[13px] font-bold [border-radius:225px_10px_255px_10px/10px_255px_10px_225px]"
                  role="status"
                  aria-label={`${feitosHoje} de ${totalHoje} hábitos feitos hoje`}
                >
                  <span className="num">{feitosHoje} de {totalHoje}</span>
                </p>
              )}
            </div>
            {totalHoje > 0 && (
              <div className="mt-2.5">
                <ProgressBar
                  label="Hábitos feitos hoje"
                  ratio={feitosHoje / totalHoje}
                  color="var(--viz-3)"
                />
              </div>
            )}
            {adaptation && (
              <div
                role="status"
                className="animate-rise mt-3 border-y border-dashed border-[var(--pencil)] py-3"
              >
                <p className="text-sm font-semibold leading-relaxed">
                  <span className="marker font-bold">ajuste sugerido</span>{" "}
                  {adaptation.message}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    className="btn min-h-11 px-4 text-sm"
                    aria-label={`Aceitar meta de ${adaptation.suggestedTargetPerWeek}x por semana para ${adaptation.habitName}`}
                    onClick={() => acceptAdaptation(adaptation)}
                  >
                    Aceitar {adaptation.suggestedTargetPerWeek}x por semana
                  </button>
                  <button
                    type="button"
                    className="btn-ghost min-h-11 px-4 text-sm"
                    aria-label={`Agora não: manter a meta de ${adaptation.habitName}`}
                    onClick={() => dismissAdaptation(adaptation)}
                  >
                    Agora não
                  </button>
                </div>
              </div>
            )}
            {celebration && (
              <div className="habit-celebration" role="status">
                {celebration.big && (
                  <span className="paper-confetti" aria-hidden>
                    {Array.from({ length: 14 }, (_, i) => <i key={i} />)}
                  </span>
                )}
                <Sparkle size={19} aria-hidden className="shrink-0" />
                <span>{celebration.text}</span>
              </div>
            )}
            {temParaHoje && (
              <ul className="mt-1 divide-y divide-dashed divide-[var(--pencil)]">
                {water.enabled && (!water.done || waterCelebrating) && (
                  <WaterRow
                    today={today}
                    highlighted={highlightId === WATER_ROW_ID}
                    justDone={waterCelebrating}
                    onCelebrate={celebrateWater}
                    onOpen={() => setWaterDetail(true)}
                  />
                )}
                {due.map(habitRow)}
              </ul>
            )}

            {temFeitos && (
              <div className={temParaHoje ? "mt-2 border-t border-dashed border-[var(--pencil)]" : "mt-1"}>
                {temParaHoje ? (
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center gap-2 py-1 text-left"
                    aria-expanded={feitosAbertos}
                    aria-label={`${feitosAbertos ? "Esconder" : "Mostrar"} hábitos feitos hoje`}
                    onClick={() => setDoneOpen(!feitosAbertos)}
                  >
                    <Check size={17} className="shrink-0 text-[var(--mint)]" aria-hidden />
                    <span className="font-hand min-w-0 flex-1 text-lg leading-tight">Feitos hoje</span>
                    <span className="num shrink-0 text-[13px] font-bold text-[var(--muted)]">
                      {done.length + (water.enabled && water.done && !waterCelebrating ? 1 : 0)}
                    </span>
                    <CaretDown
                      size={16}
                      aria-hidden
                      className={`shrink-0 text-[var(--muted)] transition-transform ${feitosAbertos ? "rotate-180" : ""}`}
                    />
                  </button>
                ) : null}
                {feitosAbertos && (
                  <ul className="animate-rise divide-y divide-dashed divide-[var(--pencil)]">
                    {water.enabled && water.done && !waterCelebrating && (
                      <WaterRow
                        today={today}
                        highlighted={highlightId === WATER_ROW_ID}
                        justDone={celebration?.id === WATER_ROW_ID}
                        onCelebrate={celebrateWater}
                        onOpen={() => setWaterDetail(true)}
                      />
                    )}
                    {done.map(habitRow)}
                  </ul>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {creating && (
        <CreateHabitSheet
          onClose={() => setCreating(false)}
          onCreated={(id, kind) => {
            setCreating(false);
            setHighlightId(id);
            setPromptId(kind === "positivo" ? id : null);
          }}
          onWaterActivated={() => {
            setCreating(false);
            setHighlightId(WATER_ROW_ID);
            setPromptId(null);
          }}
        />
      )}
      {detail && (
        <HabitDetail habit={detail} today={today} onClose={() => setDetailId(null)} />
      )}
      {waterDetail && water.enabled && (
        <WaterDetail today={today} onClose={() => setWaterDetail(false)} />
      )}
    </div>
  );
}
