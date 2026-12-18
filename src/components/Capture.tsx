"use client";

import { useMemo, useState } from "react";
import { applyCapture, upsertCheckin } from "@/lib/actions";
import { addDays, parseMoneyToCents, todayStr, weekday } from "@/lib/dates";
import { parseCapture, type CaptureResult, type ParseCaptureOptions } from "@/lib/parser";
import { useData } from "./DataContext";
import { captureBlockedLabel, captureModuleEnabled, waterCounterEnabled } from "@/lib/v20";
import { Sheet } from "./Sheet";
import { FinanceAmbiguousPreview } from "./FinancasLancamento";
import { detectCasaCompras } from "@/lib/casa-compras";
import { inferFinanceCategory } from "@/lib/finance-parser";
import type { TaskList } from "@/lib/types";
import { Field, VerMais } from "./ui";
import { Check } from "./icons";

export type CaptureKind = "auto" | "tarefa" | "evento" | "gasto" | "nota" | "diario";

const KIND_OPTIONS: { id: CaptureKind; label: string }[] = [
  { id: "auto", label: "Automático" },
  { id: "tarefa", label: "Tarefa" },
  { id: "evento", label: "Compromisso" },
  { id: "gasto", label: "Gasto / entrada" },
  { id: "nota", label: "Nota" },
  { id: "diario", label: "Diário" },
];

const FIELD_LABEL: Record<CaptureKind, string> = {
  auto: "O que você quer adicionar?",
  tarefa: "Tarefa",
  evento: "Compromisso",
  gasto: "Gasto ou entrada",
  nota: "Nota",
  diario: "Diário de hoje",
};

const PLACEHOLDER: Record<CaptureKind, string> = {
  auto: "Ex.: ligar pro banco amanhã 15h",
  tarefa: "Ex.: revisar frações sexta 10h",
  evento: "Ex.: reunião com Ana sexta 10h",
  gasto: "Ex.: mercado 45,90",
  nota: "Escreva a ideia…",
  diario: "Como foi o dia…",
};

export function resolveCapture(
  text: string,
  kind: CaptureKind,
  today: string,
  opts: ParseCaptureOptions = {},
): { result: CaptureResult } | { diary: string } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (kind === "diario") return { diary: trimmed };
  const parsed = parseCapture(trimmed, today, opts);
  if (kind === "auto") return { result: parsed };
  if (kind === "nota") {
    if (parsed.kind === "nota") return { result: parsed };
    const title = trimmed.split(/[.!?\n]/)[0].slice(0, 80);
    return {
      result: {
        kind: "nota",
        title: title ? title[0].toUpperCase() + title.slice(1) : trimmed,
        body: trimmed,
        tags: parsed.kind === "tarefa" ? parsed.tags : [],
        summary: `Nota: ${title || trimmed}`,
      },
    };
  }
  if (kind === "gasto") {
    if (parsed.kind === "gasto" || parsed.kind === "entrada" || parsed.kind === "conta-fixa" || parsed.kind === "lancamentos") {
      return { result: parsed };
    }
    return null;
  }
  if (kind === "evento") {
    if (parsed.kind === "evento") return { result: parsed };
    if (parsed.kind === "tarefa") {
      return {
        result: {
          kind: "evento",
          title: parsed.title,
          date: parsed.date ?? today,
          time: parsed.time,
          recurrence:
            parsed.recurrence === "semanal" || parsed.recurrence === "mensal"
              ? parsed.recurrence
              : "nenhuma",
          summary: `Compromisso: ${parsed.title} em ${(parsed.date ?? today).split("-").reverse().join("/")}${parsed.time ? ` às ${parsed.time}` : ""}`,
        },
      };
    }
    return null;
  }
  if (parsed.kind === "tarefa") return { result: parsed };
  if (parsed.kind === "evento") {
    return {
      result: {
        kind: "tarefa",
        title: parsed.title,
        date: parsed.date,
        time: parsed.time,
        tags: [],
        recurrence: parsed.recurrence,
        projectName: null,
        list: "geral",
        summary: `Tarefa: ${parsed.title} · ${parsed.date.split("-").reverse().join("/")}${parsed.time ? ` às ${parsed.time}` : ""}`,
      },
    };
  }
  return {
    result: {
      kind: "tarefa",
      title: trimmed[0].toUpperCase() + trimmed.slice(1),
      date: null,
      time: null,
      tags: [],
      recurrence: "nenhuma",
      projectName: null,
      list: "geral",
      summary: `Tarefa: ${trimmed[0].toUpperCase() + trimmed.slice(1)}`,
    },
  };
}

