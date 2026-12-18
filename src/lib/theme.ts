import { useEffect, useState } from "react";

export type ThemeChoice = "claro" | "escuro" | "auto";

export type FontScale = "normal" | "grande" | "maior";

export const THEME_STORAGE_KEY = "polenca-tema";
export const FONT_SCALE_STORAGE_KEY = "polenca-fonte";

export const THEME_EVENT = "polenca-tema";

export interface ThemeState {
  choice: ThemeChoice;
  resolved: "claro" | "escuro";
  dark: boolean;
}

export function parseThemeChoice(raw: string | null | undefined): ThemeChoice {
  return raw === "claro" || raw === "escuro" || raw === "auto" ? raw : "claro";
}

export function parseFontScale(raw: string | null | undefined): FontScale {
  return raw === "grande" || raw === "maior" ? raw : "normal";
}

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
  }
}

export function themeChoice(): ThemeChoice {
  return parseThemeChoice(readStored(THEME_STORAGE_KEY));
}

export function fontScaleChoice(): FontScale {
  return parseFontScale(readStored(FONT_SCALE_STORAGE_KEY));
}

function systemPrefersDark(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

export function resolvedTheme(
  choice: ThemeChoice,
  prefersDark: boolean = systemPrefersDark(),
): "claro" | "escuro" {
  if (choice !== "auto") return choice;
  return prefersDark ? "escuro" : "claro";
}

export function themeState(choice: ThemeChoice = themeChoice()): ThemeState {
  const resolved = resolvedTheme(choice);
  return { choice, resolved, dark: resolved === "escuro" };
}

function announceTheme(choice: ThemeChoice) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<ThemeState>(THEME_EVENT, { detail: themeState(choice) }),
  );
}

// aceita o detalhe novo ({choice, resolved, dark}) e o antigo (só a escolha)
export function onThemeChange(
  listener: (state: ThemeState) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<unknown>).detail;
    if (typeof detail === "string") listener(themeState(parseThemeChoice(detail)));
    else if (detail && typeof detail === "object" && "choice" in detail) {
      listener(themeState(parseThemeChoice(String(detail.choice))));
    } else listener(themeState());
  };
  window.addEventListener(THEME_EVENT, handler);
  ensureSystemThemeWatcher();
  return () => window.removeEventListener(THEME_EVENT, handler);
}

export function useThemeState(): ThemeState {
  const [state, setState] = useState<ThemeState>(() => themeState("claro"));
  useEffect(() => {
    setState(themeState());
    paintTheme(themeChoice());
    return onThemeChange(setState);
  }, []);
  return state;
}

function paintTheme(choice: ThemeChoice) {
  const dark = resolvedTheme(choice) === "escuro";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document
    .querySelectorAll?.('meta[name="theme-color"]')
    .forEach((meta) => meta.setAttribute("content", dark ? "#1e1714" : "#fdf6e9"));
}

// toque rápido em outro tema no meio do espalhar: só o último pedido
// pinta — o swap atrasado do anterior não pode voltar por cima
let themeSeq = 0;

let watchingSystem = false;

export function ensureSystemThemeWatcher() {
  if (watchingSystem || typeof window === "undefined") return;
  if (typeof window.matchMedia !== "function") return;
  watchingSystem = true;
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      const choice = themeChoice();
      if (choice !== "auto") return;
      themeSeq += 1;
      paintTheme(choice);
      announceTheme(choice);
    });
}

export type ThemeOrigin = { x: number; y: number };

export function originFromElement(el: Element): ThemeOrigin {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export function spreadRadius(
  origin: ThemeOrigin,
  width: number,
  height: number,
): number {
  return Math.hypot(
    Math.max(origin.x, width - origin.x),
    Math.max(origin.y, height - origin.y),
  );
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

const SPREAD_MS = 550;
let spreadingSeq = 0;

function spreadFallback(
  origin: ThemeOrigin,
  dark: boolean,
  seq: number,
  swap: () => void,
) {
  spreadingSeq = seq;
  const veil = document.createElement("div");
  veil.className = "tema-espalha";
  veil.style.background = dark ? "#1e1714" : "#fdf6e9";
  const radius = spreadRadius(origin, window.innerWidth, window.innerHeight);
  veil.style.clipPath = `circle(0px at ${origin.x}px ${origin.y}px)`;
  document.body.appendChild(veil);
  requestAnimationFrame(() => {
    veil.style.clipPath = `circle(${radius}px at ${origin.x}px ${origin.y}px)`;
  });
  window.setTimeout(() => {
    if (seq !== themeSeq) {
      veil.remove();
      // sem liberar, nenhum espalhar futuro acontecia até recarregar
      if (spreadingSeq === seq) spreadingSeq = 0;
      return;
    }
    swap();
    veil.style.opacity = "0";
    window.setTimeout(() => {
      veil.remove();
      if (spreadingSeq === seq) spreadingSeq = 0;
    }, 200);
  }, SPREAD_MS);
}

export function applyTheme(choice: ThemeChoice, origin?: ThemeOrigin) {
  const seq = ++themeSeq;
  store(THEME_STORAGE_KEY, choice);
  ensureSystemThemeWatcher();
  const swap = () => {
    if (seq === themeSeq) paintTheme(choice);
  };

  const next = resolvedTheme(choice);
  const current =
    document.documentElement.dataset.theme === "dark" ? "escuro" : "claro";
  if (!origin || spreadingSeq !== 0 || next === current || prefersReducedMotion()) {
    swap();
    announceTheme(choice);
    return;
  }
  announceTheme(choice);

  const doc = document as Document & {
    startViewTransition?: (update: () => void) => {
      ready: Promise<void>;
      finished: Promise<void>;
    };
  };
  if (typeof doc.startViewTransition !== "function") {
    spreadFallback(origin, next === "escuro", seq, swap);
    return;
  }

  spreadingSeq = seq;
  const radius = spreadRadius(origin, window.innerWidth, window.innerHeight);
  let transition: ReturnType<NonNullable<typeof doc.startViewTransition>>;
  try {
    transition = doc.startViewTransition(swap);
  } catch {
    spreadingSeq = 0;
    swap();
    return;
  }
  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${origin.x}px ${origin.y}px)`,
            `circle(${radius}px at ${origin.x}px ${origin.y}px)`,
          ],
        },
        {
          duration: SPREAD_MS,
          easing: "cubic-bezier(0.32, 0.72, 0, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => {
    });
  transition.finished
    .catch(() => {})
    .finally(() => {
      if (spreadingSeq === seq) spreadingSeq = 0;
    });
}

export function applyFontScale(scale: FontScale) {
  document.documentElement.dataset.fontScale = scale;
  store(FONT_SCALE_STORAGE_KEY, scale);
  window.dispatchEvent(new CustomEvent("polenca-fonte", { detail: scale }));
}
