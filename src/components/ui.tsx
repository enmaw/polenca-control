"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { duracaoGiro, valorNoGiro } from "../lib/numero-girando";
import { CaretDown, Check, More, Sparkle } from "./icons";
import { addDays, parseDate, todayStr } from "@/lib/dates";
import { friendlyDate } from "@/lib/date-input";
import { MonthCalendar } from "./MonthCalendar";
import { EmptyState, type Accent, type AppIcon } from "./icons";

export type AppTab = "hoje" | "projetos" | "tarefas" | "calendario" | "habitos" | "humor" | "estudos" | "notas" | "financas" | "metas" | "ajustes";
export type Navigate = (tab: AppTab, itemId?: string) => void;

export function writtenDate(iso: string, today = todayStr()): string {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return "";
  const dayMonth = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" })
    .format(parseDate(iso.slice(0, 10)))
    .toLocaleLowerCase("pt-BR");
  return iso.slice(0, 4) === today.slice(0, 4) ? dayMonth : `${dayMonth} de ${iso.slice(0, 4)}`;
}

export function numericDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return "";
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

export function SectionTitle({
  children,
  action,
  icon: Icon,
  accent = "pink",
}: {
  children: ReactNode;
  action?: ReactNode;
  icon?: AppIcon;
  accent?: Accent;
}) {
  const comNumero = typeof children === "string" && /\d/.test(children);
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="section-hand group flex min-w-0 items-center gap-2">
        {Icon && <Icon size={20} className="shrink-0 transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110" style={{ color: `var(--${accent})` }} aria-hidden />}
        <span className={`marker truncate ${comNumero ? "num text-[19px]" : ""}`}>{children}</span>
      </h2>
      {action && <span className="shrink-0">{action}</span>}
    </div>
  );
}

