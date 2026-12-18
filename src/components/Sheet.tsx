"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, X } from "./icons";
import { travarRolagem } from "@/lib/rolagem";

// folha segue o visualViewport: dvh nem sempre encolhe no iOS.
export function useViewportBox() {
  const [box, setBox] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setBox({ height: vv.height, top: vv.offsetTop });
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);
  return box;
}

// só a folha do topo responde a Escape/Tab.
const sheetStack: symbol[] = [];

export function pushSheet(id: symbol) {
  if (!sheetStack.includes(id)) sheetStack.push(id);
}

export function popSheet(id: symbol) {
  const i = sheetStack.indexOf(id);
  if (i >= 0) sheetStack.splice(i, 1);
}

export function isTopSheet(id: symbol) {
  return sheetStack[sheetStack.length - 1] === id;
}

export function Sheet({
  title,
  subtitle,
  onClose,
  children,
  wide = false,
  fullScreen = false,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  fullScreen?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const sheetIdRef = useRef<symbol>(Symbol("sheet"));
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const viewport = useViewportBox();

  function revealField(el: HTMLElement) {
    const body = panelRef.current?.querySelector<HTMLElement>(".sheet-body");
    if (!body || !body.contains(el)) return;
    const bodyRect = body.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    const top = body.scrollTop + rect.top - bodyRect.top - 10;
    const bottom = body.scrollTop + rect.bottom - bodyRect.top + 124 - body.clientHeight;
    const target = rect.top < bodyRect.top + 10 ? top : bottom > body.scrollTop ? bottom : null;
    if (target == null) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    body.scrollTo({ top: Math.max(0, target), behavior: calm ? "auto" : "smooth" });
  }

  useEffect(() => {
    const sheetId = sheetIdRef.current;
    pushSheet(sheetId);
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const candidato = fine
      ? panel?.querySelector<HTMLElement>(
          "input:not([type=hidden]):not([type=checkbox]), textarea, select",
        )
      : null;
    // só foca campo do topo; detalhe rolava pra longe do começo.
    const corpo = panel?.querySelector<HTMLElement>(".sheet-body");
    const first = candidato && corpo &&
      candidato.getBoundingClientRect().top - corpo.getBoundingClientRect().top <= 220
      ? candidato
      : null;
    (first ?? panel)?.focus({ preventScroll: true });

    const timers: ReturnType<typeof setTimeout>[] = [];
    if (first) timers.push(setTimeout(() => revealField(first), 60));
    function onFocusIn(e: FocusEvent) {
      const el = e.target as HTMLElement;
      if (!el.matches("input, textarea, select, [contenteditable]")) return;
      timers.push(setTimeout(() => revealField(el), 140));
      timers.push(setTimeout(() => revealField(el), 380));
    }
    panel?.addEventListener("focusin", onFocusIn);
    const vv = window.visualViewport;
    const onViewport = () => {
      const el = document.activeElement as HTMLElement | null;
      if (el && panel?.contains(el) && el.matches("input, textarea, select, [contenteditable]")) {
        revealField(el);
      }
    };
    vv?.addEventListener("resize", onViewport);

    function onKey(e: KeyboardEvent) {
      if (!isTopSheet(sheetId)) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(
          "button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex='-1'])",
        ),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusables.length === 0) return;
      const firstEl = focusables[0];
      const lastEl = focusables[focusables.length - 1];
      if (e.shiftKey && (document.activeElement === firstEl || document.activeElement === panel)) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    }
    document.addEventListener("keydown", onKey, true);
    const destravar = travarRolagem();
    return () => {
      timers.forEach(clearTimeout);
      panel?.removeEventListener("focusin", onFocusIn);
      vv?.removeEventListener("resize", onViewport);
      document.removeEventListener("keydown", onKey, true);
      popSheet(sheetId);
      destravar();
      previouslyFocused?.focus?.({ preventScroll: true });
    };
    // só na abertura: onClose novo não rouba o foco.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // portal no body: ancestral com transform viraria o bloco contenedor do fixed
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className={`sheet-wrap ${fullScreen ? "sheet-wrap-full" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={viewport ? { height: viewport.height, top: viewport.top, bottom: "auto" } : undefined}
    >
      <button type="button" tabIndex={-1} aria-hidden className="sheet-backdrop" onClick={onClose} />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`sheet-panel box-border min-w-0 max-w-full ${wide ? "sheet-panel-wide" : ""} ${fullScreen ? "sheet-panel-full" : ""}`}
      >
        <div className="sheet-grabber" aria-hidden />
        <div className="sheet-header mb-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className={`break-words leading-tight ${/\d/.test(title) ? "num text-[22px]" : "font-hand text-2xl"}`}><span className="marker">{title}</span></h2>
            {subtitle && (
              <p className="mt-1 break-words text-sm font-semibold text-[var(--muted)]">{subtitle}</p>
            )}
          </div>
          <button
            className="pressable flex min-h-11 shrink-0 items-center gap-1 border-[1.5px] border-[var(--pencil)] bg-[var(--surface)] px-3 text-[var(--muted)] shadow-[2px_2.5px_0_rgb(61_47_40/0.14)] [border-radius:225px_12px_255px_12px/12px_255px_12px_225px] hover:text-[var(--ink)]"
            onClick={onClose}
            aria-label="Fechar"
          >
            <X size={18} aria-hidden />
            <span className="font-hand text-lg leading-none">fechar</span>
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function ChoiceChips<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { id: T; label: string; icon?: React.ReactNode }[];
  value: T | null;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div className="flex max-w-full flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map((o) => {
        const active = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.id)}
            className="choice-chip inline-flex min-h-11 max-w-full items-center gap-1.5 break-words text-left !whitespace-normal leading-snug"
          >
            {active && <Check size={16} aria-hidden />}{o.icon}{/\d/.test(o.label) ? <span className="num">{o.label}</span> : o.label}
          </button>
        );
      })}
    </div>
  );
}
