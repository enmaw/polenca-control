import type { Note, Project, Task } from "./types";

export function foldText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function normTag(tag: string): string {
  return foldText(tag.replace(/^#+/, "").trim()).replace(/\s+/g, "-");
}

export function parseTagsInput(raw: string): string[] {
  return [...new Set(raw.split(/[,\s]+/).map(normTag).filter(Boolean))];
}

export function slugifyName(name: string): string {
  return foldText(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// extrai #etiquetas do corpo sem mexer no resto do texto
// (indentação e espaços ficam). "#1" é numeração, não etiqueta
export function extractInlineTags(body: string): { text: string; tags: string[] } {
  const tags: string[] = [];
  const text = body
    .split("\n")
    .map((line) => {
      let achou = false;
      const marcada = line.replace(
        /(^|\s)#([\p{L}\p{N}][\p{L}\p{N}_-]*)/gu,
        (m, before: string, raw: string) => {
          if (!/\p{L}/u.test(raw)) return m;
          const tag = normTag(raw);
          if (tag && !tags.includes(tag)) tags.push(tag);
          achou = true;
          return `${before}\uE000`;
        },
      );
      if (!achou) return line;
      return marcada.replace(/[ \t]*(?:\uE000[ \t]*)+/g, (m, offset: number, str: string) => {
        if (offset === 0 || offset + m.length === str.length) return "";
        return /[.,;:!?)]/.test(str[offset + m.length]) ? "" : " ";
      });
    })
    .join("\n")
    .replace(/^\n+|\n+$/g, "");
  return { text, tags };
}

export function mergeNoteTags(tagsField: string, body: string): { body: string; tags: string[] } {
  const inline = extractInlineTags(body);
  return { body: inline.text, tags: [...new Set([...parseTagsInput(tagsField), ...inline.tags])] };
}

export function plainLine(line: string): string {
  return extractInlineTags(line).text
    .replace(/^#{1,6}\s+/, "")
    .replace(/^(?:[-*]\s+)?\[[ xX]?\]\s*/, "")
    .replace(/^[-*](\s+|$)/, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

const TEMPLATE_SCAFFOLD_LINES = new Set([
  "ideia:",
  "por que vale a pena:",
  "próximo passo:",
  "pontos principais:",
  "o que ficou:",
  "participantes:",
  "decisões:",
  "pendências:",
]);

export function deriveNoteTitle(title: string, body: string): string {
  if (title.trim()) return title.trim();
  for (const line of body.split("\n")) {
    const plain = plainLine(line);
    if (plain && !TEMPLATE_SCAFFOLD_LINES.has(plain.toLowerCase())) {
      return plain.length > 80 ? `${plain.slice(0, 79).trimEnd()}…` : plain;
    }
  }
  return "Sem título";
}

export function noteTitle(note: Pick<Note, "title" | "body">): string {
  return deriveNoteTitle(note.title ?? "", note.body ?? "");
}

export function notePreview(
  note: Pick<Note, "title" | "body">,
  maxLines = 4,
): {
  lines: string[];
  entries: { text: string; index: number }[];
  truncated: boolean;
  hiddenLines: number;
} {
  const all = (note.body ?? "").split("\n");
  const nonEmpty = all
    .map((text, index) => ({ text, index }))
    .filter((e) => {
      const plain = plainLine(e.text);
      return plain.length > 0 && !TEMPLATE_SCAFFOLD_LINES.has(plain.toLowerCase());
    });
  /* A linha que virou título não se repete — menos se for item da
     lista: sem ela no cartão, a caixinha não dá pra marcar. */
  const titleEntry = !note.title?.trim() ? nonEmpty[0] : undefined;
  const candidates = titleEntry && !parseChecklistLine(titleEntry.text)
    ? nonEmpty.slice(1)
    : nonEmpty;
  const entries = candidates.slice(0, maxLines);
  return {
    lines: entries.map((e) => e.text),
    entries,
    truncated: candidates.length > entries.length,
    hiddenLines: Math.max(0, candidates.length - entries.length),
  };
}

const pad2 = (n: number) => String(n).padStart(2, "0");

export function relativeNoteDate(iso: string, now: Date = new Date()): string {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return "";
  const diffMs = now.getTime() - then.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMs > -60000 && diffMin < 1) return "agora há pouco";
  if (diffMin >= 1 && diffMin < 60) return `há ${diffMin} min`;
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dayDiff = Math.round((startOfDay(now) - startOfDay(then)) / 86400000);
  if (dayDiff === 0) return `hoje às ${pad2(then.getHours())}:${pad2(then.getMinutes())}`;
  if (dayDiff === 1) return "ontem";
  if (dayDiff > 1 && dayDiff < 7) return `há ${dayDiff} dias`;
  return `${pad2(then.getDate())}/${pad2(then.getMonth() + 1)}/${then.getFullYear()}`;
}

export type NoteFilter = "todas" | "fixadas" | "arquivadas";

export function isArchived(note: Pick<Note, "archivedAt">): boolean {
  return Boolean(note.archivedAt);
}

export function matchesNoteQuery(
  note: Note,
  query: string,
  linkedNames: string[] = [],
): boolean {
  const terms = foldText(query).split(/[,\s]+/).map((t) => t.replace(/^#+/, "")).filter(Boolean);
  if (terms.length === 0) return true;
  const hay = foldText(
    `${noteTitle(note)} ${note.body ?? ""} ${(note.tags ?? []).join(" ")} ${linkedNames.join(" ")}`,
  );
  return terms.every((t) => hay.includes(t));
}

export function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) ||
      (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "") ||
      (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
  );
}

export function filterNotes(
  notes: Note[],
  opts: {
    filter: NoteFilter;
    tag?: string | null;
    query?: string;
    linkedNamesOf?: (note: Note) => string[];
  },
): Note[] {
  return sortNotes(
    notes.filter((n) => {
      if (opts.filter === "arquivadas" ? !isArchived(n) : isArchived(n)) return false;
      if (opts.filter === "fixadas" && !n.pinned) return false;
      if (opts.tag && !(n.tags ?? []).map(normTag).includes(normTag(opts.tag))) return false;
      return matchesNoteQuery(n, opts.query ?? "", opts.linkedNamesOf?.(n) ?? []);
    }),
  );
}

export function tagCounts(
  notes: Note[],
  opts: { archived?: boolean } = {},
): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const n of notes) {
    if (isArchived(n) !== Boolean(opts.archived)) continue;
    for (const tag of new Set((n.tags ?? []).map(normTag))) {
      if (!tag || isInternalTag(tag)) continue;
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/* "- []" e "[ ]" solto também viram caixinha */
const CHECKLIST_RE = /^(\s*)(?:[-*]\s+)?\[([ xX]?)\]\s?(.*)$/;

export function parseChecklistLine(
  line: string,
): { done: boolean; text: string } | null {
  const m = CHECKLIST_RE.exec(line);
  if (!m) return null;
  return { done: m[2].toLowerCase() === "x", text: m[3] };
}

export function toggleChecklistLine(body: string, lineIndex: number): string {
  const lines = body.split("\n");
  const line = lines[lineIndex];
  if (line == null) return body;
  const parsed = parseChecklistLine(line);
  if (!parsed) return body;
  lines[lineIndex] = line.replace(
    CHECKLIST_RE,
    (_m, indent: string, _mark: string, text: string) =>
      `${indent}- [${parsed.done ? " " : "x"}] ${text}`,
  );
  return lines.join("\n");
}

export function checklistProgress(body: string): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const line of (body ?? "").split("\n")) {
    const parsed = parseChecklistLine(line);
    if (parsed && parsed.text.trim()) {
      total += 1;
      if (parsed.done) done += 1;
    }
  }
  return { done, total };
}

export interface NoteTemplate {
  id: "ideia" | "lista" | "resumo" | "reuniao";
  label: string;
  title: string;
  body: string;
  tags: string[];
}

export function noteTemplates(todayLabel = ""): NoteTemplate[] {
  return [
    {
      id: "ideia",
      label: "Ideia",
      title: "",
      body: "Ideia: \n\nPróximo passo:\n- [ ] ",
      tags: ["ideia"],
    },
    {
      id: "lista",
      label: "Lista",
      title: "Lista",
      body: "- [ ] \n- [ ] \n- [ ] ",
      tags: [],
    },
    {
      id: "resumo",
      label: "Resumo",
      title: "Resumo",
      body: "Pontos principais:\n- \n",
      tags: ["resumo"],
    },
    {
      id: "reuniao",
      label: "Reunião",
      title: todayLabel ? `Reunião — ${todayLabel}` : "Reunião",
      body: "Decisões:\n- \n\nPendências:\n- [ ] ",
      tags: ["reuniao"],
    },
  ];
}

/** só esqueleto de modelo não salva ao fechar */
export function isBlankNoteContent(
  title: string,
  body: string,
  initialTitle = "",
): boolean {
  const cleanTitle = title.trim();
  if (cleanTitle && cleanTitle !== initialTitle.trim()) return false;
  if (cleanTitle && !initialTitle.trim()) return false;
  for (const rawLine of (body ?? "").split("\n")) {
    const line = plainLine(rawLine);
    if (!line) continue;
    if (TEMPLATE_SCAFFOLD_LINES.has(line.toLowerCase())) continue;
    return false;
  }
  return true;
}

/** etiqueta-slug vira vínculo e sai, senão desvincular é desfeito */
export function backfillNoteProjectLinks(
  notes: Note[],
  projects: Pick<Project, "id" | "name">[],
): { notes: Note[]; changed: boolean } {
  if (projects.length === 0) return { notes, changed: false };
  const bySlug = new Map(projects.map((p) => [slugifyName(p.name), p.id]));
  let changed = false;
  const next = notes.map((n) => {
    if (n.projectId) return n;
    const tags = n.tags ?? [];
    const slug = tags.map(normTag).find((t) => bySlug.has(t));
    if (!slug) return n;
    changed = true;
    return {
      ...n,
      projectId: bySlug.get(slug) ?? null,
      tags: tags.filter((t) => normTag(t) !== slug),
    };
  });
  return { notes: changed ? next : notes, changed };
}

export function notesForProject(
  notes: Note[],
  project: Pick<Project, "id" | "name">,
): Note[] {
  const slug = slugifyName(project.name);
  return sortNotes(
    notes.filter(
      (n) =>
        !isArchived(n) &&
        (n.projectId === project.id ||
          (!n.projectId && (n.tags ?? []).map(normTag).includes(slug))),
    ),
  );
}

/** A tarefa nascida da nota carrega `nota:<id>`: é isso que torna
 *  "virar tarefa" idempotente. */
export function noteTaskTag(noteId: string): string {
  return `nota:${noteId}`;
}

export function isInternalTag(tag: string): boolean {
  return normTag(tag).startsWith("nota:");
}

export function findTaskFromNote(tasks: Task[], note: Note): Task | null {
  const marker = noteTaskTag(note.id);
  const byMarker = tasks.find((t) => (t.tags ?? []).includes(marker));
  if (byMarker) return byMarker;
  /* Legado: conversão antiga sem marca; mesmo título+corpo = mesma. */
  const body = (note.body ?? "").trim();
  if (!body) return null;
  const title = foldText(noteTitle(note));
  return (
    tasks.find(
      (t) => foldText(t.title) === title && (t.notes ?? "").trim() === body,
    ) ?? null
  );
}

export function buildTaskFromNote(note: Note, id: string, nowIso: string): Task {
  return {
    id,
    title: noteTitle(note),
    done: false,
    priority: "media",
    dueDate: null,
    dueTime: null,
    pinned: false,
    list: "geral",
    recurrence: "nenhuma",
    completedAt: null,
    createdAt: nowIso,
    subtasks: [],
    notes: note.body ?? "",
    sortOrder: 0,
    snoozed: false,
    projectId: note.projectId ?? null,
    tags: [...new Set([...(note.tags ?? []).map(normTag).filter(Boolean), noteTaskTag(note.id)])],
  };
}

export function noteDeepLink(noteId: string): string {
  return `/notas/${encodeURIComponent(noteId)}`;
}

export function parseNoteDeepLink(path: string): string | null {
  const m = /^(?:#)?\/notas\/([^/?#]+)/.exec(path ?? "");
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}

/** limpar manda null explícito, senão o servidor mantém o antigo */
export function noteToSyncRow(
  note: Note,
  userId: string,
  prev?: Note | null,
): Record<string, unknown> {
  const row: Record<string, unknown> = {
    id: note.id,
    user_id: userId,
    title: note.title ?? "",
    body: note.body ?? "",
    pinned: Boolean(note.pinned),
    tags: note.tags ?? [],
    created_at: note.createdAt,
    updated_at: note.updatedAt,
  };
  const put = (column: string, value: string | null | undefined, prevValue: string | null | undefined) => {
    if (value) row[column] = value;
    else if (prevValue) row[column] = null;
  };
  put("archived_at", note.archivedAt, prev?.archivedAt);
  put("project_id", note.projectId, prev?.projectId);
  put("subject_id", note.subjectId, prev?.subjectId);
  return row;
}

export function noteFromSyncRow(row: Record<string, unknown>): Note {
  const s = (v: unknown) => (v == null ? null : String(v));
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    pinned: Boolean(row.pinned),
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at ?? row.created_at),
    archivedAt: s(row.archived_at),
    projectId: s(row.project_id),
    subjectId: s(row.subject_id),
  };
}

export const NOTE_SYNC_NEW_COLUMNS = ["archived_at", "project_id", "subject_id"] as const;

export function stripNoteSyncColumns(
  rows: Record<string, unknown>[],
): Record<string, unknown>[] {
  return rows.map((row) => {
    const copy = { ...row };
    for (const col of NOTE_SYNC_NEW_COLUMNS) delete copy[col];
    return copy;
  });
}

export function rowsHaveNoteSyncColumns(rows: Record<string, unknown>[]): boolean {
  return rows.some((row) => NOTE_SYNC_NEW_COLUMNS.some((col) => col in row));
}