export function Empty({
  text, hint, icon = Sparkle, accent = "pink", actionLabel, onAction,
}: {
  text: string; icon?: AppIcon; accent?: Accent;
  hint?: string;
  actionLabel?: string; onAction?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 py-2">
      <span className="min-w-0 flex-1 basis-52">
        <EmptyState icon={icon} accent={accent} text={text} />
        {hint && <span className="mt-1 block pl-[3.65rem] text-sm font-semibold leading-snug text-[var(--muted)]">{hint}</span>}
      </span>
      {actionLabel && onAction && (
        <button type="button" className="btn min-h-11 w-full shrink-0 px-4 text-sm sm:ml-auto sm:w-auto" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ProgressBar({ ratio, color = "var(--viz-1)", label }: {
  ratio: number;
  color?: string;
  label: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
  return (
    <div
      className="h-3 w-full overflow-hidden border-[1.5px] border-[var(--pencil)] bg-[var(--surface)]"
      style={{ borderRadius: "225px 10px 255px 10px / 10px 255px 10px 225px" }}
      role="progressbar"
      aria-label={label}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="progress-fill h-full" style={{ width: `${pct}%`, backgroundColor: color, borderRadius: "225px 10px 255px 10px / 10px 255px 10px 225px" }} />
    </div>
  );
}

// nasce no valor certo; leitor de tela ouve só o final.
export function NumeroGirando({ valor, formatar, className = "" }: {
  valor: number;
  formatar?: (n: number) => string;
  className?: string;
}) {
  const fmt = formatar ?? ((n: number) => Math.round(n).toLocaleString("pt-BR"));
  const [mostrado, setMostrado] = useState(valor);
  const atual = useRef(valor);

  useEffect(() => {
    const de = atual.current;
    const direto =
      de === valor ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (direto) {
      atual.current = valor;
      setMostrado(valor);
      return;
    }
    const duracao = duracaoGiro(de, valor);
    let raf = 0;
    let inicio: number | null = null;
    const passo = (agora: number) => {
      if (inicio === null) inicio = agora;
      const progresso = Math.min(1, (agora - inicio) / duracao);
      const v = valorNoGiro(de, valor, progresso);
      atual.current = v;
      setMostrado(v);
      if (progresso < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    // rAF atrasado não deixa número errado esperando.
    const pouso = setTimeout(() => {
      cancelAnimationFrame(raf);
      atual.current = valor;
      setMostrado(valor);
    }, duracao + 60);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(pouso);
    };
  }, [valor]);

  return (
    <span className={`num ${className}`} role="img" aria-label={fmt(valor)}>
      <span aria-hidden>{fmt(mostrado)}</span>
    </span>
  );
}

export function PageHeader({
  title, subtitle, actionLabel, onAction,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="mb-1 flex flex-wrap items-end justify-between gap-2 px-0.5">
      <div className="min-w-0">
        <h1 className="font-hand text-[1.7rem] leading-tight"><span className="marker">{title}</span></h1>
        {subtitle && <p className="mt-1.5 max-w-prose text-sm font-semibold leading-snug text-[var(--muted)]">{subtitle}</p>}
      </div>
      {actionLabel && onAction && (
        <button className="btn min-h-11 w-full shrink-0 text-sm sm:w-auto" onClick={onAction}>{actionLabel}</button>
      )}
    </div>
  );
}

function useRolarAoAbrir(aberto: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const antes = useRef(aberto);
  useEffect(() => {
    const abriu = aberto && !antes.current;
    antes.current = aberto;
    if (!abriu) return;
    const id = requestAnimationFrame(() => {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      ref.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    });
    return () => cancelAnimationFrame(id);
  }, [aberto]);
  return ref;
}

// fechar devolve o foco pra quem abriu (marcarVolta antes).
export function useFocoDeVolta(aberto: boolean) {
  const botaoRef = useRef<HTMLButtonElement>(null);
  const voltarRef = useRef(false);
  useEffect(() => {
    if (!aberto && voltarRef.current) {
      voltarRef.current = false;
      botaoRef.current?.focus({ preventScroll: true });
    }
  }, [aberto]);
  return { botaoRef, marcarVolta: () => { voltarRef.current = true; } };
}

export function Collapsible({
  title, hint, children, defaultOpen = false,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const abertoRef = useRolarAoAbrir(open);
  return (
    <section aria-label={title}>
      <button
        className="card flex min-h-11 w-full items-center justify-between gap-2 !py-3 text-left"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="min-w-0">
          <span className="section-hand block break-words"><span className="marker">{title}</span></span>
          {hint && !open && <span className="mt-0.5 block break-words text-sm leading-snug text-[var(--muted)]">{hint}</span>}
        </span>
        <span className="ver-mais shrink-0 px-1" aria-hidden>{open ? "ver menos" : "ver mais"}</span>
      </button>
      {open && <div ref={abertoRef} className="animate-rise mt-4 space-y-4">{children}</div>}
    </section>
  );
}

// texto sempre "ver mais"/"ver menos"; label antigo é ignorado.
export function VerMais({
  ariaLabel,
  hint,
  label,
  defaultOpen = false,
  children,
}: {
  ariaLabel?: string;
  hint?: string;
  defaultOpen?: boolean;
  children: ReactNode;
  /** @deprecated: o texto é sempre "ver mais"/"ver menos". */
  label?: string;
  /** @deprecated: idem. */
  openLabel?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const abertoRef = useRolarAoAbrir(open);
  return (
    <div>
      <span className="flex flex-wrap items-center gap-x-2">
        <button
          type="button"
          className="ver-mais min-h-11 px-1"
          aria-expanded={open}
          aria-label={ariaLabel ? `${open ? "ver menos" : "ver mais"}: ${ariaLabel}` : undefined}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "ver menos" : "ver mais"}
        </button>
        {(hint ?? label) && !open && (
          <span className="min-w-0 break-words text-sm leading-snug text-[var(--muted)]">{hint ?? label}</span>
        )}
      </span>
      {open && <div ref={abertoRef} className="animate-rise mt-3">{children}</div>}
    </div>
  );
}

// Escape fecha só o de cima; ouvinte em capture na window.
const popoversAbertos: symbol[] = [];
function useEscapeDoPopover(aberto: boolean, fechar: () => void) {
  const idRef = useRef<symbol>(Symbol("popover"));
  const fecharRef = useRef(fechar);
  fecharRef.current = fechar;
  useEffect(() => {
    if (!aberto) return;
    const id = idRef.current;
    popoversAbertos.push(id);
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || popoversAbertos[popoversAbertos.length - 1] !== id) return;
      e.preventDefault();
      e.stopPropagation();
      fecharRef.current();
    };
    window.addEventListener("keydown", tecla, true);
    return () => {
      window.removeEventListener("keydown", tecla, true);
      const i = popoversAbertos.indexOf(id);
      if (i >= 0) popoversAbertos.splice(i, 1);
    };
  }, [aberto]);
}

export interface MenuContextoItem {
  label: string;
  icon: AppIcon;
  ariaLabel?: string;
  danger?: boolean;
  disabled?: boolean;
  pressed?: boolean;
  onClick: () => void;
}

export function MenuContexto({
  label,
  titulo,
  items,
}: {
  label: string;
  titulo: string;
  items: MenuContextoItem[];
}) {
  const [pos, setPos] = useState<{ left: number; top: number; width: number; maxHeight: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const open = pos != null;

  function fechar(refocus = false) {
    setPos(null);
    if (refocus) triggerRef.current?.focus({ preventScroll: true });
  }

  useEscapeDoPopover(open, () => fechar(true));

  function abrir(foco: "first" | "last" | null) {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    // menu não nasce atrás do teclado (iOS não encolhe innerHeight).
    const vv = window.visualViewport;
    const viewTop = vv?.offsetTop ?? 0;
    const viewLeft = vv?.offsetLeft ?? 0;
    const viewWidth = vv?.width ?? window.innerWidth;
    const viewHeight = vv?.height ?? window.innerHeight;
    const width = Math.min(232, viewWidth - 20);
    const altura = Math.min(viewHeight - 20, items.length * 40 + 46);
    const left = Math.max(viewLeft + 10, Math.min(rect.right - width, viewLeft + viewWidth - width - 10));
    const abaixo = rect.bottom + 5;
    const acima = rect.top - altura - 5;
    const top = abaixo + altura <= viewTop + viewHeight - 10
      ? abaixo
      : acima >= viewTop + 10
        ? acima
        : Math.max(viewTop + 10, viewTop + viewHeight - altura - 10);
    setPos({ left, top, width, maxHeight: viewHeight - 20 });
    if (foco) {
      requestAnimationFrame(() => {
        const alvo = foco === "last"
          ? [...itemRefs.current].reverse().find((el) => el && !el.disabled)
          : itemRefs.current.find((el) => el && !el.disabled);
        alvo?.focus({ preventScroll: true });
        alvo?.scrollIntoView({ block: "nearest", behavior: "instant" });
      });
    }
  }

  useEffect(() => {
    if (!open) return;
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node;
      if (!panelRef.current?.contains(alvo) && !triggerRef.current?.contains(alvo)) fechar();
    };
    const rolou = (e: Event) => {
      if (e.target instanceof Node && panelRef.current?.contains(e.target)) return;
      fechar();
    };
    document.addEventListener("pointerdown", fora);
    window.addEventListener("resize", rolou);
    window.addEventListener("scroll", rolou, true);
    return () => {
      document.removeEventListener("pointerdown", fora);
      window.removeEventListener("resize", rolou);
      window.removeEventListener("scroll", rolou, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function moverFoco(key: string) {
    const els = itemRefs.current.filter((el): el is HTMLButtonElement => !!el && !el.disabled);
    if (els.length === 0) return;
    const atual = els.indexOf(document.activeElement as HTMLButtonElement);
    const proximo = key === "Home" ? 0
      : key === "End" ? els.length - 1
      : key === "ArrowDown" ? (atual + 1) % els.length
      : (atual - 1 + els.length) % els.length;
    els[proximo]?.focus({ preventScroll: true });
    els[proximo]?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="btn-ghost flex min-h-11 min-w-11 shrink-0 items-center justify-center px-2"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title="Mais ações"
        onClick={(e) => {
          e.stopPropagation();
          if (open) fechar();
          else abrir(null);
        }}
        onKeyDown={(e) => {
          if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
            e.preventDefault();
            e.stopPropagation();
            abrir(e.key === "ArrowUp" || e.key === "End" ? "last" : "first");
          }
        }}
      >
        <More size={19} aria-hidden />
      </button>
      {pos && typeof document !== "undefined" && createPortal(
        <>
          <button
            type="button"
            tabIndex={-1}
            aria-hidden
            className="fixed inset-0 z-[70] cursor-default bg-transparent"
            onClick={() => fechar()}
          />
          <div
            ref={panelRef}
            role="menu"
            aria-label={label}
            className="menu-contexto fixed z-[71] p-1.5"
            style={{ left: pos.left, top: pos.top, width: pos.width, maxHeight: pos.maxHeight }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
                e.preventDefault();
                moverFoco(e.key);
              } else if (e.key === "Tab") {
                fechar();
              }
            }}
          >
            <p className="menu-contexto-titulo truncate px-2.5 pb-1 pt-0.5" aria-hidden>
              <span className="marker">{titulo}</span>
            </p>
            <div className="overflow-y-auto" style={{ maxHeight: Math.max(80, pos.maxHeight - 44) }}>
              {items.map((item, i) => (
                <button
                  key={`${item.label}-${i}`}
                  ref={(el) => { itemRefs.current[i] = el; }}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  aria-label={item.ariaLabel ?? item.label}
                  aria-pressed={item.pressed}
                  onClick={() => {
                    fechar(true);
                    item.onClick();
                  }}
                  className={`menu-contexto-item flex min-h-10 w-full items-center gap-2 overflow-hidden px-2.5 py-2 text-left text-sm font-semibold leading-tight ${
                    item.danger
                      ? "menu-contexto-item-danger border-t border-dashed border-[var(--pencil)] text-[var(--rose)]"
                      : "text-[var(--ink)]"
                  } ${item.disabled ? "cursor-default opacity-55" : ""}`}
                >
                  <item.icon size={16} aria-hidden className="shrink-0 text-[var(--muted)]" />
                  <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}

export function SubTabs({
  tabs, value, onChange, label,
}: {
  tabs: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
  label?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  function move(from: number, key: string) {
    const last = tabs.length - 1;
    const next = key === "Home" ? 0
      : key === "End" ? last
      : key === "ArrowRight" || key === "ArrowDown" ? (from + 1) % tabs.length
      : key === "ArrowLeft" || key === "ArrowUp" ? (from - 1 + tabs.length) % tabs.length
      : null;
    if (next == null) return;
    onChange(tabs[next].id);
    requestAnimationFrame(() => refs.current[next]?.focus());
  }
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex flex-wrap gap-1.5 px-0.5 py-0.5"
    >
      {tabs.map((t, i) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => {
              if (["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(e.key)) {
                e.preventDefault();
                move(i, e.key);
              }
            }}
            className="subtab min-h-11 break-words text-center !whitespace-normal leading-tight"
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export function ToggleNote({ on, label, onToggle, disabled = false }: {
  on: boolean; label: string; onToggle: () => void; disabled?: boolean;
}) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label}
      disabled={disabled} onClick={onToggle} className="toggle-note pressable min-h-11">
      <span className="toggle-state" aria-hidden>{on ? "ligado" : "desligado"}</span>
      <span className="toggle-track" aria-hidden>
        <span className="toggle-knob">{on && <Check size={15} aria-hidden />}</span>
      </span>
    </button>
  );
}

export function Field({ label, hint, hintTone = "muted", children, className = "" }: { label: string; hint?: string; hintTone?: "muted" | "rose"; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && (
        <span className="field-hint block leading-snug"
          style={hintTone === "rose" ? { color: "var(--rose)" } : undefined}>
          {hint}
        </span>
      )}
    </label>
  );
}

function maskTime(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  return digits.length <= 2 ? digits : `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

export function DateField({ label, value, onChange, required = false, className = "", min, max, shortcut }: {
  label: string; value: string; onChange: (iso: string) => void; required?: boolean; className?: string;
  min?: string; max?: string;
  shortcut?: "ontem" | "amanha";
}) {
  const today = todayStr();
  const [open, setOpen] = useState(false);
  const outroDiaRef = useRef<HTMLButtonElement>(null);
  const calendarioRef = useRolarAoAbrir(open);
  useEscapeDoPopover(open, () => {
    setOpen(false);
    outroDiaRef.current?.focus({ preventScroll: true });
  });
  const outOfRange = (iso: string) => Boolean((min && iso < min) || (max && iso > max));
  const past = Boolean(max && max <= today);
  const shortcutKind = shortcut ?? (past ? "ontem" : "amanha");
  const shortcutIso = shortcutKind === "ontem" ? addDays(today, -1) : addDays(today, 1);
  const shortcutLabel = shortcutKind === "ontem" ? "Ontem" : "Amanhã";
  const pick = (iso: string) => {
    if (outOfRange(iso)) return;
    onChange(iso); setOpen(false);
  };
  const display = value ? friendlyDate(value, today) : required ? "escolher a data" : "sem data";
  const labelId = useId();
  return (
    <div className={`block ${className}`} role="group" aria-labelledby={labelId}>
      <span id={labelId} className="field-label">{label}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="marker break-words font-hand text-lg leading-tight" role="status" aria-label={`${label}: ${display}`}>
          {display}
        </span>
        {value !== today && !outOfRange(today) && (
          <button type="button" className="choice-chip min-h-11 px-3" onClick={() => pick(today)}>Hoje</button>
        )}
        {value !== shortcutIso && !outOfRange(shortcutIso) && (
          <button type="button" className="choice-chip min-h-11 px-3" onClick={() => pick(shortcutIso)}>{shortcutLabel}</button>
        )}
        <button ref={outroDiaRef} type="button" className="btn-ghost min-h-11 px-3 text-sm"
          aria-expanded={open} aria-haspopup="dialog"
          onClick={() => setOpen((v) => !v)}>
          Outro dia
          <CaretDown size={15} aria-hidden className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </button>
        {!required && value && (
          <button type="button" className="btn-ghost min-h-11 px-2.5 text-sm"
            onClick={() => { onChange(""); setOpen(false); }}>
            sem data
          </button>
        )}
      </div>
      {open && (
        <div
          ref={calendarioRef}
          className="animate-rise item mt-2 max-w-full p-2"
          role="dialog"
          aria-label={`Escolher ${label.toLowerCase()} no calendário`}
          onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
        >
          <MonthCalendar
            value={value || undefined}
            today={today}
            min={min}
            max={max}
            onPick={pick}
            ariaLabel={`Calendário para escolher ${label.toLowerCase()}`}
          />
          <p className="px-1.5 pb-1 pt-2 text-[13px] font-semibold leading-snug text-[var(--muted)]">
            Toque no dia para escolher. Use as setas para ver outro mês.
          </p>
        </div>
      )}
    </div>
  );
}

export function TimeField({ label, value, onChange, className = "", inline = false }: {
  label: string; value: string; onChange: (time: string) => void; className?: string;
  inline?: boolean;
}) {
  const [text, setText] = useState(value);
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) { setLastValue(value); setText(value); }
  const valid = /^([01]\d|2[0-3]):[0-5]\d$/.test(text);
  const invalid = text.length === 5 && !valid;
  const campo = (
    <input className={`input min-h-11 ${inline ? "w-28 text-center" : ""}`} inputMode="numeric" autoComplete="off" placeholder="hh:mm"
      value={text} aria-invalid={invalid || undefined}
      onChange={(e) => { const t = maskTime(e.target.value); setText(t); if (/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) onChange(t); else if (t === "") onChange(""); }}
      onBlur={() => setText(value)} />
  );
  if (inline) {
    return (
      <label className={`flex min-h-14 items-center gap-3 px-4 py-3 sm:px-5 ${className}`}>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold leading-snug">{label}</span>
          {invalid && (
            <span className="mt-0.5 block text-[13px] font-semibold leading-snug text-[var(--rose)]">
              Hora inválida — use 24h, ex.: 15:30.
            </span>
          )}
        </span>
        <span className="ml-auto shrink-0">{campo}</span>
      </label>
    );
  }
  return (
    <Field label={label} className={className} hintTone="rose" hint={invalid ? "Hora inválida — use 24h, ex.: 15:30." : undefined}>
      {campo}
    </Field>
  );
}

export function nextOptionIndex(
  current: number,
  key: string,
  count: number,
): number | null {
  if (count <= 0) return null;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === "ArrowDown") return current < 0 ? 0 : (current + 1) % count;
  if (key === "ArrowUp") return current < 0 ? count - 1 : (current - 1 + count) % count;
  return null;
}

export function NotebookSelect({
  value,
  onChange,
  options,
  label,
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [listMaxHeight, setListMaxHeight] = useState<number | undefined>(undefined);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const listId = useId();
  const current = options.find((o) => o.value === value);
  const currentIndex = options.findIndex((o) => o.value === value);

  function focusOption(index: number) {
    requestAnimationFrame(() => {
      const el = optionRefs.current[index];
      const list = listRef.current;
      el?.focus({ preventScroll: true });
      if (el && list) {
        if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop;
        else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight) {
          list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight;
        }
      }
    });
  }

  function openList(focusIndex: number) {
    const trigger = triggerRef.current;
    const rect = trigger?.getBoundingClientRect();
    if (trigger && rect) {
      const folhaEl = trigger.closest<HTMLElement>(".sheet-body");
      const folha = folhaEl?.getBoundingClientRect();
      const vv = window.visualViewport;
      const limiteBaixo = folha?.bottom ?? (vv ? vv.offsetTop + vv.height : window.innerHeight);
      const limiteCima = folha?.top ?? (vv?.offsetTop ?? 0);
      const needed = Math.min(256, options.length * 40 + 12);
      let below = limiteBaixo - rect.bottom;
      let above = rect.top - limiteCima;
      let up = below < needed + 6 && above > below;
      if (!up && below < needed + 6) {
        const falta = needed + 6 - below;
        if (folhaEl) folhaEl.scrollBy({ top: falta, behavior: "instant" });
        else window.scrollBy({ top: falta, behavior: "instant" });
        const rect2 = trigger.getBoundingClientRect();
        below = limiteBaixo - rect2.bottom;
        above = rect2.top - limiteCima;
        up = below < needed + 6 && above > below;
      }
      setOpenUp(up);
      setListMaxHeight(Math.max(96, Math.min(needed, (up ? above : below) - 6)));
    }
    setOpen(true);
    if (focusIndex >= 0) focusOption(focusIndex);
  }

  function closeList(refocus = false) {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }

  function pick(v: string) {
    onChange(v);
    closeList(true);
  }

  useEscapeDoPopover(open, () => closeList(true));
  // tocar fora fecha; blur sozinho não basta no iOS.
  useEffect(() => {
    if (!open) return;
    const fora = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`} onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <button
        ref={triggerRef}
        type="button"
        className="input flex items-center justify-between gap-2 text-left"
        aria-label={`${label}: ${current?.label ?? value}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => (open ? closeList() : openList(currentIndex))}
        onKeyDown={(e) => {
          if (e.key === "Escape" && open) {
            e.stopPropagation();
            closeList(true);
            return;
          }
          const next = nextOptionIndex(currentIndex, e.key, options.length);
          if (next != null && e.key !== "Home" && e.key !== "End") {
            e.preventDefault();
            openList(next);
          }
        }}
      >
        <span className="min-w-0 truncate">{current?.label ?? value}</span>
        <CaretDown size={18} aria-hidden className={`shrink-0 text-[var(--muted)] transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={label}
          style={{ maxHeight: listMaxHeight }}
          className={`menu-contexto animate-rise absolute inset-x-0 z-40 max-h-64 overflow-y-auto p-1.5 ${openUp ? "bottom-full mb-1.5" : "top-full mt-1.5"}`}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              closeList(true);
              return;
            }
            if (e.key === "Tab") {
              setOpen(false);
              return;
            }
            const focused = optionRefs.current.findIndex(
              (el) => el === document.activeElement,
            );
            const next = nextOptionIndex(focused, e.key, options.length);
            if (next != null) {
              e.preventDefault();
              focusOption(next);
              return;
            }
            if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
              const letter = e.key.toLocaleLowerCase("pt-BR");
              const start = focused + 1;
              const order = [...options.keys()].map(
                (i) => (start + i) % options.length,
              );
              const hit = order.find((i) =>
                options[i].label.toLocaleLowerCase("pt-BR").startsWith(letter),
              );
              if (hit != null) focusOption(hit);
            }
          }}
        >
          {options.map((o, i) => {
            const active = o.value === value;
            return (
              <button
                key={o.value}
                ref={(el) => { optionRefs.current[i] = el; }}
                type="button"
                role="option"
                aria-selected={active}
                tabIndex={-1}
                onClick={() => pick(o.value)}
                className={`menu-contexto-item flex min-h-10 w-full items-center gap-2 px-2.5 py-1.5 text-left text-sm leading-tight ${active ? "bg-[var(--btn-bg)] font-bold" : ""}`}
              >
                {active ? <Check size={15} aria-hidden className="shrink-0" /> : <span className="w-[15px] shrink-0" aria-hidden />}
                <span className="min-w-0">{o.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
