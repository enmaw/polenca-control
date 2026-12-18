"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { brl, parseMoneyToCents, todayStr } from "@/lib/dates";
import { EXPENSE_CATEGORIES } from "@/lib/finance-categories";
import { suggestHabitIcon } from "@/lib/habit-icon";
import { MOOD_BG, MOOD_NAMES } from "@/lib/humor";
import {
  GOAL_SUGGESTIONS, ORGANIZE_AREAS, applyOnboarding, onboardingKnownName, parseGoalTarget,
  onboardingSteps, shouldShowOnboarding, skipOnboarding,
  type OnboardingChoices, type OnboardingStep, type OrganizeArea,
} from "@/lib/onboarding";
import { HABIT_SUGGESTIONS } from "@/lib/types";
import { useData } from "./DataContext";
import { ChoiceChips, Sheet } from "./Sheet";
import {
  Check,
  Flower,
  HabitIcon,
  House,
  Smiley,
  SmileyMeh,
  SmileySad,
  SmileyWink,
  SmileyXEyes,
  Sparkle,
  Sun,
  TAB_META,
  type AppIcon,
} from "./icons";
import { DateField, Field, NotebookSelect, TimeField, ToggleNote } from "./ui";

type Step = OnboardingStep;

const STEP_TITLES: Record<Step, { title: string; subtitle: string }> = {
  "boas-vindas": {
    title: "Boas-vindas ao Polenca",
    subtitle: "Algumas escolhas rápidas pra começar.",
  },
  organizar: {
    title: "O que você quer organizar?",
    subtitle: "Só as escolhidas aparecem no menu e na Hoje. Dá pra mudar depois.",
  },
  hoje: {
    title: "Como você está hoje?",
    subtitle: "Como foi o dia e quanto dormiu.",
  },
  habitos: {
    title: "Hábitos para começar",
    subtitle: "Escolha alguns ou escreva o seu.",
  },
  meta: {
    title: "Uma meta para este mês?",
    subtitle: "Opcional. Uma meta pra este mês.",
  },
  orcamento: {
    title: "Orçamento do mês",
    subtitle: "Opcional. Um limite pro mês ou por categoria.",
  },
  "seu-dia": {
    title: "Seu dia",
    subtitle: "Horários de acordar e dormir, e o lembrete de manhã.",
  },
  primeira: {
    title: "Primeira tarefa ou compromisso",
    subtitle: "Opcional. Deixe uma coisa anotada.",
  },
  pronto: {
    title: "Pronto!",
    subtitle: "Confira o que você escolheu. Dá pra mudar depois.",
  },
};

const AREA_ICONS: Record<OrganizeArea, AppIcon> = {
  tarefas: TAB_META.tarefas.icon,
  habitos: TAB_META.habitos.icon,
  financas: TAB_META.financas.icon,
  calendario: TAB_META.calendario.icon,
  humor: TAB_META.humor.icon,
  projetos: TAB_META.projetos.icon,
  notas: TAB_META.notas.icon,
  estudos: TAB_META.estudos.icon,
  casa: House,
};

const MOOD_FACES = [SmileyXEyes, SmileySad, SmileyMeh, Smiley, SmileyWink];
const SLEEP_OPTIONS = [5, 6, 7, 8, 9];