export function captureChipColumns(count: number): number {
  if (count <= 2) return Math.max(1, count);
  return count === 4 ? 2 : 3;
}

const TASK_VERB = /\b(comprar|pagar|levar|buscar|encomendar|reservar|contratar|assinar|renovar|trocar|consertar|entregar|devolver)\b/;
const FUTURE_WORD = /\b(amanha|depois de amanha|semana que vem|segunda|terca|quarta|quinta|sexta|sabado|domingo)\b/;

function normText(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// ambíguo gasto×tarefa não chuta: pergunta com as duas leituras.
export function ambiguousCapture(
  text: string,
  kind: CaptureKind,
  today: string,
  opts: ParseCaptureOptions = {},
): { finance: Extract<CaptureResult, { kind: "gasto" | "entrada" }>; task: Extract<CaptureResult, { kind: "tarefa" }> } | null {
  if (kind !== "auto") return null;
  const trimmed = text.trim();
  if (!trimmed) return null;
  const n = normText(trimmed);
  const verb = n.match(TASK_VERB)?.[1];
  const future = FUTURE_WORD.test(n);
  if (!verb && !future) return null;
  const parsed = parseCapture(trimmed, today, opts);

  const taskFrom = (base: string, date: string | null) => {
    const casaHit = detectCasaCompras(base);
    const list: TaskList = casaHit?.list ?? "geral";
    const title = casaHit && list !== "geral" ? casaHit.title : base;
    const destino = list === "compras" ? "Casa & compras · Compras" : list === "casa" ? "Casa & compras · Casa" : "Tarefa";
    return {
      kind: "tarefa" as const, title, date, time: null,
      tags: list === "geral" ? [] : [list],
      recurrence: "nenhuma" as const, projectName: null, list,
      summary: `${destino}: ${title}${date ? ` · ${date.split("-").reverse().join("/")}` : ""}`,
    };
  };
  // dia à frente é da leitura-tarefa (gasto pode vencer no passado).
  const futureDate = (): string | null => {
    if (/\bdepois de amanha\b/.test(n)) return addDays(today, 2);
    if (/\bamanha\b/.test(n)) return addDays(today, 1);
    if (/\bsemana que vem\b/.test(n)) return addDays(today, 7);
    const wd = n.match(/\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)\b/)?.[1];
    if (!wd) return null;
    const target = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 }[wd]!;
    const diff = (target - weekday(today) + 7) % 7;
    return addDays(today, diff === 0 ? 7 : diff);
  };

  if (parsed.kind === "gasto" || parsed.kind === "entrada") {
    const descStartsVerb = verb != null && normText(parsed.description).startsWith(verb);
    const base = verb && !descStartsVerb
      ? `${verb[0].toUpperCase()}${verb.slice(1)} ${parsed.description.toLowerCase()}`
      : parsed.description;
    return { finance: parsed, task: taskFrom(base, futureDate()) };
  }

  if (parsed.kind === "tarefa" && verb) {
    const semDia = trimmed.replace(/\s+(amanhã|amanha|depois de amanhã|semana que vem|segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo)(-feira)?\s*$/i, "");
    const amountMatch = semDia.match(/\s(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)\s*$/i);
    if (!amountMatch) return null;
    const amountCents = parseMoneyToCents(amountMatch[1]);
    if (!amountCents) return null;
    const description = semDia
      .slice(0, amountMatch.index)
      .replace(new RegExp(`^${verb}\s+(o|a|os|as)?\s*`, "i"), "")
      .trim();
    if (!description) return null;
    const cap = description[0].toUpperCase() + description.slice(1);
    const category = inferFinanceCategory(cap, opts.rules ?? [], { kind: "gasto", amountCents }).category;
    const date = parsed.date ?? today;
    return {
      finance: {
        kind: "gasto", description: cap, category, amountCents, date,
        summary: `Saída: ${cap} (${category})`,
      },
      task: taskFrom(`${verb[0].toUpperCase()}${verb.slice(1)} ${description.toLowerCase()}`, parsed.date),
    };
  }
  return null;
}

