"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { upsertCheckin } from "@/lib/actions";
import {
  addMonths, daysInMonth, longDate, monthName, monthTitle, monthOf, shortDate,
  todayStr, weekday, WEEKDAY_SHORT,
} from "@/lib/dates";
import { MOOD_BG, MOOD_NAMES, humorPatterns } from "@/lib/humor";
import { keyboardDateTarget, rovingTabbableDate } from "@/lib/month-calendar";
import { earliestDataMonth } from "@/lib/month-floor";
import { useData } from "./DataContext";
import {
  MOOD_FACES,
  Smiley,
  Warning,
} from "./icons";
import { CELL_STYLE, GRID_STYLE } from "./MonthCalendar";
import { Sheet } from "./Sheet";
import { PageHeader, SectionTitle } from "./ui";

const SLEEP_OPTIONS = [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];
const sleepLabel = (h: number) =>
  h === 9 ? "9h+" : `${String(h).replace(".", ",")}h`;
const ENERGY_WORDS = ["sem energia", "pouca", "ok", "boa", "cheio"];

const validMood = (mood: number | null | undefined): number | null =>
  mood != null && Number.isInteger(mood) && mood >= 1 && mood <= 5 ? mood : null;

function Faces({ date, mood, big = false }: {
  date: string;
  mood: number | null;
  big?: boolean;
}) {
  const { update } = useData();
  const faceRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tabbable = mood ?? 1;
  function pick(m: number) {
    update((d) => upsertCheckin(d, date, { mood: m }), `Humor: ${MOOD_NAMES[m - 1]}`);
  }
  function onKeyDown(e: KeyboardEvent, m: number) {
    const next = e.key === "Home" ? 1
      : e.key === "End" ? 5
      : e.key === "ArrowRight" || e.key === "ArrowDown" ? (m % 5) + 1
      : e.key === "ArrowLeft" || e.key === "ArrowUp" ? ((m + 3) % 5) + 1
      : null;
    if (next == null) return;
    e.preventDefault();
    pick(next);
    requestAnimationFrame(() => faceRefs.current[next - 1]?.focus());
  }
  return (
    <span className="grid w-full max-w-80 grid-cols-5 items-start" role="radiogroup"
      aria-label={`Como você está em ${shortDate(date)} (escala de 1, péssimo, a 5, ótimo)`}>
      {MOOD_FACES.map((Face, i) => {
        const m = i + 1;
        const selected = mood === m;
        return (
          <button key={m} type="button" role="radio" aria-checked={selected}
            ref={(el) => { faceRefs.current[i] = el; }}
            tabIndex={m === tabbable ? 0 : -1}
            onKeyDown={(e) => onKeyDown(e, m)}
            aria-label={`Humor ${m} de 5, ${MOOD_NAMES[i]}${selected ? " (salvo; toque de novo para apagar)" : ""}`}
            title={`Humor ${m}/5 · ${MOOD_NAMES[i]}`}
            className={`face-note w-full !min-w-0 flex-col gap-0.5 !px-0.5 !py-1.5 ${big ? "!min-h-14" : "!min-h-[3.25rem]"}`}
            style={selected ? { background: MOOD_BG[i] } : undefined}
            onClick={() => selected
              ? update((d) => upsertCheckin(d, date, { mood: null }), "Humor apagado")
              : pick(m)}>
            <Face size={big ? 36 : 30} aria-hidden boil={selected}
              className={i % 2 ? "rotate-[3deg]" : "-rotate-[3deg]"} />
            <span className="face-label" aria-hidden
              style={{ maxWidth: "100%", whiteSpace: "normal", overflowWrap: "anywhere", textAlign: "center" }}>
              {MOOD_NAMES[i]}
            </span>
          </button>
        );
      })}
    </span>
  );
}