export function Onboarding() {
  const { data, update, username, initialPullDone } = useData();
  const [step, setStep] = useState(0);
  // nome congelado na abertura: pull no meio não encolhe etapas.
  const [knownName] = useState(() => onboardingKnownName(username, data.settings.name));
  const steps = onboardingSteps(knownName);
  const [name, setName] = useState(knownName ?? "");
  const [areas, setAreas] = useState<OrganizeArea[]>(["tarefas", "habitos"]);
  const [mood, setMood] = useState<number | null>(null);
  const [sleepHours, setSleepHours] = useState<number | null>(null);
  const [habitNames, setHabitNames] = useState<string[]>([]);
  const [customHabit, setCustomHabit] = useState("");
  const [goalTitle, setGoalTitle] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [budget, setBudget] = useState("");
  const [categoryBudgets, setCategoryBudgets] = useState<
    { category: string; limitCents: number }[]
  >([]);
  const [budgetCategory, setBudgetCategory] = useState<string>(EXPENSE_CATEGORIES[1]);
  const [budgetCategoryValue, setBudgetCategoryValue] = useState("");
  const [wakeTime, setWakeTime] = useState("");
  const [sleepTime, setSleepTime] = useState("");
  const [morningReminder, setMorningReminder] = useState(false);
  const [firstKind, setFirstKind] = useState<"tarefa" | "compromisso">("tarefa");
  const [firstTitle, setFirstTitle] = useState("");
  const [firstDate, setFirstDate] = useState(todayStr());
  const [firstTime, setFirstTime] = useState("");
  const corpoRef = useRef<HTMLDivElement>(null);
  const continuarRef = useRef<HTMLButtonElement>(null);

  // só depois do primeiro pull, senão sobrescreve a conta real.
  const show = useMemo(
    () => initialPullDone && shouldShowOnboarding(data),
    [data, initialPullDone],
  );
  useEffect(() => {
    corpoRef.current?.closest(".sheet-body")?.scrollTo({ top: 0 });
    if (document.activeElement === document.body) {
      continuarRef.current?.focus({ preventScroll: true });
    }
  }, [step]);

  if (!show) return null;

  const current = steps[step];
  const last = step === steps.length - 1;
  const today = todayStr();

  function toggleArea(area: OrganizeArea) {
    setAreas((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area]);
  }
  function toggleHabit(habit: string) {
    setHabitNames((prev) =>
      prev.includes(habit) ? prev.filter((h) => h !== habit) : [...prev, habit]);
  }

  function skipStep() {
    switch (current) {
      case "boas-vindas": setName(""); break;
      case "organizar": setAreas(["tarefas", "habitos"]); break;
      case "hoje": setMood(null); setSleepHours(null); break;
      case "habitos": setHabitNames([]); setCustomHabit(""); break;
      case "meta": setGoalTitle(""); setGoalTarget(""); break;
      case "orcamento": setBudget(""); setCategoryBudgets([]); break;
      case "seu-dia":
        setWakeTime(""); setSleepTime(""); setMorningReminder(false); break;
      case "primeira": setFirstTitle(""); setFirstTime(""); break;
      default: break;
    }
    setStep((s) => Math.min(s + 1, steps.length - 1));
  }

  function choices(): OnboardingChoices {
    const habits = [...habitNames];
    const custom = customHabit.trim();
    if (custom && !habits.some((h) => h.toLowerCase() === custom.toLowerCase())) {
      habits.push(custom);
    }
    const target = parseGoalTarget(goalTarget);
    const budgetCents = parseMoneyToCents(budget) ?? 0;
    const title = firstTitle.trim();
    return {
      name: knownName ?? (name.trim() || undefined),
      areas,
      mood,
      sleepHours,
      habitNames: habits,
      goal: goalTitle.trim() && Number.isFinite(target) && target > 0
        ? { title: goalTitle.trim(), target }
        : null,
      finance: {
        control: budgetCents > 0 || categoryBudgets.length > 0,
        budgetCents,
        categoryBudgets,
      },
      checkin: mood !== null || sleepHours !== null,
      dayRoutine: wakeTime || sleepTime || morningReminder
        ? {
            wakeTime: wakeTime || undefined,
            sleepTime: sleepTime || undefined,
            morningReminder,
          }
        : null,
      firstTask: title && firstKind === "tarefa"
        ? { title, dueDate: firstDate }
        : null,
      firstEvent: title && firstKind === "compromisso"
        ? { title, date: firstDate, time: firstTime || null }
        : null,
    };
  }

  function finish() {
    update(
      (d) => applyOnboarding(d, choices(), today),
      "Tudo pronto.",
    );
  }

  function skipAll() {
    update((d) => skipOnboarding(d));
  }

  function addCategoryBudget() {
    const cents = parseMoneyToCents(budgetCategoryValue);
    if (!cents || cents <= 0) return;
    setCategoryBudgets((prev) => [
      ...prev.filter((b) => b.category !== budgetCategory),
      { category: budgetCategory, limitCents: cents },
    ]);
    setBudgetCategoryValue("");
  }

  function enterAvanca(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (last) finish();
    else setStep((s) => s + 1);
  }

  const picked = choices();
  const summary: string[] = [
    `Áreas: ${ORGANIZE_AREAS.filter((a) => areas.includes(a.id))
      .map((a) => a.label.toLowerCase()).join(", ") || "só a base"}`,
    ...(mood !== null ? [`Hoje: ${MOOD_NAMES[mood - 1]}`] : []),
    ...(picked.habitNames.length
      ? [`Hábitos: ${picked.habitNames.join(", ")}`]
      : []),
    ...(picked.goal ? [`Meta do mês: ${picked.goal.title}`] : []),
    ...(picked.finance.budgetCents > 0
      ? [`Orçamento do mês: ${brl(picked.finance.budgetCents)}`]
      : []),
    ...categoryBudgets.map(
      (b) => `Limite de ${b.category}: ${brl(b.limitCents)}`,
    ),
    ...(wakeTime || sleepTime
      ? [`Seu dia: acorda ${wakeTime || "—"}, dorme ${sleepTime || "—"}`]
      : []),
    ...(morningReminder ? ["Lembrete de manhã ligado"] : []),
    ...(picked.firstTask ? [`Primeira tarefa: ${picked.firstTask.title}`] : []),
    ...(picked.firstEvent
      ? [`Primeiro compromisso: ${picked.firstEvent.title}`]
      : []),
  ];

  const dots = (
    <span className="flex items-center gap-1.5" role="img"
      aria-label={`Etapa ${step + 1} de ${steps.length}`}>
      {steps.map((s, i) => (
        <span key={s} aria-hidden
          className={`h-2.5 w-2.5 rounded-full border-[1.5px] ${
            i <= step
              ? "border-[var(--pencil)] bg-[var(--marker)] text-[var(--marker-ink)]"
              : "border-dashed border-[var(--pencil)] bg-[var(--surface)]"
          }`} />
      ))}
    </span>
  );

  const heading = knownName && step === 0
    ? {
        title: `Boas-vindas, ${knownName}`,
        subtitle: `${STEP_TITLES[current].title} ${STEP_TITLES[current].subtitle}`,
      }
    : STEP_TITLES[current];

  return (
    <Sheet
      title={heading.title}
      subtitle={heading.subtitle}
      onClose={skipAll}
      fullScreen
    >
      <div ref={corpoRef} className="flex min-h-full flex-col gap-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--muted)]">
              <Flower size={15} aria-hidden boil className="text-[var(--ink)] opacity-75" />
              Etapa {step + 1} de {steps.length}
            </span>
            {dots}
          </div>
          <div className="mt-2 h-2.5 overflow-hidden border-[1.5px] border-[var(--pencil)] bg-[var(--surface)] [border-radius:225px_8px_255px_8px/8px_255px_8px_225px]" aria-hidden>
            <div className="h-full bg-[var(--marker)] transition-[width] duration-300"
              style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
          </div>
        </div>

        {current === "boas-vindas" && (
          <div className="space-y-3">
            <p className="text-sm font-semibold leading-relaxed text-[var(--muted)]">
              São {steps.length} etapas curtas. Pode pular qualquer uma.
            </p>
            <Field label="Como você se chama?">
              <input className="input" value={name} maxLength={40}
                placeholder="Seu nome" autoComplete="name" autoCapitalize="words"
                enterKeyHint="next" onKeyDown={enterAvanca}
                onChange={(e) => setName(e.target.value)} />
            </Field>
          </div>
        )}

        {current === "organizar" && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Áreas para organizar">
            {ORGANIZE_AREAS.map((area) => {
              const active = areas.includes(area.id);
              const AreaIcon = AREA_ICONS[area.id];
              return (
                <button key={area.id} type="button" aria-pressed={active}
                  onClick={() => toggleArea(area.id)}
                  className={`item pressable min-h-11 px-3 py-3 text-left sm:px-3.5 ${active ? "" : "item-dashed opacity-80"}`}
                  style={active ? { background: "var(--marker)", color: "var(--marker-ink)" } : undefined}>
                  <span className="font-hand flex items-center gap-1.5 break-words text-xl leading-tight">
                    <AreaIcon size={19} aria-hidden className="shrink-0 text-[var(--ink)] opacity-75" />
                    {area.label}
                    {active && <Check size={16} aria-hidden className="shrink-0" />}
                  </span>
                  <span className="mt-1 block break-words text-[13px] font-semibold leading-snug text-[var(--muted)]">
                    {area.hint}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {current === "hoje" && (
          <div className="space-y-4">
            <div>
              <span className="field-label">Como você está hoje?</span>
              <span className="grid grid-cols-5 gap-1" role="radiogroup"
                aria-label="Como você está hoje (escala de 1, péssimo, a 5, ótimo)"
                onKeyDown={(e) => {
                  const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1
                    : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
                  if (!delta) return;
                  e.preventDefault();
                  const atual = mood ?? (delta > 0 ? 0 : 6);
                  const proximo = ((atual - 1 + delta + 5) % 5) + 1;
                  setMood(proximo);
                  e.currentTarget.querySelector<HTMLElement>(`[data-humor="${proximo}"]`)?.focus();
                }}>
                {MOOD_FACES.map((Face, i) => {
                  const m = i + 1;
                  const selected = mood === m;
                  return (
                    <button key={m} type="button" role="radio" aria-checked={selected} data-humor={m}
                      aria-label={`Humor ${m} de 5, ${MOOD_NAMES[i]}`}
                      className="face-note w-full flex-col gap-0.5 !min-h-14 !min-w-0 !px-0.5 !py-1.5"
                      style={selected ? { background: MOOD_BG[i] } : undefined}
                      onClick={() => setMood(selected ? null : m)}>
                      <Face size={34} aria-hidden boil={selected}
                        className={i % 2 ? "rotate-[3deg]" : "-rotate-[3deg]"} />
                      <span className="break-words text-center text-[13px] font-bold leading-tight" aria-hidden>
                        {MOOD_NAMES[i]}
                      </span>
                    </button>
                  );
                })}
              </span>
            </div>
            <div>
              <span className="field-label">Quanto dormiu? (opcional)</span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Horas de sono">
                {SLEEP_OPTIONS.map((hours) => (
                  <button key={hours} type="button"
                    aria-pressed={sleepHours === hours}
                    onClick={() => setSleepHours(sleepHours === hours ? null : hours)}
                    className="choice-chip flex min-h-11 items-center gap-1.5 text-sm">
                    {sleepHours === hours && <Check size={15} aria-hidden className="shrink-0" />}
                    {hours === 9 ? "9h ou mais" : `${hours}h`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {current === "habitos" && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Hábitos sugeridos">
              {HABIT_SUGGESTIONS.map((h) => {
                const active = habitNames.includes(h.name);
                const isWater = h.name === "Beber água";
                return (
                  <button key={h.name} type="button" aria-pressed={active}
                    onClick={() => toggleHabit(h.name)}
                    className="choice-chip flex min-h-11 items-center gap-1.5 text-sm">
                    <HabitIcon icon={h.icon} color={h.color} size={16} />
                    {active && <Check size={15} aria-hidden className="shrink-0" />}
                    {isWater ? "Beber água · contador de copos" : h.name}
                  </button>
                );
              })}
            </div>
            <Field label="Ou escreva o seu hábito" hint="Ex.: Meditar 5 minutos">
              <span className="flex items-center gap-2">
                <span aria-hidden className="inline-flex shrink-0">
                  <HabitIcon
                    icon={suggestHabitIcon(customHabit) ?? "estrela"}
                    color="#f5a26b" size={22} />
                </span>
                <input className="input min-w-0 flex-1" value={customHabit} maxLength={40}
                  placeholder="Meu hábito" autoComplete="off"
                  enterKeyHint="next" onKeyDown={enterAvanca}
                  onChange={(e) => setCustomHabit(e.target.value)} />
              </span>
            </Field>
          </div>
        )}

        {current === "meta" && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Metas sugeridas">
              {GOAL_SUGGESTIONS.map((g) => (
                <button key={g.title} type="button"
                  aria-pressed={goalTitle === g.title}
                  onClick={() => {
                    if (goalTitle === g.title) { setGoalTitle(""); setGoalTarget(""); }
                    else { setGoalTitle(g.title); setGoalTarget(String(g.target)); }
                  }}
                  className="choice-chip flex min-h-11 items-center gap-1.5 text-sm">
                  {goalTitle === g.title && <Check size={15} aria-hidden className="shrink-0" />}{g.title}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2 sm:grid-cols-[minmax(0,1fr)_8rem]">
              <Field label="Meta do mês (opcional)">
                <input className="input" value={goalTitle} maxLength={60}
                  placeholder="Ex.: Ler 100 páginas" autoComplete="off"
                  enterKeyHint="next" onKeyDown={enterAvanca}
                  onChange={(e) => setGoalTitle(e.target.value)} />
              </Field>
              <Field label="Quantidade">
                <input className="input" value={goalTarget} inputMode="decimal"
                  placeholder="100" autoComplete="off"
                  enterKeyHint="next" onKeyDown={enterAvanca}
                  onChange={(e) => setGoalTarget(e.target.value)} />
              </Field>
            </div>
          </div>
        )}

        {current === "orcamento" && (
          <div className="space-y-4">
            <Field label="Orçamento total do mês (opcional)"
              hint="O app mostra quanto dá pra gastar por dia.">
              <span className="relative block">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-[var(--muted)]" aria-hidden>R$</span>
                <input className="input" style={{ paddingLeft: "2.7rem" }}
                  inputMode="decimal" autoComplete="off" placeholder="Ex.: 2.000"
                  enterKeyHint="next" onKeyDown={enterAvanca}
                  value={budget} onChange={(e) => setBudget(e.target.value)} />
              </span>
            </Field>
            <div>
              <span className="field-label">Limite por categoria (opcional)</span>
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-36 flex-1">
                  <NotebookSelect label="Categoria do limite" value={budgetCategory}
                    onChange={setBudgetCategory}
                    options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c }))} />
                </div>
                <label className="w-28 sm:w-32">
                  <span className="sr-only">Valor do limite</span>
                  <input className="input" inputMode="decimal" autoComplete="off"
                    placeholder="Ex.: 600" value={budgetCategoryValue}
                    enterKeyHint="done"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        addCategoryBudget();
                      }
                    }}
                    onChange={(e) => setBudgetCategoryValue(e.target.value)} />
                </label>
                <button type="button" className="btn-ghost min-h-11 basis-full text-sm sm:basis-auto"
                  onClick={addCategoryBudget}
                  disabled={!parseMoneyToCents(budgetCategoryValue)}>
                  Adicionar limite
                </button>
              </div>
              {categoryBudgets.length > 0 && (
                <ul className="mt-2 divide-y divide-dashed divide-[var(--pencil)]">
                  {categoryBudgets.map((b) => (
                    <li key={b.category}
                      className="flex min-h-11 items-center gap-2 py-1 text-sm font-semibold">
                      <span className="min-w-0 flex-1 break-words">
                        {b.category} · até {brl(b.limitCents)}
                      </span>
                      <button type="button" className="btn-ghost min-h-11 shrink-0 text-sm"
                        aria-label={`Remover limite de ${b.category}`}
                        onClick={() => setCategoryBudgets((prev) =>
                          prev.filter((x) => x.category !== b.category))}>
                        Remover
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {current === "seu-dia" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <TimeField label="Acordo às" value={wakeTime} onChange={setWakeTime} />
              <TimeField label="Durmo às" value={sleepTime} onChange={setSleepTime} />
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-dashed border-[var(--pencil)] pt-3">
              <Sun size={21} aria-hidden className="shrink-0 text-[var(--ink)] opacity-75" />
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-semibold">Lembrete de manhã</p>
                <p className="text-sm leading-snug text-[var(--muted)]">
                  Resumo do dia ao acordar. Os avisos você liga em Ajustes.
                </p>
              </div>
              <span className="ml-auto shrink-0">
                <ToggleNote on={morningReminder} label="Lembrete de manhã"
                  onToggle={() => setMorningReminder((v) => !v)} />
              </span>
            </div>
          </div>
        )}

        {current === "primeira" && (
          <div className="space-y-3">
            <div>
              <span className="field-label">O que vai ser?</span>
              <ChoiceChips label="Tarefa ou compromisso"
                options={[
                  { id: "tarefa", label: "Uma tarefa" },
                  { id: "compromisso", label: "Um compromisso" },
                ]}
                value={firstKind} onChange={setFirstKind} />
            </div>
            <Field label={firstKind === "tarefa" ? "Primeira tarefa" : "Primeiro compromisso"}>
              <input className="input" value={firstTitle} maxLength={80}
                placeholder={firstKind === "tarefa" ? "Ex.: Organizar a mesa" : "Ex.: Dentista"}
                autoComplete="off" enterKeyHint="next" onKeyDown={enterAvanca}
                onChange={(e) => setFirstTitle(e.target.value)} />
            </Field>
            <DateField label="Dia" value={firstDate} onChange={setFirstDate} shortcut="amanha" min={today} />
            {firstKind === "compromisso" && (
              <TimeField label="Hora (opcional)" value={firstTime} onChange={setFirstTime} />
            )}
          </div>
        )}

        {current === "pronto" && (
          <div className="space-y-3">
            <ul className="divide-y divide-dashed divide-[var(--pencil)]">
              {summary.map((line) => (
                <li key={line} className="flex items-start gap-2 py-2 text-sm font-semibold">
                  <Check size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--ink)] opacity-75" />
                  <span className="min-w-0 break-words leading-snug">{line}</span>
                </li>
              ))}
            </ul>
            <p className="flex items-start gap-2 text-sm font-semibold text-[var(--muted)]">
              <Sparkle size={18} aria-hidden className="mt-0.5 shrink-0 text-[var(--ink)] opacity-75" />
              <span>Ao entrar, a Hoje já vem com essas escolhas.</span>
            </p>
          </div>
        )}

        <div className="sticky bottom-0 mt-auto flex flex-wrap items-center gap-1.5 border-t border-dashed border-[var(--pencil)] bg-[var(--bg)] pb-1 pt-3 sm:gap-2">
          {step > 0 && (
            <button type="button" className="btn-ghost min-h-11 whitespace-nowrap !px-2 !text-[13px] sm:!px-3.5 sm:!text-sm"
              onClick={() => setStep((s) => s - 1)}>
              Voltar
            </button>
          )}
          <button type="button" className="btn-ghost min-h-11 whitespace-nowrap !px-2 !text-[13px] sm:!px-3.5 sm:!text-sm" onClick={skipAll}>
            Pular tudo
          </button>
          <span className="flex-1" />
          {!last && (
            <button type="button" className="btn-ghost min-h-11 whitespace-nowrap !px-2 !text-[13px] sm:!px-3.5 sm:!text-sm" onClick={skipStep}>
              Pular etapa
            </button>
          )}
          <button ref={continuarRef} type="button" className="btn min-h-11 min-w-0 flex-1 whitespace-nowrap !px-3 !text-[13px] sm:min-w-36 sm:flex-none sm:!px-5 sm:!text-sm"
            onClick={() => (last ? finish() : setStep((s) => s + 1))}>
            {last
              ? "Ir pra Hoje"
              : "Continuar"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