export function CapturePreview({ text, error = false }: { text: string; error?: boolean }) {
  return (
    <p className="item item-soft flex items-start gap-2 px-3 py-2.5 text-sm font-semibold leading-snug text-[var(--ink)]" role="status">
      <span className="marker shrink-0" style={error ? { background: "linear-gradient(100deg, transparent 1%, var(--rose-soft) 6%, var(--rose-soft) 94%, transparent 99%)", color: "var(--ink)" } : undefined}>
        {error ? "atenção:" : "fica assim:"}
      </span>{" "}
      <span className="min-w-0 break-words">{text}</span>
    </p>
  );
}

export function QuickCaptureSheet({
  onClose,
  onNavigate,
  initialKind = "auto",
  initialText = "",
}: {
  onClose: () => void;
  onNavigate?: (tab: string, itemId?: string) => void;
  initialKind?: CaptureKind;
  initialText?: string;
}) {
  const { data, update } = useData();
  const today = todayStr();
  const [kind, setKind] = useState<CaptureKind>(initialKind);
  const [text, setText] = useState(initialText);
  const [ambiguousChoice, setAmbiguousChoice] = useState<"gasto" | "tarefa" | null>(null);
  const modules = data.settings.modules;
  const kindOptions = KIND_OPTIONS.filter((o) =>
    o.id === "gasto" ? modules.financas : o.id === "nota" ? modules.notas :
    o.id === "evento" ? modules.calendario : o.id === "diario" ? modules.humor : true);
  const rawResolved = useMemo(() => resolveCapture(text, kind, today, { rules: data.settings.financeRules ?? [], cardNames: data.cards.map((c) => c.name) }), [text, kind, today, data.settings.financeRules, data.cards]);
  const blocked = rawResolved && "result" in rawResolved && !captureModuleEnabled(rawResolved.result, modules)
    ? captureBlockedLabel(rawResolved.result)
    : rawResolved && "result" in rawResolved && rawResolved.result.kind === "agua" && !waterCounterEnabled(data.settings, data.water, data.habits)
      ? "Contador de água desligado. Ative em Hábitos."
      : null;
  const captureOpts = { rules: data.settings.financeRules ?? [], cardNames: data.cards.map((c) => c.name) };
  const ambiguous = !blocked && modules.financas
    ? ambiguousCapture(text, kind, today, captureOpts)
    : null;
  const resolved = blocked
    ? null
    : ambiguous
      ? ambiguousChoice
        ? { result: ambiguousChoice === "gasto" ? ambiguous.finance : ambiguous.task }
        : null
      : rawResolved;
  const previewError = Boolean(text.trim()) && !resolved && !ambiguous;
  const preview = !text.trim() || ambiguous
    ? null
    : resolved
      ? "diary" in resolved
        ? `Diário de hoje: ${resolved.diary}`
        : resolved.result.summary
      : blocked ??
        (kind === "evento"
          ? "Não entendi a data. Ex.: reunião sexta 10h"
          : "Falta o valor. Ex.: mercado 45,90");

  function save() {
    if (!resolved) return;
    if ("diary" in resolved) {
      const current = data.checkins.find((c) => c.date === today)?.diary ?? "";
      const next = current ? `${current} ${resolved.diary}` : resolved.diary;
      update(
        (d) => upsertCheckin(d, today, { diary: next }),
        "Diário salvo",
        onNavigate ? { label: "Abrir", onClick: () => onNavigate("humor", today) } : undefined,
      );
    } else {
      let dest: ReturnType<typeof applyCapture> = null;
      update(
        (d) => { dest = applyCapture(d, resolved.result, today); },
        resolved.result.kind === "conta-fixa" &&
        data.bills.some((b) => b.active && b.name.toLowerCase() === (resolved.result as { name: string }).name.toLowerCase())
          ? "Essa conta fixa já existia"
          : resolved.result.summary,
        onNavigate
          ? { label: "Abrir", onClick: () => { if (dest) onNavigate(dest.tab, dest.itemId); } }
          : undefined,
      );
    }
    onClose();
  }

  return (
    <Sheet title="Adicionar" subtitle="Tarefa, gasto, compromisso, nota ou diário." onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="space-y-4"
      >
        <VerMais
          ariaLabel="tipo"
          hint={`Tipo: ${KIND_OPTIONS.find((o) => o.id === kind)?.label ?? "Automático"}`}
          defaultOpen={initialKind !== "auto"}
        >
        <div>
          <span className="field-label">Tipo</span>
          <div
            className="grid gap-1.5"
            role="group"
            aria-label="Tipo"
            style={{ gridTemplateColumns: `repeat(${captureChipColumns(kindOptions.length)}, minmax(0, 1fr))` }}
          >
            {kindOptions.map((o) => {
              const active = o.id === kind;
              return (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => { setKind(o.id); setAmbiguousChoice(null); }}
                  className="choice-chip inline-flex min-h-11 w-full items-center justify-center gap-1 !px-2 text-center text-[13px] leading-tight"
                  style={{
                    whiteSpace: "normal",
                    ...(active ? {
                      background: "linear-gradient(100deg, transparent 0, var(--marker) 3%, var(--marker) 97%, transparent 100%)",
                      color: "var(--marker-ink)",
                    } : null),
                  }}
                >
                  {active && <Check size={15} aria-hidden />}{o.label}
                </button>
              );
            })}
          </div>
        </div>
        </VerMais>
        <Field label={FIELD_LABEL[kind]}>
          <input
            className="input min-h-12"
            placeholder={PLACEHOLDER[kind]}
            value={text}
            onChange={(e) => { setText(e.target.value); setAmbiguousChoice(null); }}
            onKeyDown={(e) => { if (e.key === "Enter" && e.nativeEvent.isComposing) e.preventDefault(); }}
            autoComplete="off"
            maxLength={500}
            autoCapitalize="sentences"
            enterKeyHint="done"
          />
        </Field>
        {ambiguous && (
          <div className="space-y-2" role="group" aria-label="Isso é gasto ou tarefa?">
            <p className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]" role="status">
              <span>Isso é gasto ou tarefa?</span>
            </p>
            <button
              type="button"
              aria-pressed={ambiguousChoice === "gasto"}
              className="block min-h-11 w-full text-left [border-radius:1.15rem_0.8rem_1.25rem_0.8rem/0.8rem_1.25rem_0.8rem_1.15rem]"
              style={ambiguousChoice === "gasto" ? { outline: "2px dashed var(--pencil)", outlineOffset: "3px" } : undefined}
              onClick={() => setAmbiguousChoice("gasto")}
            >
              <FinanceAmbiguousPreview
                kind={ambiguous.finance.kind}
                description={ambiguous.finance.description}
                amountCents={ambiguous.finance.amountCents}
                category={ambiguous.finance.category}
                date={ambiguous.finance.date}
              />
            </button>
            <button
              type="button"
              aria-pressed={ambiguousChoice === "tarefa"}
              className="item item-soft block min-h-11 w-full px-3.5 py-3 text-left"
              style={ambiguousChoice === "tarefa" ? {
                outline: "2px dashed var(--pencil)",
                outlineOffset: "3px",
                background: "linear-gradient(100deg, transparent 0, var(--marker) 3%, var(--marker) 97%, transparent 100%)",
              } : undefined}
              onClick={() => setAmbiguousChoice("tarefa")}
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                <span className="marker shrink-0">tarefa:</span>{" "}
                <span className="min-w-0 break-words">{ambiguous.task.summary}</span>
              </span>
            </button>
          </div>
        )}
        {preview && <CapturePreview text={preview} error={previewError} />}
        <button className="btn sticky bottom-0 min-h-12 w-full justify-center text-base shadow-[3px_4px_0_rgb(61_47_40/0.22)]" type="submit" disabled={!resolved}>
          {resolved ? "Salvar" : ambiguous ? "Escolha gasto ou tarefa" : "Escreva alguma coisa"}
        </button>
      </form>
    </Sheet>
  );
}

