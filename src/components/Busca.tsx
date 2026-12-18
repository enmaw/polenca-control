"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, MagnifyingGlass, Plus, X } from "./icons";
import { TAB_META } from "./icons";
import { applyCapture } from "@/lib/actions";
import { searchEverything, type SearchItem } from "@/lib/busca-v30";
import { todayStr } from "@/lib/dates";
import { parseCapture, type CaptureResult } from "@/lib/parser";
import { useData } from "./DataContext";
import type { AppTab } from "./ui";
import { captureModuleEnabled, waterCounterEnabled } from "@/lib/v20";
import { ambiguousCapture, CapturePreview } from "./Capture";
import { useViewportBox } from "./Sheet";
import { travarRolagem } from "@/lib/rolagem";

type PaletteItem = SearchItem;

function createLabel(capture: CaptureResult): string {
  switch (capture.kind) {
    case "tarefa":
      return `Adicionar tarefa “${capture.title}”`;
    case "evento":
      return `Adicionar compromisso “${capture.title}”`;
    case "gasto":
      return `Adicionar gasto “${capture.description}”`;
    case "entrada":
      return `Adicionar entrada “${capture.description}”`;
    case "conta-fixa":
      return `Adicionar conta fixa “${capture.name}”`;
    case "lancamentos":
      return `Adicionar ${capture.items.length} lançamentos`;
    case "nota":
      return `Anotar “${capture.title}”`;
    case "projeto":
      return `Adicionar projeto “${capture.name}”`;
    case "agua":
      return `Adicionar +${capture.cups} copo${capture.cups > 1 ? "s" : ""} de água`;
    case "humor":
      return `Anotar humor ${capture.mood}/5`;
    case "sono":
      return `Anotar sono de ${capture.hours}h`;
    case "pagar-conta":
      return `Marcar conta como paga “${capture.query}”`;
  }
}

