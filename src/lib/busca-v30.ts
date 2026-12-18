import { brl, shortDate } from "./dates";
import { MOOD_NAMES } from "./humor";
import { foldText, noteTitle } from "./notes-v20";
import { GOAL_PILLARS, type AppData, type Modules } from "./types";
import { tabModuleEnabled, type RouteTab } from "./v20";

// módulo desligado não vaza nem pelo nome do projeto ligado

export interface SearchItem {
  id: string;
  itemId?: string;
  group: string;
  text: string;
  tab: RouteTab;
  done?: boolean;
}

export const SEARCH_PER_GROUP_LIMIT = 8;
export const SEARCH_TOTAL_LIMIT = 60;

const GROUP_ORDER = [
  "Ir para",
  "Tarefas",
  "Calendário",
  "Hábitos",
  "Diário e humor",
  "Metas",
  "Projetos",
  "Foco",
  "Notas",
  "Finanças",
  "Contas e cartões",
  "Orçamento por categoria",
] as const;

const NAV_ITEMS: { tab: RouteTab; label: string; aliases: string }[] = [
  { tab: "hoje", label: "Hoje", aliases: "inicio" },
  { tab: "tarefas", label: "Tarefas", aliases: "" },
  { tab: "calendario", label: "Calendário", aliases: "agenda compromissos" },
  { tab: "habitos", label: "Hábitos", aliases: "" },
  { tab: "humor", label: "Humor", aliases: "diario checkin" },
  { tab: "metas", label: "Metas", aliases: "" },
  { tab: "projetos", label: "Projetos", aliases: "" },
  { tab: "estudos", label: "Foco", aliases: "estudos pomodoro" },
  { tab: "notas", label: "Notas", aliases: "" },
  { tab: "financas", label: "Finanças", aliases: "dinheiro gastos" },
  { tab: "ajustes", label: "Ajustes", aliases: "configuracoes conta email senha tema aparencia notificacoes instalar areas" },
];

const PROJECT_STATUS_LABEL = {
  ideia: "ideia",
  "em-andamento": "em andamento",
  pausado: "pausado",
  concluido: "concluído",
} as const;

const STUDY_KIND_LABEL = {
  atividade: "atividade",
  prova: "prova",
  entrega: "entrega",
  aula: "aula",
} as const;

const BILL_KIND_LABEL = {
  fixa: "conta fixa",
  assinatura: "assinatura",
  parcela: "parcela",
} as const;

interface Candidate extends SearchItem {
  title: string;
  body: string;
  recency: string;
  score: number;
  seq: number;
}

