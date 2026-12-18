import { G_SEQUENCE_TIMEOUT_MS, gSequenceStep } from "./shortcuts";
import type { RouteTab } from "./v20";

export { G_SEQUENCE_TIMEOUT_MS };

// digitando/com overlay só Ctrl/Cmd+K e Esc; AltGr vem como Ctrl+Alt

export interface ShortcutEventLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}

export interface ShortcutContext {
  typing?: boolean;
  overlayOpen?: boolean;
  gPendingAt?: number | null;
  now: number;
}

export type ShortcutAction =
  | { type: "capture" }
  | { type: "search" }
  | { type: "help" }
  | { type: "finance-entry" }
  | { type: "complete-task" }
  | { type: "navigate"; tab: RouteTab }
  | { type: "move-selection"; direction: 1 | -1 }
  | { type: "activate" }
  | { type: "close" }
  | { type: "g-pending" }
  | { type: "g-cancel" };

const G_NAV: readonly { key: string; tab: RouteTab; label: string }[] = [
  { key: "h", tab: "hoje", label: "Hoje" },
  { key: "t", tab: "tarefas", label: "Tarefas" },
  { key: "c", tab: "calendario", label: "Calendário" },
  { key: "a", tab: "habitos", label: "Hábitos" },
  { key: "u", tab: "humor", label: "Humor" },
  { key: "m", tab: "metas", label: "Metas" },
  { key: "p", tab: "projetos", label: "Projetos" },
  { key: "e", tab: "estudos", label: "Foco" },
  { key: "o", tab: "notas", label: "Notas" },
  { key: "f", tab: "financas", label: "Finanças" },
  { key: "s", tab: "ajustes", label: "Ajustes" },
];

export const G_ROUTES_V30: Readonly<Record<string, RouteTab>> =
  Object.fromEntries(G_NAV.map(({ key, tab }) => [key, tab]));

export type ShortcutGroup = "Ações" | "Navegação (g, depois a tecla)" | "Seleção";

export interface ShortcutInfo {
  keys: string;
  label: string;
  group: ShortcutGroup;
}

export const SHORTCUTS: readonly ShortcutInfo[] = [
  { keys: "n", label: "Adicionar", group: "Ações" },
  { keys: "/ · Ctrl/Cmd+K", label: "Buscar (acha tudo)", group: "Ações" },
  { keys: "l", label: "Lançar nas Finanças (foca o campo)", group: "Ações" },
  { keys: "x", label: "Concluir tarefa selecionada (ou a primeira de hoje)", group: "Ações" },
  { keys: "?", label: "Ajuda dos atalhos", group: "Ações" },
  { keys: "Esc", label: "Fechar", group: "Ações" },
  ...G_NAV.map(({ key, label }) => ({
    keys: `g ${key}`,
    label,
    group: "Navegação (g, depois a tecla)" as const,
  })),
  { keys: "j · k", label: "Mover a seleção (baixo/cima)", group: "Seleção" },
  { keys: "Enter", label: "Abrir ou concluir o selecionado", group: "Seleção" },
];

const MODIFIER_ONLY = new Set([
  "Shift", "Control", "Alt", "Meta", "AltGraph", "CapsLock",
  "Dead", "Process", "Unidentified",
]);

export function shortcutAction(
  event: ShortcutEventLike,
  context: ShortcutContext,
): ShortcutAction | null {
  const { key } = event;
  if (!key) return null;
  const ctrl = Boolean(event.ctrlKey);
  const meta = Boolean(event.metaKey);
  const alt = Boolean(event.altKey);
  const shift = Boolean(event.shiftKey);

  if (key === "Escape" && !ctrl && !meta && !alt) return { type: "close" };
  if (
    (ctrl || meta) && !alt && !shift &&
    key.length === 1 && key.toLowerCase() === "k"
  ) {
    return { type: "search" };
  }
  if (MODIFIER_ONLY.has(key)) return null;

  if (context.typing || context.overlayOpen) return null;

  const gPendingAt = context.gPendingAt ?? null;
  const plain = !ctrl && !meta && !alt;
  const altGrSymbol = ctrl && alt && !meta && (key === "?" || key === "/");
  if (!plain && !altGrSymbol) {
    const gAlive =
      gPendingAt != null && context.now - gPendingAt <= G_SEQUENCE_TIMEOUT_MS;
    return gAlive ? { type: "g-cancel" } : null;
  }

  const step = gSequenceStep(gPendingAt, key, context.now);
  if (step.pending) return { type: "g-pending" };
  if (step.consumed) {
    if (key === "Enter") return { type: "activate" };
    const tab = key.length === 1 ? G_ROUTES_V30[key.toLowerCase()] : undefined;
    return tab ? { type: "navigate", tab } : { type: "g-cancel" };
  }

  if (key === "Enter") return { type: "activate" };
  if (key === "/") return { type: "search" };
  if (key === "?") return { type: "help" };
  if (key.length !== 1) return null;
  switch (key.toLowerCase()) {
    case "n": return { type: "capture" };
    case "l": return { type: "finance-entry" };
    case "x": return { type: "complete-task" };
    case "j": return { type: "move-selection", direction: 1 };
    case "k": return { type: "move-selection", direction: -1 };
    default: return null;
  }
}