// Enter sozinho nunca cria: criar é seta até a linha + Enter.
export function Busca({ onNavigate, onClose }: { onNavigate: (tab: AppTab, itemId?: string) => void; onClose: () => void }) {
  const { data, update } = useData();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const listRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const viewport = useViewportBox();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const today = todayStr();

  const modules = data.settings.modules;
  const captureRaw = useMemo(
    () => (query.trim().length >= 3 ? parseCapture(query.trim(), today, { rules: data.settings.financeRules ?? [], cardNames: data.cards.map((c) => c.name) }) : null),
    [query, today, data.settings.financeRules, data.cards],
  );
  const capture = captureRaw && captureModuleEnabled(captureRaw, modules) &&
    !(captureRaw.kind === "agua" && !waterCounterEnabled(data.settings, data.water, data.habits))
    ? captureRaw : null;
  const ambiguous = capture && modules.financas
    ? ambiguousCapture(query.trim(), "auto", today, { rules: data.settings.financeRules ?? [], cardNames: data.cards.map((c) => c.name) })
    : null;
  const captureOptions: CaptureResult[] = ambiguous ? [ambiguous.finance, ambiguous.task] : capture ? [capture] : [];

  const items = useMemo<PaletteItem[]>(
    () => searchEverything(data, query),
    [data, query],
  );

  const captureRow = captureOptions.length ? items.length : -1;
  const rowCount = items.length + captureOptions.length;

  const [lastQuery, setLastQuery] = useState(query);
  if (query !== lastQuery) {
    setLastQuery(query);
    setActive(items.length ? 0 : -1);
  }
  useEffect(() => {
    setActive((a) => (a < 0 ? a : Math.max(0, Math.min(a, rowCount - 1))));
  }, [rowCount]);
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    document.getElementById("busca-input")?.focus({ preventScroll: true });
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          "input:not([disabled]), button:not([disabled])",
        ),
      ).filter((el) => el.tabIndex >= 0 && el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey, true);
    const destravar = travarRolagem();
    return () => {
      document.removeEventListener("keydown", onKey, true);
      destravar();
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-row="${active}"]`)
      ?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [active]);

  function runCapture(opt?: CaptureResult) {
    const chosen = opt ?? captureOptions[active - items.length] ?? capture;
    if (!chosen) return;
    let dest: ReturnType<typeof applyCapture> = null;
    update(
      (d) => { dest = applyCapture(d, chosen, today); },
      chosen.kind === "conta-fixa" &&
      data.bills.some((b) => b.active && b.name.toLowerCase() === (chosen as { name: string }).name.toLowerCase())
        ? "Essa conta fixa já existe"
        : chosen.summary,
      { label: "Abrir", onClick: () => { if (dest) onNavigate(dest.tab, dest.itemId); } },
    );
    onClose();
  }
  function runItem(item: PaletteItem) {
    onNavigate(item.tab, item.itemId);
    onClose();
  }
  function onKeyDown(e: React.KeyboardEvent) {
    // Enter que confirma composição (IME/acento) não abre nem cria
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(rowCount - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a < 0 ? rowCount - 1 : Math.max(0, a - 1)));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(Math.max(0, rowCount - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (captureOptions.length && active >= captureRow) runCapture();
      else if (items[active]) runItem(items[active]);
    } else if (e.key === "Escape") {
      onClose();
    }
  }

  const groups: { label: string; rows: { item: PaletteItem; index: number }[] }[] = [];
  items.forEach((item, index) => {
    const group = groups[groups.length - 1];
    if (group?.label === item.group) group.rows.push({ item, index });
    else groups.push({ label: item.group, rows: [{ item, index }] });
  });

  // portal no body: transform ancestral prenderia o fixed.
  if (typeof document === "undefined") return null;
  return createPortal(
    <div ref={dialogRef} className="fixed inset-0 z-[60] box-border flex w-full max-w-[100vw] items-start justify-center p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pt-[8dvh]" style={viewport ? { height: viewport.height, top: viewport.top, bottom: "auto" } : undefined} role="dialog" aria-modal="true" aria-label="Buscar ou anotar">
      <button type="button" tabIndex={-1} aria-hidden className="sheet-backdrop" onClick={onClose} />
      <section className="card relative z-[61] box-border max-h-full w-full min-w-0 max-w-[min(36rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain sm:max-h-[min(80dvh,100%)]">
        <div className="mb-3 flex items-center justify-between">
          <label htmlFor="busca-input" className="font-hand text-2xl leading-none"><span className="marker">Buscar ou anotar</span></label>
          <button className="pressable flex min-h-11 shrink-0 items-center gap-1 border-[1.5px] border-[var(--pencil)] bg-[var(--surface)] px-3 text-[var(--muted)] shadow-[2px_2.5px_0_rgb(61_47_40/0.14)] [border-radius:225px_12px_255px_12px/12px_255px_12px_225px] hover:text-[var(--ink)]" onClick={onClose} aria-label="Fechar busca">
            <X size={18} aria-hidden />
            <span className="font-hand text-lg leading-none">fechar</span>
          </button>
        </div>
        <div className="relative">
          <MagnifyingGlass size={24} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--ink)] opacity-75" />
          <input
            id="busca-input"
            className={`input !pl-12 ${query ? "!pr-12" : ""}`}
            style={{ minHeight: "3.5rem", fontSize: "1.125rem" }}
            type="search"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
            placeholder="Buscar ou anotar, ex.: “mercado 45,90”"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            role="combobox"
            aria-haspopup="listbox"
            aria-autocomplete="list"
            aria-expanded
            aria-controls="paleta-lista"
            aria-activedescendant={rowCount > 0 && active >= 0 ? `paleta-row-${active}` : undefined}
          />
          {query && (
            <button
              type="button"
              aria-label="Limpar busca"
              onClick={() => {
                setQuery("");
                document.getElementById("busca-input")?.focus({ preventScroll: true });
              }}
              className="absolute right-1 top-1/2 flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center text-[var(--muted)] [border-radius:225px_10px_255px_10px/10px_255px_10px_225px] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
            >
              <X size={18} aria-hidden />
            </button>
          )}
        </div>
        <p className="sr-only" role="status">
          {query.trim()
            ? rowCount === 0
              ? "Nenhum resultado"
              : `${items.length} resultado${items.length === 1 ? "" : "s"}${captureOptions.length ? " e opção de adicionar" : ""}`
            : ""}
        </p>
        {query.trim() && rowCount > 0 && (
          <p className="mt-3 px-1 text-[13px] font-bold text-[var(--muted)]" aria-hidden>
            {items.length} resultado{items.length === 1 ? "" : "s"}
            {captureOptions.length ? " · dá pra adicionar daqui" : ""}
          </p>
        )}
        {capture && <div className="mt-3"><CapturePreview text={ambiguous ? "Gasto ou tarefa? Escolha abaixo." : capture.summary} /></div>}
        <div ref={listRef} className="mt-3">
          <div id="paleta-lista" role="listbox" aria-label="Resultados">
            {groups.map((group) => (
              <div key={group.label} role="group" aria-label={group.label} className="group">
                <h2 role="presentation" className="section-hand mb-1 mt-4 px-1 group-first:mt-1">{group.label}</h2>
                {group.rows.map(({ item, index: i }) => {
                  const Icon = TAB_META[item.tab].icon;
                  return (
                    <button
                      key={item.id}
                      id={`paleta-row-${i}`}
                      data-row={i}
                      type="button"
                      tabIndex={-1}
                      role="option"
                      aria-selected={active === i}
                      onClick={() => runItem(item)}
                      className="palette-item flex min-h-11 w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm"
                    >
                      <Icon size={19} aria-hidden className="shrink-0 text-[var(--ink)] opacity-75" />
                      {item.done && (
                        <Check size={17} className="shrink-0 text-[var(--ink)] opacity-75" aria-hidden />
                      )}
                      <span className={`min-w-0 flex-1 break-words font-semibold ${item.done ? "line-through text-[var(--muted)]" : ""}`}>
                        {item.text}
                        {item.done && <span className="sr-only"> (feito)</span>}
                      </span>
                      {active === i && (
                        <kbd className="keyboard-hint ml-auto shrink-0 text-[13px] font-bold text-[var(--muted)]" aria-hidden>Enter</kbd>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
            {captureOptions.length > 0 && (
              <div role="group" aria-label="Adicionar">
                <h2 role="presentation" className="section-hand mb-1 mt-4 px-1">Adicionar</h2>
                {captureOptions.map((opt, oi) => (
                  <button
                    key={opt.kind + oi}
                    id={`paleta-row-${captureRow + oi}`}
                    data-row={captureRow + oi}
                    type="button"
                    tabIndex={-1}
                    role="option"
                    aria-selected={active === captureRow + oi}
                    onClick={() => runCapture(opt)}
                    className="palette-item flex min-h-11 w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm"
                  >
                    <Plus size={19} className="shrink-0 text-[var(--ink)] opacity-75" aria-hidden />
                    <span className="min-w-0 flex-1 break-words font-bold">{createLabel(opt)}</span>
                    {active === captureRow + oi && (
                      <kbd className="keyboard-hint ml-auto shrink-0 text-[13px] font-bold text-[var(--muted)]" aria-hidden>Enter</kbd>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
          {rowCount === 0 && (
            <div className="px-2 py-4 text-center">
              <p className="break-words font-hand text-lg leading-snug text-[var(--muted)]">
                {query.trim() ? `Nada encontrado para “${query.trim()}”.` : "Digite pra buscar ou anotar."}
              </p>
              {query.trim() ? (
                <p className="mt-1 text-sm font-semibold text-[var(--muted)]">
                  Tente outra palavra, ou anote assim: “mercado 45,90”.
                </p>
              ) : (
                <div className="mt-3 flex flex-wrap justify-center gap-1.5" role="group" aria-label="Exemplos">
                  {["mercado 45,90", "ligar pro banco amanhã", "dentista sexta 10h"].map((ex) => (
                    <button key={ex} type="button" className="choice-chip min-h-11 text-sm"
                      onClick={() => { setQuery(ex); document.getElementById("busca-input")?.focus({ preventScroll: true }); }}>
                      {ex}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        <p className="keyboard-hint mt-3 text-xs font-semibold text-[var(--muted)]">
          {captureOptions.length && active >= captureRow
            ? "Enter adiciona a linha destacada. Setas navegam, Esc fecha."
            : items.length && captureOptions.length
              ? "Enter abre o resultado destacado. Setas chegam no Adicionar, Esc fecha."
              : active < 0 && captureOptions.length
                ? "Setas destacam uma linha; Enter só age nela. Esc fecha."
                : "Setas navegam, Enter abre, Esc fecha."}
        </p>
      </section>
    </div>,
    document.body,
  );
}