function queryTerms(query: string): string[] {
  return foldText(query)
    .split(/\s+/)
    .map((t) => t.replace(/^#+/, ""))
    .filter(Boolean);
}

function scoreMatch(title: string, body: string, terms: string[]): number | null {
  const t = foldText(title);
  const b = foldText(body);
  if (!terms.every((term) => t.includes(term) || b.includes(term))) return null;
  const phrase = terms.join(" ");
  if (t === phrase) return 0;
  if (t.startsWith(phrase)) return 1;
  if (terms.every((term) => t.includes(term))) {
    const words = t.split(/[^a-z0-9]+/).filter(Boolean);
    return terms.every((term) => words.some((w) => w.startsWith(term))) ? 2 : 3;
  }
  return terms.some((term) => t.includes(term)) ? 4 : 5;
}

function snippet(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max).trimEnd()}…` : clean;
}

export function searchEverything(
  data: AppData,
  query: string,
  options: { perGroupLimit?: number; totalLimit?: number } = {},
): SearchItem[] {
  const terms = queryTerms(query);
  if (terms.length === 0) return [];
  const perGroupLimit = options.perGroupLimit ?? SEARCH_PER_GROUP_LIMIT;
  const totalLimit = options.totalLimit ?? SEARCH_TOTAL_LIMIT;

  const savedModules: Partial<Modules> = data.settings?.modules ?? {};
  const modules: Modules = {
    leitura: true, casa: true, revisao: true, humor: true, financas: true,
    projetos: true, notas: true, calendario: true, estudos: true,
    ...savedModules,
  };

  const projects = data.projects ?? [];
  const tasks = data.tasks ?? [];
  const subjects = data.subjects ?? [];
  const cards = data.cards ?? [];
  const habits = data.habits ?? [];
  const projectName = (id: string | null | undefined) =>
    modules.projetos && id ? projects.find((p) => p.id === id)?.name ?? "" : "";
  const subjectName = (id: string | null | undefined) =>
    modules.estudos && id ? subjects.find((s) => s.id === id)?.name ?? "" : "";
  const cardName = (id: string | null | undefined) =>
    id ? cards.find((c) => c.id === id)?.name ?? "" : "";

  const candidates: Candidate[] = [];
  let seq = 0;
  const add = (item: Omit<Candidate, "score" | "seq">) => {
    const score = scoreMatch(item.title, item.body, terms);
    if (score !== null) candidates.push({ ...item, score, seq: seq++ });
    else seq++;
  };

  for (const n of NAV_ITEMS) {
    if (!tabModuleEnabled(n.tab, modules)) continue;
    add({
      id: `nav-${n.tab}`, group: "Ir para", text: n.label, tab: n.tab,
      title: n.label, body: n.aliases, recency: "",
    });
  }
  if (terms.join(" ").length < 2) return finish(candidates, perGroupLimit, totalLimit);

  for (const t of tasks) {
    if (!modules.casa && t.list !== "geral") continue;
    add({
      id: `t-${t.id}`, itemId: t.id, group: "Tarefas", tab: "tarefas", done: t.done,
      text: `${t.title}${t.dueDate ? ` · ${shortDate(t.dueDate)}` : ""}`,
      title: t.title,
      body: [
        t.notes ?? "", (t.tags ?? []).join(" "),
        (t.subtasks ?? []).map((st) => st.title).join(" "),
        projectName(t.projectId),
        t.list === "geral" ? "" : t.list,
      ].join(" "),
      recency: t.completedAt ?? t.createdAt ?? "",
    });
  }

  if (modules.calendario) {
    for (const e of data.events ?? []) {
      add({
        id: `e-${e.id}`, itemId: e.date, group: "Calendário", tab: "calendario",
        text: `${e.title} · ${shortDate(e.date)}${e.time ? ` ${e.time}` : ""}`,
        title: e.title,
        body: `${shortDate(e.date)} ${e.time ?? ""}`,
        recency: e.createdAt ?? e.date,
      });
    }
  }

  for (const h of habits) {
    add({
      id: `h-${h.id}`, itemId: h.id, group: "Hábitos", tab: "habitos",
      text: h.name, title: h.name,
      body: h.kind === "negativo" ? "evitar" : "",
      recency: h.createdAt ?? "",
    });
  }

  if (modules.humor) {
    for (const c of data.checkins ?? []) {
      const diary = (c.diary ?? "").trim();
      const moodName = c.mood != null ? MOOD_NAMES[c.mood - 1] ?? "" : "";
      if (!diary && !moodName) continue;
      add({
        id: `d-${c.id}`, itemId: c.date, group: "Diário e humor", tab: "humor",
        text: diary
          ? `${shortDate(c.date)} · ${snippet(diary, 100)}${moodName ? ` · humor ${moodName}` : ""}`
          : `${shortDate(c.date)} · humor ${moodName} (${c.mood}/5)`,
        title: diary || `humor ${moodName}`,
        body: `${diary} ${moodName}`,
        recency: c.date,
      });
    }
  }

  for (const g of data.goals ?? []) {
    const archived = Boolean(g.archivedAt);
    add({
      id: `g-${g.id}`, itemId: g.id, group: "Metas", tab: "metas",
      text: `${g.title}${archived ? " · arquivada" : ""}`,
      title: g.title,
      body: [
        GOAL_PILLARS.find((p) => p.id === g.pillar)?.label ?? "",
        projectName(g.projectId),
        g.habitId ? habits.find((h) => h.id === g.habitId)?.name ?? "" : "",
        archived ? "arquivada" : "",
      ].join(" "),
      recency: g.archivedAt ?? g.createdAt ?? "",
    });
  }

  if (modules.projetos) {
    for (const p of projects) {
      add({
        id: `p-${p.id}`, itemId: p.id, group: "Projetos", tab: "projetos",
        text: `${p.name} · ${PROJECT_STATUS_LABEL[p.status]}`,
        title: p.name,
        body: `${p.description ?? ""} ${PROJECT_STATUS_LABEL[p.status]}`,
        recency: p.updatedAt ?? p.createdAt ?? "",
      });
    }
  }

  if (modules.estudos) {
    for (const x of data.studyItems ?? []) {
      add({
        id: `si-${x.id}`, itemId: x.id, group: "Foco", tab: "estudos", done: x.done,
        text: `${x.title}${x.date ? ` · ${shortDate(x.date)}` : ""}`,
        title: x.title,
        body: `${x.notes ?? ""} ${STUDY_KIND_LABEL[x.kind]} ${subjectName(x.subjectId)}`,
        recency: x.createdAt ?? x.date ?? "",
      });
    }
    for (const log of data.focusLogs ?? []) {
      const goal = (log.goal ?? "").trim();
      const taskTitle = log.taskId ? tasks.find((t) => t.id === log.taskId)?.title ?? "" : "";
      const subject = subjectName(log.subjectId);
      const label = goal || taskTitle || subject;
      if (!label) continue;
      add({
        id: `fl-${log.id}`,
        ...(log.studyItemId ? { itemId: log.studyItemId } : {}),
        group: "Foco", tab: "estudos",
        text: `Sessão: ${label} · ${shortDate(log.date)} · ${log.minutes} min`,
        title: label,
        body: `${goal} ${taskTitle} ${subject}`,
        recency: `${log.date}|${log.createdAt ?? ""}`,
      });
    }
  }

  if (modules.notas) {
    for (const n of data.notes ?? []) {
      const archived = Boolean(n.archivedAt);
      const title = noteTitle(n);
      const preview = snippet(n.body ?? "", 90);
      add({
        id: `n-${n.id}`, itemId: n.id, group: "Notas", tab: "notas",
        text: `${archived ? "arquivada · " : ""}${title}${preview ? ` · ${preview}` : ""}`,
        title,
        body: [
          n.body ?? "", (n.tags ?? []).join(" "),
          projectName(n.projectId), subjectName(n.subjectId),
          archived ? "arquivada" : "",
        ].join(" "),
        recency: n.updatedAt ?? n.createdAt ?? "",
      });
    }
  }

    if (modules.calendario) {
    for (const w of data.weeklyNotes ?? []) {
      const focus = (w.focus ?? "").trim();
      const note = (w.note ?? "").trim();
      if (!focus && !note) continue;
      add({
        id: `w-${w.id}`, itemId: `semana-${w.weekStart}`, group: "Calendário", tab: "calendario",
        text: `Semana de ${shortDate(w.weekStart)} · ${snippet(focus || note, 90)}`,
        title: focus || note,
        body: [
          focus, note,
          (w.habitIds ?? [])
            .map((id) => habits.find((h) => h.id === id)?.name ?? "")
            .join(" "),
        ].join(" "),
        recency: w.weekStart,
      });
    }
  }

  if (modules.financas) {
    for (const t of data.transactions ?? []) {
      add({
        id: `f-${t.id}`, itemId: t.id, group: "Finanças", tab: "financas",
        text: `${t.description} · ${t.kind === "entrada" ? "+" : "−"}${brl(t.amountCents)} · ${shortDate(t.date)}`,
        title: t.description,
        body: `${t.category} ${cardName(t.cardId)}`,
        recency: `${t.date}|${t.createdAt ?? ""}`,
      });
    }
    for (const b of data.bills ?? []) {
      add({
        id: `bill-${b.id}`, itemId: b.id, group: "Contas e cartões", tab: "financas",
        text: `${b.name} · ${b.direction === "entrada" ? "+" : "−"}${brl(b.amountCents)} · dia ${b.dueDay}${b.active ? "" : " · pausada"}`,
        title: b.name,
        body: [
          b.category, BILL_KIND_LABEL[b.kind], cardName(b.cardId),
          b.direction === "entrada" ? "entrada recorrente" : "",
          b.active ? "" : "pausada",
        ].join(" "),
        recency: b.createdAt ?? "",
      });
    }
    for (const c of cards) {
      add({
        id: `card-${c.id}`, itemId: c.id, group: "Contas e cartões", tab: "financas",
        text: `${c.name} · fecha dia ${c.closingDay} · vence dia ${c.dueDay}`,
        title: c.name,
        body: "cartão de crédito",
        recency: c.createdAt ?? "",
      });
    }
    for (const b of data.categoryBudgets ?? []) {
      add({
        id: `budget-${b.id}`, itemId: b.id, group: "Orçamento por categoria", tab: "financas",
        text: `Limite de ${b.category} · ${brl(b.limitCents)}/mês`,
        title: b.category,
        body: "orçamento limite categoria",
        recency: b.createdAt ?? "",
      });
    }
  }

  return finish(candidates, perGroupLimit, totalLimit);
}

// corta em rodízio entre grupos, pra nenhum sumir por outro cheio
function finish(candidates: Candidate[], perGroupLimit: number, totalLimit: number): SearchItem[] {
  const byGroup = new Map<string, Candidate[]>();
  for (const group of GROUP_ORDER) byGroup.set(group, []);
  for (const c of candidates) byGroup.get(c.group)?.push(c);

  const groups = GROUP_ORDER.map((group) =>
    (byGroup.get(group) ?? [])
      .sort((a, b) =>
        a.score - b.score ||
        b.recency.localeCompare(a.recency) ||
        a.seq - b.seq,
      )
      .slice(0, perGroupLimit),
  ).filter((g) => g.length > 0);

  const total = groups.reduce((sum, g) => sum + g.length, 0);
  let kept = groups;
  if (total > totalLimit) {
    const selected = new Set<Candidate>();
    for (let rank = 0; selected.size < totalLimit; rank++) {
      let progressed = false;
      for (const g of groups) {
        if (selected.size >= totalLimit) break;
        if (g[rank]) {
          selected.add(g[rank]);
          progressed = true;
        }
      }
      if (!progressed) break;
    }
    kept = groups.map((g) => g.filter((c) => selected.has(c)));
  }

  return kept.flat().map(({ id, itemId, group, text, tab, done }) => ({
    id,
    ...(itemId !== undefined ? { itemId } : {}),
    group,
    text,
    tab,
    ...(done !== undefined ? { done } : {}),
  }));
}
