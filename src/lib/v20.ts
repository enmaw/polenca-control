import type { Modules } from "./types";
import type { CaptureResult } from "./parser";

export type RouteTab = "hoje"|"tarefas"|"calendario"|"habitos"|"humor"|"metas"|"projetos"|"estudos"|"notas"|"financas"|"ajustes";
export const ROUTE_TABS: RouteTab[] = ["hoje","tarefas","calendario","habitos","humor","metas","projetos","estudos","notas","financas","ajustes"];

const PUBLIC_SLUG: Partial<Record<RouteTab, string>> = { estudos: "foco" };
const SLUG_ALIAS: Record<string, RouteTab> = { foco: "estudos", estudos: "estudos" };

export const slugDaAba = (tab: RouteTab): string => PUBLIC_SLUG[tab] ?? tab;
export const PUBLIC_SLUGS: string[] = ROUTE_TABS.map(slugDaAba);

function abaDoSlug(slug: string): RouteTab | null {
  // "/constructor" nao e aba: chave herdada do prototipo nao conta
  if (Object.hasOwn(SLUG_ALIAS, slug)) return SLUG_ALIAS[slug];
  return (ROUTE_TABS as string[]).includes(slug) ? (slug as RouteTab) : null;
}

export function buildPath(tab: RouteTab, itemId?: string | null): string {
  const slug = slugDaAba(tab);
  return itemId ? `/${slug}/${encodeURIComponent(itemId)}` : `/${slug}`;
}

export function parsePath(pathname: string): { tab: RouteTab; itemId: string | null } {
  const clean = pathname.replace(/^\/+/, "").replace(/\/+$/, "");
  if (!clean || clean === "login") return { tab: "hoje", itemId: null };
  const [slug, ...rest] = clean.split("/");
  const tab = abaDoSlug(slug);
  if (!tab) return { tab: "hoje", itemId: null };
  let itemId: string | null = null;
  if (rest.length) {
    try {
      itemId = decodeURIComponent(rest.join("/"));
    } catch {
      itemId = null; // link com % quebrado: abre a aba, sem item
    }
  }
  return { tab, itemId: itemId || null };
}

export function isRotaApp(pathname: string): boolean {
  const clean = pathname.replace(/^\/+/, "").replace(/\/+$/, "");
  if (!clean) return true;
  const [slug] = clean.split("/");
  return slug === "widget" || slug === "login" || abaDoSlug(slug) !== null;
}

export function isWidgetPath(pathname: string): boolean {
  return /^\/widget\/?$/.test(pathname);
}

export function canonicalPath(pathname: string, search = ""): string | null {
  if (isWidgetPath(pathname)) {
    return pathname === "/widget" ? null : `/widget${search}`;
  }
  const r = parsePath(pathname);
  const base = buildPath(r.tab, r.itemId);
  if (pathname === base) return null;
  if (!isRotaApp(pathname)) return null;
  return pathComVista(base + search, vistaDaUrl(pathname, search));
}

export const VISTAS: Partial<Record<RouteTab, readonly string[]>> = {
  calendario: ["mes", "semana", "agenda"],
  financas: ["geral", "contas-cartoes", "graficos"],
  tarefas: ["lista", "kanban", "casa"],
  ajustes: ["conta", "preferencias", "notificacoes", "areas", "aparencia", "seudia", "instalar"],
};

export function vistaDaUrl(pathname: string, search: string): string | null {
  const { tab } = parsePath(pathname);
  const vista = new URLSearchParams(search).get("vista");
  return vista && VISTAS[tab]?.includes(vista) ? vista : null;
}

export function pathComVista(path: string, vista: string | null): string {
  const [base, query = ""] = path.split("?");
  const { tab } = parsePath(base);
  const params = new URLSearchParams(query);
  if (vista && VISTAS[tab]?.includes(vista)) params.set("vista", vista);
  else params.delete("vista");
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

/** Hash antigo → rota limpa. Hash de auth/âncora não é mexido. */
export function rotaLimpaDoHash(hash: string, search = ""): string | null {
  const m = /^#\/?([a-z]+)(\/[^?]*)?(\?.*)?$/.exec(hash);
  if (!m) return null;
  const [, slug, resto = "", queryHash = ""] = m;
  const params = new URLSearchParams(search);
  for (const [k, v] of new URLSearchParams(queryHash.slice(1))) params.set(k, v);
  const qs = params.toString();
  if (slug === "widget" && !resto.replace(/\//g, "")) {
    return `/widget${qs ? `?${qs}` : ""}`;
  }
  const tab = abaDoSlug(slug);
  if (!tab) return null;
  const itemBruto = resto.replace(/^\//, "").replace(/\/+$/, "");
  let itemId: string | null = null;
  if (itemBruto) {
    try { itemId = decodeURIComponent(itemBruto); } catch { itemId = null; }
  }
  const base = buildPath(tab, itemId);
  return pathComVista(qs ? `${base}?${qs}` : base, vistaDaUrl(base, qs));
}

export function tabModuleEnabled(tab: RouteTab, m: Modules): boolean {
  switch (tab) {
    case "financas": return m.financas;
    case "projetos": return m.projetos;
    case "notas": return m.notas;
    case "calendario": return m.calendario;
    case "humor": return m.humor;
    case "estudos": return m.estudos;
    default: return true;
  }
}

export function captureModuleEnabled(c: CaptureResult, m: Modules): boolean {
  switch (c.kind) {
    case "gasto": case "entrada": case "conta-fixa": case "lancamentos": case "pagar-conta":
      return m.financas;
    case "nota": return m.notas;
    case "projeto": return m.projetos;
    case "evento": return m.calendario;
    case "humor": case "sono": return m.humor;
    case "tarefa": return c.list === "geral" || m.casa;
    default: return true;
  }
}
export function captureBlockedLabel(c: CaptureResult): string {
  switch (c.kind) {
    case "gasto": case "entrada": case "conta-fixa": case "lancamentos": case "pagar-conta": return "Finanças desligada em Ajustes → Áreas do app";
    case "nota": return "Notas desligadas em Ajustes → Áreas do app";
    case "projeto": return "Projetos desligados em Ajustes → Áreas do app";
    case "evento": return "Calendário desligado em Ajustes → Áreas do app";
    case "humor": case "sono": return "Humor desligado em Ajustes → Áreas do app";
    case "tarefa": return "Casa & compras desligada em Ajustes → Áreas do app";
    default: return "";
  }
}

export function isWaterCounterName(name: string): boolean {
  const n = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ");
  // só vira contador quando beber água é o assunto do hábito:
  // "regar as plantas com água" ou "água de coco" continuam hábito comum
  return (
    /^(agua|hidratacao)( (todo dia|diaria|diariamente|\d+\s*(l|litros?|copos?|ml)))*$/.test(n) ||
    /^(muita|mais) agua$/.test(n) ||
    /^(beber|tomar)\b.*\bagua\b/.test(n) ||
    /^(\d+\s*)?(copos?|litros?) de agua\b/.test(n) ||
    /^me hidratar\b/.test(n)
  );
}

export function waterCounterEnabled(
  settings: { waterEnabled?: boolean },
  waterLogs: { cups: number }[],
  habits: { name: string; kind?: string }[],
): boolean {
  if (typeof settings.waterEnabled === "boolean") return settings.waterEnabled;
  return (
    waterLogs.some((w) => w.cups > 0) ||
    habits.some((h) => h.kind !== "negativo" && isWaterCounterName(h.name))
  );
}