// única implementação (Hoje e aba Humor); montar com key={date}.
export function HumorDayFields({ date }: { date: string }) {
  const { data, update } = useData();
  const today = todayStr();
  const checkin = data.checkins.find((c) => c.date === date);
  const [diary, setDiary] = useState(checkin?.diary ?? "");
  const [diaryDirty, setDiaryDirty] = useState(false);
  // diário de outro aparelho não atropela o digitado aqui.
  const [lastSavedDiary, setLastSavedDiary] = useState(checkin?.diary ?? "");
  if ((checkin?.diary ?? "") !== lastSavedDiary) {
    setLastSavedDiary(checkin?.diary ?? "");
    if (!diaryDirty) setDiary(checkin?.diary ?? "");
  }
  const mood = validMood(checkin?.mood);
  const isToday = date === today;
  // fechar sem blur não perde o diário digitado.
  const pendingDiary = useRef<{ date: string; text: string } | null>(null);
  pendingDiary.current = diaryDirty ? { date, text: diary.trim() } : null;
  useEffect(
    () => () => {
      const pending = pendingDiary.current;
      if (pending) update((d) => upsertCheckin(d, pending.date, { diary: pending.text }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  if (date > today) {
    return (
      <p className="flex items-start gap-2 text-sm font-semibold text-[var(--muted)]" role="note">
        <Warning size={18} aria-hidden className="mt-0.5 shrink-0" />
        Humor, sono, energia e diário só dá pra preencher hoje ou em dias que já passaram.
      </p>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
        <Faces date={date} mood={mood} big={isToday} />
        {mood != null && (
          <span className="sr-only" aria-live="polite">{MOOD_NAMES[mood - 1]}</span>
        )}
      </div>
      <p className="mt-1 text-[13px] font-semibold text-[var(--muted)]">
        <span className="num">1</span> é péssimo, <span className="num">5</span> é ótimo. Toque de novo pra apagar.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <span className="field-label">
            {isToday ? "Sono de ontem à noite" : "Sono da noite anterior"}
          </span>
          <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Horas de sono">
            {SLEEP_OPTIONS.map((h) => {
              const on = checkin?.sleepHours === h;
              return (
                <button key={h} type="button" aria-pressed={on}
                  aria-label={`Sono: ${h === 9 ? "9h ou mais" : sleepLabel(h)}`}
                  className="btn-ghost min-h-11 w-full min-w-0 whitespace-nowrap !px-1 text-sm max-sm:!text-[13px]"
                  style={on ? { background: "var(--marker)", color: "var(--marker-ink)" } : undefined}
                  onClick={() => update(
                    (d) => upsertCheckin(d, date, { sleepHours: on ? null : h }),
                    on ? "Sono apagado" : `Sono: ${h === 9 ? "9h ou mais" : sleepLabel(h)}`,
                  )}>
                  <span className="num">{sleepLabel(h)}</span>
                </button>
              );
            })}
          </div>
          {checkin?.sleepHours != null && !SLEEP_OPTIONS.includes(checkin.sleepHours) && (
            <p className="mt-1 text-[13px] font-semibold text-[var(--muted)]">
              {Number.isFinite(checkin.sleepHours) && checkin.sleepHours > 0 && checkin.sleepHours <= 24
                ? <>Anotado: <span className="num">{String(checkin.sleepHours).replace(".", ",")}h</span>. Toque numa opção pra trocar.</>
                : "Sono anotado fora do possível — toque numa opção pra trocar."}
            </p>
          )}
        </div>
        <div>
          <span className="field-label">Energia</span>
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Energia">
            {ENERGY_WORDS.map((word, i) => {
              const n = i + 1;
              const on = checkin?.energy === n;
              return (
                <button key={word} type="button" aria-pressed={on}
                  aria-label={`Energia: ${word}`}
                  className="btn-ghost min-h-11 w-full min-w-0 leading-tight !px-0.5 !text-[13px]"
                  style={on ? { background: "var(--marker)", color: "var(--marker-ink)" } : undefined}
                  onClick={() => update(
                    (d) => upsertCheckin(d, date, {
                      energy: on ? null : n,
                    }),
                    on ? "Energia apagada" : `Energia: ${word}`,
                  )}>
                  {word}
                </button>
              );
            })}
          </div>
          {checkin?.energy != null &&
            !(Number.isInteger(checkin.energy) && checkin.energy >= 1 && checkin.energy <= 5) && (
            <p className="mt-1 text-[13px] font-semibold text-[var(--muted)]">
              Energia anotada fora da escala — toque numa palavra pra trocar.
            </p>
          )}
        </div>
      </div>

      <label className="mt-4 block">
        <span className="field-label">
          Diário de uma linha <span className="font-semibold text-[var(--muted)]">(opcional)</span>
        </span>
        <textarea className="input mt-1 min-h-16 w-full" value={diary} maxLength={280}
          placeholder="Como foi o dia?"
          onChange={(e) => { setDiary(e.target.value); setDiaryDirty(true); }}
          onBlur={() => {
            if (!diaryDirty) return;
            update((d) => upsertCheckin(d, date, { diary: diary.trim() }));
            setDiaryDirty(false);
          }} />
      </label>
      {diaryDirty && (
        <button type="button" className="btn mt-2 min-h-11"
          onClick={() => {
            update((d) => upsertCheckin(d, date, { diary: diary.trim() }), "Diário salvo");
            setDiaryDirty(false);
          }}>
           Salvar diário
        </button>
      )}
    </div>
  );
}

export function HumorDaySheet({ date, onClose }: { date: string; onClose: () => void }) {
  const today = todayStr();
  return (
    <Sheet
      title={`${longDate(date)}${date === today ? " (hoje)" : ""}`}
      subtitle="Humor, sono, energia e diário."
      onClose={onClose}
    >
      <HumorDayFields key={date} date={date} />
      <button type="button" className="btn mt-4 min-h-11 w-full" onClick={onClose}>
         Fechar
      </button>
    </Sheet>
  );
}

export function Humor({ openDate, onConsumeItem }: {
  openDate?: string | null;
  onConsumeItem?: (id: string) => void;
}) {
  const { data, accountCreatedMonth } = useData();
  const today = todayStr();
  const currentMonth = monthOf(today);
  // deep-link inválido/futuro é consumido, não fica pendurado.
  const openValid = openDate && /^\d{4}-\d{2}-\d{2}$/.test(openDate) && openDate <= today &&
    Number(openDate.slice(5, 7)) >= 1 && Number(openDate.slice(5, 7)) <= 12 &&
    Number(openDate.slice(8, 10)) >= 1 &&
    Number(openDate.slice(8, 10)) <= daysInMonth(monthOf(openDate))
    ? openDate
    : null;
  const [viewMonth, setViewMonth] = useState(openValid ? monthOf(openValid) : currentMonth);
  const [selected, setSelected] = useState<string | null>(openValid);
  const [focusedDate, setFocusedDate] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const [sheetDate, setSheetDate] = useState<string | null>(openValid);
  useEffect(() => {
    if (!openValid) {
      if (openDate) onConsumeItem?.(openDate);
      return;
    }
    setViewMonth(monthOf(openValid));
    setSelected(openValid);
    setSheetDate(openValid);
    onConsumeItem?.(openValid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openValid, openDate]);

  const floor = earliestDataMonth(data, accountCreatedMonth, currentMonth);
  const month = viewMonth < floor ? floor : viewMonth > currentMonth ? currentMonth : viewMonth;
  const patterns = useMemo(() => humorPatterns(data, today), [data, today]);
  const tabbableDate = rovingTabbableDate({
    month,
    focused: focusedDate ?? undefined,
    value: selected ?? undefined,
    today,
    min: `${floor}-01`,
    max: today,
  });
  useEffect(() => {
    if (!pendingFocus.current) return;
    const el = gridRef.current?.querySelector<HTMLElement>(
      `[data-date="${pendingFocus.current}"]`,
    );
    if (el) {
      el.focus({ preventScroll: true });
      pendingFocus.current = null;
    }
  }, [month, focusedDate]);
  function onGridKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const from = (e.target as HTMLElement).dataset?.date;
    if (!from) return;
    const target = keyboardDateTarget(from, e.key, {
      today,
      min: `${floor}-01`,
      max: today,
      shiftKey: e.shiftKey,
    });
    if (!target) return;
    e.preventDefault();
    if (target === from) return;
    setFocusedDate(target);
    pendingFocus.current = target;
    if (monthOf(target) !== month) setViewMonth(monthOf(target));
    else {
      requestAnimationFrame(() => {
        if (pendingFocus.current !== target) return;
        gridRef.current
          ?.querySelector<HTMLElement>(`[data-date="${target}"]`)
          ?.focus({ preventScroll: true });
        pendingFocus.current = null;
      });
    }
  }
  // bolinha e folha nunca mostram humores diferentes.
  const byDate = new Map<string, (typeof data.checkins)[number]>();
  for (const c of data.checkins) if (!byDate.has(c.date)) byDate.set(c.date, c);
  const todayCheckin = byDate.get(today);
  const todayDone =
    validMood(todayCheckin?.mood) != null &&
    todayCheckin?.sleepHours != null &&
    todayCheckin.energy != null &&
    Number.isInteger(todayCheckin.energy) &&
    todayCheckin.energy >= 1 && todayCheckin.energy <= 5;
  const markedDays = [...byDate.values()].filter(
    (c) => c.date.startsWith(month) && c.date <= today && validMood(c.mood) != null,
  ).length;
  const firstWeekday = (weekday(`${month}-01`) + 6) % 7;
  const weekdays = [...WEEKDAY_SHORT.slice(1), WEEKDAY_SHORT[0]];
  const fmt1 = (n: number) => n.toFixed(1).replace(".", ",");

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <PageHeader title="Humor"
        subtitle="Um toque marca." />

      <section className="card" aria-label="Como você está hoje">
        <p className="font-hand flex flex-wrap items-baseline gap-x-2 text-[24px] leading-none">
          <span className="marker">como você está hoje?</span>
          {todayDone && <span className="text-[19px] text-[var(--muted)]">dia anotado</span>}
        </p>
        <div className="mt-2">
          <HumorDayFields key={today} date={today} />
        </div>
      </section>

      <section className="card" aria-label="Humor do mês">
        <div className="mb-2 flex flex-nowrap items-center justify-between gap-1.5 sm:gap-2">
          <div className="min-w-0 shrink [&>div]:mb-0 [&_h2]:min-w-0 [&_.marker]:min-w-0">
            <SectionTitle accent="rose">{monthTitle(month, today)}</SectionTitle>
          </div>
          <span className="flex shrink-0 items-center gap-1 px-0.5">
            <button type="button"
              className="btn-ghost !h-10 !w-10 !min-h-11 !min-w-11 shrink-0 !p-0 !text-lg sm:!h-11 sm:!w-11 sm:!min-h-11 sm:!min-w-11"
              style={{ borderRadius: "12px 9px 13px 9px / 9px 13px 9px 12px" }}
              aria-label="Mês anterior" disabled={month <= floor}
              onClick={() => setViewMonth(addMonths(month, -1))}>‹</button>
            <button type="button"
              className="btn-ghost !h-10 !w-10 !min-h-11 !min-w-11 shrink-0 !p-0 !text-lg sm:!h-11 sm:!w-11 sm:!min-h-11 sm:!min-w-11"
              style={{ borderRadius: "9px 12px 9px 13px / 12px 9px 13px 9px" }}
              aria-label="Mês seguinte" disabled={month >= currentMonth}
              onClick={() => setViewMonth(addMonths(month, 1))}>›</button>
          </span>
        </div>
        <div ref={gridRef} onKeyDown={onGridKeyDown}
          style={{ ...GRID_STYLE, gap: "0.125rem", textAlign: "center" }} role="group"
          aria-label={`Bolinhas de humor de ${monthName(month)}: setas andam pelos dias, Enter abre o dia`}>
          {weekdays.map((d) => (
            <span key={d} style={CELL_STYLE} className="text-[13px] font-bold text-[var(--muted)]" aria-hidden>
              <span className={d === "sáb" || d === "dom" ? "marker" : undefined}>{d}</span>
            </span>
          ))}
          {Array.from({ length: firstWeekday }, (_, i) => <span key={`vazio-${i}`} style={CELL_STYLE} aria-hidden />)}
          {Array.from({ length: daysInMonth(month) }, (_, i) => {
            const date = `${month}-${String(i + 1).padStart(2, "0")}`;
            const future = date > today;
            const dayMood = future ? null : validMood(byDate.get(date)?.mood);
            const isSelected = selected === date;
            return (
              <button key={date} type="button" disabled={future}
                data-date={date}
                tabIndex={tabbableDate === date ? 0 : -1}
                aria-pressed={isSelected}
                aria-haspopup="dialog"
                aria-current={date === today ? "date" : undefined}
                aria-label={`${longDate(date)}${date === today ? " (hoje)" : ""}${dayMood != null ? `, humor ${MOOD_NAMES[dayMood - 1]}` : ", sem registro"}. Abrir para ver e editar.`}
                className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-[1.15rem_0.8rem_1.25rem_0.8rem/0.8rem_1.25rem_0.8rem_1.15rem] enabled:hover:bg-[var(--surface)] focus-visible:[outline-offset:-3px] disabled:opacity-35"
                data-today={date === today || undefined}
                data-selected={isSelected || undefined}
                style={{
                  ...CELL_STYLE,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  ...(isSelected
                    ? { outline: "2px dashed var(--pencil)", outlineOffset: "-2px" }
                    : {}),
                }}
                onFocus={() => setFocusedDate(date)}
                onClick={() => { setSelected(date); setFocusedDate(date); setSheetDate(date); }}>
                <span className={`num inline-flex h-6 min-w-6 items-center justify-center text-base leading-none ${date === today ? "marker" : ""}`}>
                  {i + 1}
                </span>
                <span className="block h-3.5 w-3.5 rounded-full border-[1.5px] border-[var(--pencil)]"
                  style={dayMood != null ? { background: MOOD_BG[dayMood - 1] } : { borderStyle: "dashed" }}
                  aria-hidden />
              </button>
            );
          })}
        </div>
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[13px] font-semibold text-[var(--muted)]" aria-hidden>
          {MOOD_NAMES.map((name, i) => (
            <span key={name} className="flex items-center gap-1">
              <span className="block h-3 w-3 rounded-full border-[1.5px] border-[var(--pencil)]"
                style={{ background: MOOD_BG[i] }} />
              <span className="num">{i + 1}</span> · {name}
            </span>
          ))}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="min-w-0 flex-1 basis-52 text-[13px] font-semibold text-[var(--muted)]">
            {markedDays > 0 && (
              <><span className="num">{markedDays}</span> {markedDays === 1 ? "dia marcado" : "dias marcados"} neste mês. </>
            )}
            Toque num dia pra ver e editar.
          </p>
          {month < currentMonth && (
            <button type="button" className="btn-ghost min-h-11 shrink-0 px-3 text-sm"
              onClick={() => setViewMonth(currentMonth)}>
              Voltar a este mês
            </button>
          )}
        </div>
      </section>

      <section className="card" aria-label="Padrões do seu humor">
        <SectionTitle icon={Smiley} accent="rose">Padrões</SectionTitle>
        <p className="mb-1.5 text-[13px] font-semibold text-[var(--muted)]">
          Médias na escala de <span className="num">1</span> a <span className="num">5</span>.
        </p>
        {(patterns.weekAvg != null || patterns.monthAvg != null) && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Médias de humor">
            {patterns.weekAvg != null && (
              <li className="inline-flex min-h-9 max-w-full -rotate-[0.6deg] flex-wrap items-center gap-x-1.5 gap-y-0.5 border-[1.5px] border-[var(--pencil)] bg-[var(--rose-soft)] px-3 py-1 text-sm font-semibold [border-radius:225px_12px_255px_12px/12px_255px_12px_225px]">
                semana <span className="num text-base">{fmt1(patterns.weekAvg)} de 5</span>
                <span className="text-[var(--muted)]">
                  (<span className="num">{patterns.weekDays}</span> {patterns.weekDays === 1 ? "dia" : "dias"})
                </span>
                {patterns.sleepWeekAvg != null && (
                  <span>· sono médio <span className="num">{fmt1(patterns.sleepWeekAvg)}h</span></span>
                )}
              </li>
            )}
            {patterns.monthAvg != null && (
              <li className="inline-flex min-h-9 max-w-full rotate-[0.6deg] flex-wrap items-center gap-x-1.5 gap-y-0.5 border-[1.5px] border-[var(--pencil)] bg-[var(--pink-soft)] px-3 py-1 text-sm font-semibold [border-radius:12px_255px_12px_225px/255px_12px_225px_12px]">
                mês <span className="num text-base">{fmt1(patterns.monthAvg)} de 5</span>
                <span className="text-[var(--muted)]">
                  (<span className="num">{patterns.monthDays}</span> {patterns.monthDays === 1 ? "dia" : "dias"})
                </span>
              </li>
            )}
          </ul>
        )}
        {patterns.lines.length > 0 && (
          <ul className="mt-1 divide-y divide-dashed divide-[var(--line)] text-sm font-semibold [&>li]:break-words [&>li]:px-1 [&>li]:py-2">
            {patterns.lines.map((line) => (
              <li key={line}>
                {line.split(/(\d[\d.,/]*)/g).map((part, i) =>
                  /^\d/.test(part)
                    ? <span key={i} className="num">{part}</span>
                    : part,
                )}
              </li>
            ))}
          </ul>
        )}
        {patterns.weekAvg == null && patterns.monthAvg == null && patterns.lines.length === 0 && (
          <p className="text-sm font-semibold text-[var(--muted)]">
            Marque alguns dias e as médias aparecem aqui.
          </p>
        )}
      </section>

      {sheetDate && (
        <HumorDaySheet date={sheetDate} onClose={() => setSheetDate(null)} />
      )}
    </div>
  );
}
