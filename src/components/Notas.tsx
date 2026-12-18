"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Archive,
  Calendar,
  Check,
  ListChecks,
  MagnifyingGlass,
  Note as NoteIcon,
  PushPin,
  Target,
  Trash,
  Wallet,
  type AppIcon,
} from "./icons";
import { uid, type Note } from "@/lib/types";
import {
  backfillNoteProjectLinks,
  checklistProgress,
  deriveNoteTitle,
  extractInlineTags,
  filterNotes,
  findTaskFromNote,
  isBlankNoteContent,
  isArchived,
  isInternalTag,
  mergeNoteTags,
  normTag,
  noteDeepLink,
  notePreview,
  noteTemplates,
  noteTitle,
  parseChecklistLine,
  parseNoteDeepLink,
  parseTagsInput,
  relativeNoteDate,
  slugifyName,
  tagCounts,
  toggleChecklistLine,
  type NoteFilter,
  type NoteTemplate,
} from "@/lib/notes-v20";
import { applyNoteConversion, type NoteConversionKind } from "@/lib/v30-plus";
import { useData } from "./DataContext";
import { Empty, Field, MenuContexto, NotebookSelect, PageHeader, ProgressBar, VerMais } from "./ui";
import { Sheet } from "./Sheet";

export { noteDeepLink, parseNoteDeepLink };

const NOTE_TINTS = [
  "var(--butter-soft)",
  "var(--pink-soft)",
  "var(--mint-soft)",
  "var(--lavender-soft)",
];

const NOTE_CONVERSIONS: { kind: NoteConversionKind; label: string; icon: AppIcon }[] = [
  { kind: "tarefa", label: "Virar tarefa", icon: ListChecks },
  { kind: "evento", label: "Virar compromisso", icon: Calendar },
  { kind: "gasto", label: "Virar gasto", icon: Wallet },
  { kind: "meta", label: "Virar meta", icon: Target },
];

const FILTERS: { id: NoteFilter; label: string }[] = [
  { id: "todas", label: "Todas" },
  { id: "fixadas", label: "Fixadas" },
  { id: "arquivadas", label: "Arquivadas" },
];

function renderInline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const token = m[0];
    if (token.startsWith("**")) parts.push(<strong key={k++}>{token.slice(2, -2)}</strong>);
    else if (token.startsWith("`"))
      parts.push(
        <code key={k++} className="bg-[var(--card)] px-1.5 py-0.5 font-semibold text-[var(--ink)] [border-radius:225px_6px_255px_6px/6px_255px_6px_225px]">
          {token.slice(1, -1)}
        </code>,
      );
    else parts.push(<em key={k++}>{token.slice(1, -1)}</em>);
    last = m.index + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts.length ? parts : ["\u00a0"];
}

export function renderNoteLines(
  entries: { text: string; index: number }[],
  onToggleLine?: (lineIndex: number) => void,
): ReactNode[] {
  return entries.map(({ text: line, index }) => {
    const check = parseChecklistLine(line);
    const indent = Math.min((/^\s*/.exec(line)?.[0].length ?? 0), 6);
    const indentStyle = indent ? { marginLeft: `${indent * 0.65}rem` } : undefined;
    if (check) {
      return (
        <p key={index} className="flex min-h-11 items-start gap-1" style={indentStyle}>
          <label
            className="-ml-2 flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--card)]"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              type="checkbox"
              className="check-note"
              checked={check.done}
              disabled={!onToggleLine}
              aria-label={`${check.done ? "Desmarcar" : "Marcar"}: ${check.text || "item da lista"}`}
              onChange={() => onToggleLine?.(index)}
            />
          </label>
          <span className={`min-w-0 pt-2.5 line-clamp-3 ${check.done ? "line-through text-[var(--muted)]" : ""}`}>
            {renderInline(check.text)}
          </span>
        </p>
      );
    }
    return (
      <p key={index} className="min-h-5 line-clamp-3" style={indentStyle}>
        {renderInline(line.replace(/^\s*#{1,6}\s+/, "").replace(/^\s*[-*]\s+/, "• "))}
      </p>
    );
  });
}

export function renderSimpleMarkdown(body: string): ReactNode[] {
  return renderNoteLines(body.split("\n").map((text, index) => ({ text, index })));
}

const BULLET_RE = /^(\s*)[-*]\s+(.*)$/;

function NoteBodyEditor({ body, onChange }: { body: string; onChange: (body: string) => void }) {
  const lines = body ? body.split("\n") : [""];
  const refs = useRef(new Map<number, HTMLTextAreaElement>());
  const boxRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<{ index: number; pos: number } | null>(null);
  const sizedRef = useRef<{ lines: string[]; width: number } | null>(null);

  useEffect(() => {
    const sizeAll = () => {
      for (const el of refs.current.values()) {
        el.style.height = "auto";
        el.style.height = `${el.scrollHeight}px`;
      }
      sizedRef.current = null;
    };
    window.addEventListener("resize", sizeAll);
    return () => window.removeEventListener("resize", sizeAll);
  }, []);

  useEffect(() => {
    /* só a linha que mudou remede; todas travam a digitação */
    const width = boxRef.current?.clientWidth ?? 0;
    const prev = sizedRef.current;
    const sizeOne = (el: HTMLTextAreaElement) => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    if (!prev || prev.width !== width) {
      for (const el of refs.current.values()) sizeOne(el);
    } else {
      lines.forEach((line, i) => {
        if (prev.lines[i] === line) return;
        const el = refs.current.get(i);
        if (el) sizeOne(el);
      });
    }
    sizedRef.current = { lines, width };
    const pending = pendingFocus.current;
    if (pending) {
      pendingFocus.current = null;
      const el = refs.current.get(pending.index);
      if (el) {
        el.focus({ preventScroll: true });
        el.setSelectionRange(pending.pos, pending.pos);
      }
    }
    const active = document.activeElement;
    if (
      active instanceof HTMLTextAreaElement &&
      [...refs.current.values()].includes(active) &&
      active.selectionStart === active.value.length
    ) {
      const bodyEl = active.closest<HTMLElement>(".sheet-body");
      if (bodyEl) {
        const overflow = active.getBoundingClientRect().bottom - bodyEl.getBoundingClientRect().bottom;
        if (overflow > 0) bodyEl.scrollTop += overflow + 48;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body]);

  function commit(next: string[], focus?: { index: number; pos: number }) {
    if (focus) pendingFocus.current = focus;
    onChange(next.join("\n"));
  }

  function lineKind(line: string) {
    const indent = /^\s*/.exec(line)?.[0] ?? "";
    const check = parseChecklistLine(line);
    if (check) return { kind: "check" as const, text: check.text, done: check.done, indent };
    const bullet = BULLET_RE.exec(line);
    if (bullet) return { kind: "bullet" as const, text: bullet[2], done: false, indent: bullet[1] };
    return { kind: "text" as const, text: line, done: false, indent: "" };
  }

  function rebuild(kind: string, text: string, done = false, indent = "") {
    if (kind === "check") return `${indent}- [${done ? "x" : " "}] ${text}`;
    if (kind === "bullet") return `${indent}- ${text}`;
    return text;
  }

  function changeLine(index: number, value: string) {
    const current = lineKind(lines[index] ?? "");
    const next = [...lines];
    if (current.kind === "text") {
      const check = /^-\s*\[\s?\]\s?(.*)$/.exec(value);
      const bullet = /^[-*]\s+(.+)$/.exec(value);
      if (check) next[index] = `- [ ] ${check[1]}`;
      else if (bullet) next[index] = `- ${bullet[1]}`;
      else next[index] = value;
    } else {
      next[index] = rebuild(current.kind, value, current.done, current.indent);
    }
    commit(next);
  }

  function keyDown(index: number, e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.nativeEvent.isComposing) return;
    const el = e.currentTarget;
    const current = lineKind(lines[index] ?? "");
    const atStart = el.selectionStart === 0 && el.selectionEnd === 0;
    const atEnd =
      el.selectionStart === current.text.length && el.selectionEnd === current.text.length;
    if (e.key === "Tab" && current.kind !== "text") {
      const indent = current.indent.replace(/\t/g, "  ");
      if (!e.shiftKey && indent.length < 6) {
        e.preventDefault();
        const next = [...lines];
        next[index] = rebuild(current.kind, current.text, current.done, `${indent}  `);
        commit(next, { index, pos: el.selectionStart ?? 0 });
        return;
      }
      if (e.shiftKey && indent.length > 0) {
        e.preventDefault();
        const next = [...lines];
        next[index] = rebuild(current.kind, current.text, current.done, indent.slice(0, -2));
        commit(next, { index, pos: el.selectionStart ?? 0 });
        return;
      }
    }
    if (!e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if ((e.key === "ArrowLeft" || e.key === "ArrowUp") && atStart && index > 0) {
        e.preventDefault();
        const prev = lineKind(lines[index - 1] ?? "");
        const target = refs.current.get(index - 1);
        target?.focus({ preventScroll: true });
        target?.setSelectionRange(prev.text.length, prev.text.length);
        return;
      }
      if ((e.key === "ArrowRight" || e.key === "ArrowDown") && atEnd && index < lines.length - 1) {
        e.preventDefault();
        const target = refs.current.get(index + 1);
        target?.focus({ preventScroll: true });
        target?.setSelectionRange(0, 0);
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const pos = el.selectionStart ?? current.text.length;
      const end = el.selectionEnd ?? pos;
      const before = current.text.slice(0, pos);
      const after = current.text.slice(end);
      const next = [...lines];
      if ((current.kind === "check" || current.kind === "bullet") && !current.text.trim()) {
        next[index] = current.indent
          ? rebuild(current.kind, "", false, current.indent.replace(/\t/g, "  ").slice(0, -2))
          : "";
        commit(next, { index, pos: 0 });
        return;
      }
      next[index] = rebuild(current.kind, before, current.done, current.indent);
      next.splice(index + 1, 0, rebuild(current.kind, after, false, current.indent));
      commit(next, { index: index + 1, pos: 0 });
    } else if (e.key === "Backspace" && el.selectionStart === 0 && el.selectionEnd === 0) {
      if (current.kind !== "text") {
        e.preventDefault();
        const next = [...lines];
        next[index] = current.indent
          ? rebuild(current.kind, current.text, current.done, current.indent.replace(/\t/g, "  ").slice(0, -2))
          : current.text;
        commit(next, { index, pos: 0 });
      } else if (index > 0) {
        e.preventDefault();
        const prev = lineKind(lines[index - 1] ?? "");
        const next = [...lines];
        next[index - 1] = rebuild(prev.kind, prev.text + current.text, prev.done, prev.indent);
        next.splice(index, 1);
        commit(next, { index: index - 1, pos: prev.text.length });
      }
    } else if (
      e.key === "Delete" &&
      el.selectionStart === current.text.length &&
      el.selectionEnd === current.text.length &&
      index < lines.length - 1
    ) {
      e.preventDefault();
      const following = lineKind(lines[index + 1] ?? "");
      const next = [...lines];
      next[index] = rebuild(current.kind, current.text + following.text, current.done, current.indent);
      next.splice(index + 1, 1);
      commit(next, { index, pos: current.text.length });
    }
  }

  function paste(index: number, e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const text = e.clipboardData.getData("text");
    if (!text.includes("\n")) return;
    e.preventDefault();
    const current = lineKind(lines[index] ?? "");
    const pos = e.currentTarget.selectionStart ?? current.text.length;
    const end = e.currentTarget.selectionEnd ?? pos;
    const pasted = text.replace(/\r\n?/g, "\n").split("\n");
    const next = [...lines];
    const first = current.text.slice(0, pos) + pasted[0];
    const last = pasted[pasted.length - 1] + current.text.slice(end);
    next.splice(
      index,
      1,
      rebuild(current.kind, first, current.done, current.indent),
      ...pasted.slice(1, -1),
      pasted.length > 1 ? last : rebuild(current.kind, first, current.done, current.indent),
    );
    commit(next, { index: index + pasted.length - 1, pos: pasted[pasted.length - 1].length });
  }

  return (
    <div>
      <div
        ref={boxRef}
        className="input min-h-36 cursor-text !py-2.5 focus-within:border-[var(--pink)] focus-within:shadow-[0_0_0_4px_var(--pink-soft)]"
        onClick={(e) => {
          if (e.target !== e.currentTarget) return;
          const last = lines.length - 1;
          const el = refs.current.get(last);
          el?.focus();
          const len = lineKind(lines[last] ?? "").text.length;
          el?.setSelectionRange(len, len);
        }}
      >
        {lines.map((line, index) => {
          const parsed = lineKind(line);
          return (
            <div
              key={index}
              className="flex min-h-9 items-start gap-1.5"
              style={
                parsed.indent
                  ? { marginLeft: `${Math.min(parsed.indent.replace(/\t/g, "  ").length, 6) * 0.65}rem` }
                  : undefined
              }
              onClick={(e) => {
                if (e.target !== e.currentTarget) return;
                const el = refs.current.get(index);
                el?.focus();
                el?.setSelectionRange(parsed.text.length, parsed.text.length);
              }}
            >
              {parsed.kind === "check" ? (
                <label className="-ml-1.5 flex min-h-9 min-w-9 shrink-0 cursor-pointer items-center justify-center">
                  <input
                    type="checkbox"
                    className="check-note"
                    checked={parsed.done}
                    aria-label={`${parsed.done ? "Desmarcar" : "Marcar"}: ${parsed.text || "item da lista"}`}
                    onChange={() => {
                      const next = [...lines];
                      next[index] = rebuild("check", parsed.text, !parsed.done, parsed.indent);
                      commit(next);
                    }}
                  />
                </label>
              ) : parsed.kind === "bullet" ? (
                <span aria-hidden className="flex min-h-9 w-6 shrink-0 items-center justify-center text-lg leading-none">•</span>
              ) : null}
              <textarea
                ref={(el) => {
                  if (el) refs.current.set(index, el);
                  else refs.current.delete(index);
                }}
                rows={1}
                value={parsed.text}
                placeholder={
                  parsed.kind === "check"
                    ? "Item da lista"
                    : lines.length === 1 && !parsed.text
                      ? "Escreva aqui…"
                      : undefined
                }
                aria-label={
                  parsed.kind === "check"
                    ? `Item da lista ${index + 1}`
                    : `Texto da nota, linha ${index + 1}`
                }
                className={`min-h-9 min-w-0 flex-1 resize-none overflow-hidden bg-transparent py-1.5 text-base leading-relaxed outline-none [field-sizing:content] placeholder:text-[var(--muted)] ${parsed.done ? "text-[var(--muted)] line-through" : ""}`}
                onChange={(e) => changeLine(index, e.target.value)}
                onKeyDown={(e) => keyDown(index, e)}
                onPaste={(e) => paste(index, e)}
              />
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className="btn-ghost mt-1.5 min-h-11 px-3 text-sm"
        onClick={() => {
          const next = [...lines];
          const lastIndex = next.length - 1;
          const last = lineKind(next[lastIndex] ?? "");
          if (last.kind === "check" && !last.text.trim()) {
            refs.current.get(lastIndex)?.focus();
            return;
          }
          const at = !next[lastIndex].trim() ? lastIndex : next.length;
          next.splice(at, !next[lastIndex].trim() ? 1 : 0, "- [ ] ");
          commit(next, { index: at, pos: 0 });
        }}
      >
        + Item da lista
      </button>
    </div>
  );
}

interface Draft {
  id: string | null;
  title: string;
  body: string;
  tagsText: string;
  projectId: string | null;
  subjectId: string | null;
}

const EMPTY_DRAFT: Draft = { id: null, title: "", body: "", tagsText: "", projectId: null, subjectId: null };

export function Notas({ openNoteId, onConsumeItem }: {
  openNoteId?: string | null;
  onConsumeItem?: (id: string) => void;
}) {
  const { data, update } = useData();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<NoteFilter>("todas");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [filterSheet, setFilterSheet] = useState(false);

  const [quickText, setQuickText] = useState("");
  const [quickOpen, setQuickOpen] = useState(false);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editorWasNew, setEditorWasNew] = useState(true);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const draftRef = useRef<Draft>(EMPTY_DRAFT);
  const initialDraftRef = useRef<Draft>(EMPTY_DRAFT);
  const createdInSessionRef = useRef(false);
  const initialDiscardableRef = useRef(true);
  const sheetOpenRef = useRef(false);
  const dataRef = useRef(data);
  dataRef.current = data;
  const handledOpenRef = useRef<string | null>(null);

  const sheetNote = draft.id ? data.notes.find((n) => n.id === draft.id) ?? null : null;

  const linkedNamesOf = useCallback(
    (note: Note): string[] => {
      const names: string[] = [];
      const project = data.settings.modules.projetos
        ? data.projects.find((p) => p.id === note.projectId)
        : undefined;
      if (project) names.push(project.name);
      const subject = data.settings.modules.estudos
        ? data.subjects.find((s) => s.id === note.subjectId)
        : undefined;
      if (subject) names.push(subject.name);
      return names;
    },
    [data.projects, data.subjects, data.settings.modules.projetos, data.settings.modules.estudos],
  );

  const notes = useMemo(
    () => filterNotes(data.notes, { filter, tag: activeTag, query, linkedNamesOf }),
    [data.notes, filter, activeTag, query, linkedNamesOf],
  );
  const tagsWithCounts = useMemo(
    () =>
      tagCounts(
        filter === "fixadas" ? data.notes.filter((n) => n.pinned) : data.notes,
        { archived: filter === "arquivadas" },
      ),
    [data.notes, filter],
  );
  const searchPoolCount = data.notes.filter((n) =>
    filter === "arquivadas" ? isArchived(n) : !isArchived(n),
  ).length;
  const showSearch = searchPoolCount >= 8 || Boolean(query);

  /* backfill legado idempotente; nota aberta fica de fora */
  useEffect(() => {
    if (!data.settings.modules.projetos) return;
    const candidates = data.notes.filter((n) => !(sheetOpen && n.id === draft.id));
    const { notes: next, changed } = backfillNoteProjectLinks(candidates, data.projects);
    if (!changed) return;
    const byId = new Map(next.map((n) => [n.id, n]));
    update((d) => {
      d.notes = d.notes.map((n) => byId.get(n.id) ?? n);
    });
  }, [data.notes, data.projects, data.settings.modules.projetos, sheetOpen, draft.id, update]);

  /* fixar/arquivar não bumpa updatedAt: cartão não pula pro topo */
  function patchNote(note: Note, changes: Partial<Note>, toast?: string) {
    update((d) => {
      const n = d.notes.find((x) => x.id === note.id);
      if (n) Object.assign(n, changes);
    }, toast);
  }

  function openEditor(note: Note | null, template?: NoteTemplate) {
    const next: Draft = note
      ? {
          id: note.id,
          title: note.title ?? "",
          body: note.body ?? "",
          tagsText: (note.tags ?? []).join(", "),
          projectId: note.projectId ?? null,
          subjectId: note.subjectId ?? null,
        }
      : {
          id: null,
          title: template?.title ?? "",
          body: template?.body ?? "",
          tagsText: (template?.tags ?? []).join(", "),
          projectId: null,
          subjectId: null,
        };
    draftRef.current = next;
    initialDraftRef.current = next;
    createdInSessionRef.current = false;
    /* nota que já existia não é descartada por estar vazia */
    initialDiscardableRef.current = !note;
    setEditorWasNew(!note);
    setDraft(next);
    sheetOpenRef.current = true;
    setSheetOpen(true);
  }

  // vazio/modelo intocado não cria; ao fechar, descarta.
  const flushDraft = useCallback((final = false) => {
    if (!sheetOpenRef.current) return;
    const d = draftRef.current;
    const merged = mergeNoteTags(d.tagsText, d.body);
    const title = d.title.trim();
    const blank = isBlankNoteContent(title, merged.body, initialDraftRef.current.title);
    if (!d.id) {
      if (blank) return;
      const now = new Date().toISOString();
      const id = uid();
      const created: Note = {
        id,
        title: title || deriveNoteTitle("", merged.body),
        body: merged.body,
        pinned: false,
        tags: merged.tags,
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
        projectId: d.projectId,
        subjectId: d.subjectId,
      };
      if (created.title === "Sem título") created.title = "";
      draftRef.current = { ...d, id };
      createdInSessionRef.current = true;
      setDraft((prev) => ({ ...prev, id }));
      update((draftData) => draftData.notes.push(created));
      return;
    }
    const current = dataRef.current.notes.find((n) => n.id === d.id);
    if (!current) return;
    const erasedAll = !title && blank && !initialDiscardableRef.current;
    if (blank && (createdInSessionRef.current || (final && (initialDiscardableRef.current || erasedAll)))) {
      update((draftData) => {
        draftData.notes = draftData.notes.filter((n) => n.id !== d.id);
      });
      draftRef.current = { ...d, id: null };
      createdInSessionRef.current = false;
      setDraft((prev) => ({ ...prev, id: null }));
      return;
    }
    const unchanged =
      (current.title ?? "") === title &&
      (current.body ?? "") === merged.body &&
      JSON.stringify(current.tags ?? []) === JSON.stringify(merged.tags) &&
      (current.projectId ?? null) === d.projectId &&
      (current.subjectId ?? null) === d.subjectId;
    if (unchanged) return;
    const now = new Date().toISOString();
    update((draftData) => {
      const n = draftData.notes.find((x) => x.id === d.id);
      if (n) {
        Object.assign(n, {
          title,
          body: merged.body,
          tags: merged.tags,
          projectId: d.projectId,
          subjectId: d.subjectId,
          updatedAt: now,
        });
      }
    });
  }, [update]);

  const closeEditor = useCallback(() => {
    flushDraft(true);
    sheetOpenRef.current = false;
    setSheetOpen(false);
    if (createdInSessionRef.current) {
      setFilter("todas");
      setActiveTag(null);
      setQuery("");
    }
  }, [flushDraft]);

  /* onClose estável: trocar a cada tecla roubaria o foco */
  const closeEditorRef = useRef(closeEditor);
  closeEditorRef.current = closeEditor;
  const onSheetClose = useCallback(() => closeEditorRef.current(), []);

  useEffect(() => {
    if (!sheetOpen) return;
    const id = setTimeout(() => flushDraft(), 600);
    return () => clearTimeout(id);
  }, [sheetOpen, draft, flushDraft]);

  useEffect(() => () => flushDraft(true), [flushDraft]);

  /* fechar no debounce: flush manda o rascunho na hora */
  useEffect(() => {
    const flush = () => flushDraft();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushDraft();
    };
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [flushDraft]);

  function setDraftField(patch: Partial<Draft>) {
    draftRef.current = { ...draftRef.current, ...patch };
    setDraft(draftRef.current);
  }

  useEffect(() => {
    if (!openNoteId) {
      handledOpenRef.current = null;
      return;
    }
    if (handledOpenRef.current === openNoteId) return;
    const note = data.notes.find((n) => n.id === openNoteId);
    if (!note) return;
    handledOpenRef.current = openNoteId;
    onConsumeItem?.(openNoteId);
    setQuery("");
    setActiveTag(null);
    setFilter(isArchived(note) ? "arquivadas" : "todas");
    openEditor(note);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openNoteId, data.notes]);

  function toggleArchive(note: Note) {
    const archiving = !isArchived(note);
    patchNote(
      note,
      { archivedAt: archiving ? new Date().toISOString() : null },
      archiving ? "Nota arquivada" : "Nota desarquivada",
    );
  }

  function deleteNote(note: Note) {
    update((d) => {
      d.notes = d.notes.filter((x) => x.id !== note.id);
    }, "Nota excluída");
    if (draftRef.current.id === note.id) {
      sheetOpenRef.current = false;
      setSheetOpen(false);
    }
  }

  // nota fica, repetir não duplica; gasto sem valor não cria nem fecha.
  function convertNote(note: Note, kind: NoteConversionKind, fromEditor = false) {
    if (fromEditor) flushDraft();
    if (fromEditor && draftRef.current.id !== note.id) {
      update(() => {}, "Escreva alguma coisa na nota antes de converter.");
      return;
    }
    const opts = { id: uid(), createdAt: new Date().toISOString() };
    const snapshot = structuredClone(dataRef.current);
    if (fromEditor) {
      // sem isto a conversão lê o texto de antes do flush.
      const snapNote = snapshot.notes.find((n) => n.id === note.id);
      const d = draftRef.current;
      if (snapNote && d.id === note.id) {
        const merged = mergeNoteTags(d.tagsText, d.body);
        Object.assign(snapNote, {
          title: d.title.trim(), body: merged.body, tags: merged.tags,
          projectId: d.projectId, subjectId: d.subjectId,
        });
      }
    }
    const result = applyNoteConversion(snapshot, note.id, kind, opts);
    if (!result) {
      update(
        () => {},
        "Não achei um valor na nota. Escreva, por ex. R$ 40.",
      );
      return;
    }
    const kindLabel = kind === "evento" ? "compromisso" : kind;
    if (!result.created) {
      update(() => {}, `Já virou ${kindLabel}.`);
    } else {
      const name = result.kind === "gasto" ? result.item.description : result.item.title;
      update(
        (d) => {
          applyNoteConversion(d, note.id, kind, opts);
        },
        `Virou ${kindLabel}: ${name}`,
      );
    }
    if (fromEditor) closeEditor();
  }

  function toggleChecklistOnCard(note: Note, lineIndex: number) {
    patchNote(note, { body: toggleChecklistLine(note.body ?? "", lineIndex) });
  }

  const quickHasContent = !isBlankNoteContent(
    "",
    mergeNoteTags("", quickText).body,
  );

  function submitQuick() {
    const merged = mergeNoteTags("", quickText);
    if (isBlankNoteContent("", merged.body)) return;
    const now = new Date().toISOString();
    const title = deriveNoteTitle("", merged.body);
    update(
      (d) =>
        d.notes.push({
          id: uid(),
          title: title === "Sem título" ? "" : title,
          body: merged.body,
          pinned: false,
          tags: merged.tags,
          createdAt: now,
          updatedAt: now,
          archivedAt: null,
          projectId: null,
          subjectId: null,
        }),
      "Nota salva",
    );
    setQuickText("");
    setQuickOpen(false);
    setFilter("todas");
    setActiveTag(null);
    setQuery("");
  }

  const conversions = NOTE_CONVERSIONS.filter(({ kind }) =>
    kind === "evento" ? data.settings.modules.calendario
    : kind === "gasto" ? data.settings.modules.financas
    : true);
  const todayLabel = new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const templates = noteTemplates(todayLabel);

  const draftTagsPreview = [
    ...new Set([...parseTagsInput(draft.tagsText), ...extractInlineTags(draft.body).tags]),
  ];
  const draftChecklist = checklistProgress(draft.body);
  const visibleFilterTags = tagsWithCounts.slice(0, 16);
  if (activeTag && !visibleFilterTags.some(({ tag }) => tag === activeTag)) {
    const active = tagsWithCounts.find(({ tag }) => tag === activeTag);
    if (active) visibleFilterTags.push(active);
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Notas" subtitle="Suas ideias e anotações." />

      <section
        className="card animate-rise"
        aria-label="Anotar rápido"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null) && !quickText.trim()) {
            setQuickOpen(false);
          }
        }}
      >
        <Field label="Anotar">
          <textarea
            className={`input ${quickOpen ? "" : "!min-h-11"}`}
            rows={quickOpen ? 4 : 1}
            enterKeyHint="done"
            placeholder="Escreva aqui… #etiqueta"
            value={quickText}
            aria-label="Anotar rápido"
            onFocus={() => setQuickOpen(true)}
            onChange={(e) => setQuickText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submitQuick();
              }
            }}
          />
        </Field>
        {quickOpen && (
          <div className="mt-2.5 space-y-2.5">
            <VerMais label="Usar um modelo" openLabel="Esconder">
            <div className="flex flex-wrap items-center gap-1.5">
              {templates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="btn-ghost min-h-11 px-3.5 text-sm"
                  onClick={() => openEditor(null, t)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            </VerMais>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn min-h-12 px-6 text-base" disabled={!quickHasContent} onClick={submitQuick}>
                Anotar
              </button>
              <span className="text-[13px] font-semibold text-[var(--muted)]" role="status">
                {quickHasContent
                  ? <><span className="marker font-bold text-[var(--ink)]">pronto</span> · Enter anota</>
                  : quickText.trim()
                    ? "Escreva um pouco mais pra anotar"
                    : "Enter anota · Shift+Enter pula linha"}
              </span>
            </div>
          </div>
        )}
      </section>

      <section className="px-1" aria-label="Notas">
        {(showSearch || data.notes.length > 0) && (
        <div className={`flex items-end gap-2 ${showSearch ? "" : "justify-end"}`}>
          {showSearch && (
          <Field label="Buscar nas notas" className="min-w-0 flex-1">
            <span className="relative block">
              <MagnifyingGlass size={20} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--ink)] opacity-60" />
              <input
                className="input min-h-11 !pl-11"
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                placeholder="Buscar por texto ou #etiqueta…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Buscar nas notas"
              />
            </span>
          </Field>
          )}
          <button
            type="button"
            className="btn-ghost min-h-11 min-w-0 max-w-[62%] shrink-0 px-3 text-sm"
            aria-haspopup="dialog"
            onClick={() => setFilterSheet(true)}
          >
            <span className="min-w-0 truncate">Filtrar{[filter === "fixadas" ? "fixadas" : filter === "arquivadas" ? "arquivadas" : null, activeTag ? `#${activeTag}` : null].filter(Boolean).map((x) => ` · ${x}`).join("")}</span>
          </button>
        </div>
        )}
        {(filter !== "todas" || activeTag || query) && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <p className="min-w-0 flex-1 break-words text-[13px] font-semibold text-[var(--muted)]" role="status">
              Mostrando{" "}
              {[
                filter === "fixadas" ? "só as fixadas" : filter === "arquivadas" ? "só as arquivadas" : null,
                activeTag ? `com a etiqueta #${activeTag}` : null,
                query ? `com “${query}”` : null,
              ].filter(Boolean).join(", ")}
              .
            </p>
            <button
              type="button"
              className="btn-ghost min-h-11 shrink-0 px-3 text-sm"
              onClick={() => { setFilter("todas"); setActiveTag(null); setQuery(""); }}
            >
              Limpar busca e filtros
            </button>
          </div>
        )}
        {notes.length > 0 && (
          <p className="section-hand mt-3" role="status">
            <span className="marker"><span className="num">{notes.length}</span> {notes.length === 1 ? "nota" : "notas"}</span>
            {(filter !== "todas" || activeTag || query) && (
              <span className="text-base text-[var(--muted)]"> neste filtro</span>
            )}
          </p>
        )}
        {filterSheet && (
          <Sheet title="Filtrar notas" onClose={() => setFilterSheet(false)}>
            <div className="space-y-3">
              <div>
                <span className="field-label">Mostrar</span>
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar notas">
                  {FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={filter === f.id}
                      className="choice-chip inline-flex min-h-11 items-center gap-1.5"
                      onClick={() => setFilter(f.id)}
                    >
                      {filter === f.id && <Check size={15} aria-hidden />}
                      {f.id === "fixadas" && <PushPin size={14} aria-hidden />}
                      {f.id === "arquivadas" && <Archive size={14} aria-hidden />}
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              {tagsWithCounts.length > 0 && (
                <div>
                  <span className="field-label">Etiqueta</span>
                  <div className="flex flex-wrap gap-1.5" aria-label="Etiquetas">
                    {visibleFilterTags.map(({ tag, count }) => (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={activeTag === tag}
                        className="choice-chip inline-flex min-h-11 max-w-full items-center gap-1.5 break-all text-left !whitespace-normal"
                        onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                      >
                        {activeTag === tag && <Check size={15} aria-hidden />}#{tag} · {count}
                      </button>
                    ))}
                  </div>
                  {tagsWithCounts.length > visibleFilterTags.length && (
                    <p className="mt-1.5 text-[13px] font-semibold text-[var(--muted)]">
                      E mais {tagsWithCounts.length - visibleFilterTags.length}.
                      {showSearch ? " Busque com #nome." : ""}
                    </p>
                  )}
                </div>
              )}
              <p className="text-sm font-semibold text-[var(--muted)]" role="status">
                <span className="marker font-bold text-[var(--ink)]">{notes.length} {notes.length === 1 ? "nota" : "notas"}</span> com esse filtro.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" className="btn min-h-12 px-6 text-base" onClick={() => setFilterSheet(false)}>
                   Ver notas
                </button>
                {(filter !== "todas" || activeTag) && (
                  <button type="button" className="btn-ghost min-h-11 px-4"
                    onClick={() => { setFilter("todas"); setActiveTag(null); }}>
                    Limpar filtros
                  </button>
                )}
              </div>
            </div>
          </Sheet>
        )}

        {notes.length === 0 ? (
          <Empty
            icon={NoteIcon}
            accent="cream"
            text={
              query || activeTag
                ? "Nenhuma nota encontrada."
                : filter === "arquivadas"
                  ? "Nenhuma nota arquivada."
                  : filter === "fixadas"
                    ? "Nenhuma nota fixada."
                    : "Nenhuma nota ainda."
            }
            actionLabel={query || activeTag ? "Limpar busca e filtros" : filter !== "todas" ? "Ver todas as notas" : undefined}
            onAction={query || activeTag || filter !== "todas"
              ? () => { setFilter("todas"); setActiveTag(null); setQuery(""); }
              : undefined}
            hint={query || activeTag || filter !== "todas" ? undefined : "Use Anotar aqui em cima. O título vem da primeira linha."}
          />
        ) : (
          <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {notes.map((n, noteIndex) => {
              const preview = notePreview(n, 3);
              const check = checklistProgress(n.body ?? "");
              const project = data.settings.modules.projetos
                ? data.projects.find((p) => p.id === n.projectId)
                : undefined;
              const subject = data.settings.modules.estudos
                ? data.subjects.find((s) => s.id === n.subjectId)
                : undefined;
              const alreadyTask = Boolean(findTaskFromNote(data.tasks, n));
              const visibleTags = [...new Set((n.tags ?? []).map(normTag))]
                .filter((t) => t && !isInternalTag(t));
              return (
                <li
                  key={n.id}
                  onClick={() => {
                    if (window.getSelection()?.toString()) return;
                    openEditor(n);
                  }}
                  className={`sticky-note pressable animate-rise flex min-w-0 cursor-pointer flex-col text-[var(--ink)] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--ink)] ${noteIndex % 2 ? "rotate-[0.4deg]" : "-rotate-[0.4deg]"} hover:rotate-0`}
                  style={{ background: NOTE_TINTS[noteIndex % NOTE_TINTS.length], animationDelay: `${Math.min(noteIndex, 8) * 40}ms` }}
                >
                  <div className="flex items-start gap-2.5">
                    {n.pinned && (
                      <span className="icon-chip animate-pop text-[var(--ink)] opacity-75" aria-hidden>
                        <PushPin size={20} />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <h2 className="section-hand leading-snug">
                        <button
                          type="button"
                          className="line-clamp-2 min-h-11 break-words text-left"
                          aria-label={`Abrir nota ${n.pinned ? "fixada " : ""}${noteTitle(n)}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (window.getSelection()?.toString()) return;
                            openEditor(n);
                          }}
                        >
                          {noteTitle(n)}
                        </button>
                      </h2>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-semibold text-[var(--muted)]">
                        {relativeNoteDate(n.updatedAt)}
                        {n.pinned && <span className="font-bold text-[var(--ink)]">fixada</span>}
                        {isArchived(n) && <span className="marker font-bold text-[var(--ink)]">arquivada</span>}
                      </p>
                    </div>
                  </div>

                  {preview.entries.length > 0 && (
                    <div className="mt-1 break-words text-sm leading-relaxed">
                      {renderNoteLines(preview.entries, (lineIndex) => toggleChecklistOnCard(n, lineIndex))}
                      {preview.truncated && (
                        <p className="mt-0.5 text-xs font-bold text-[var(--muted)]">
                          … +{preview.hiddenLines} linha{preview.hiddenLines > 1 ? "s" : ""}
                        </p>
                      )}
                    </div>
                  )}

                  {(project || subject || visibleTags.length > 0 || check.total > 0) && (
                    <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-[var(--muted)]">
                      {project && <span className="min-w-0 max-w-full break-words">projeto: {project.name}</span>}
                      {subject && <span className="min-w-0 max-w-full break-words">estudo: {subject.name}</span>}
                      {visibleTags.slice(0, 3).map((t) => (
                        <button
                          key={t}
                          type="button"
                          className="inline-flex min-h-11 min-w-11 max-w-full items-center justify-center break-all px-1 font-semibold underline decoration-dotted decoration-[var(--pencil)] underline-offset-4"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTag(t);
                          }}
                          aria-label={`Filtrar pela etiqueta ${t}`}
                        >
                          #{t}
                        </button>
                      ))}
                      {visibleTags.length > 3 && <span>+{visibleTags.length - 3}</span>}
                      {check.total > 0 && <span>lista: {check.done} de {check.total} {check.total === 1 ? "feito" : "feitos"}</span>}
                    </p>
                  )}
                  {check.total > 0 && (
                    <div className="mt-1.5">
                      <ProgressBar label={`Lista da nota ${noteTitle(n)}: ${check.done} de ${check.total} feitos`} ratio={check.done / check.total} color="var(--viz-3)" />
                    </div>
                  )}

                  <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
                    <span className="ml-auto" onClick={(e) => e.stopPropagation()}>
                      <MenuContexto
                        label={`Mais ações da nota ${noteTitle(n)}`}
                        titulo={noteTitle(n)}
                        items={[
                          {
                            label: n.pinned ? "Desfixar" : "Fixar",
                            icon: PushPin,
                            pressed: n.pinned,
                            onClick: () => patchNote(n, { pinned: !n.pinned }),
                          },
                          ...conversions.map(({ kind, label, icon }) => {
                            const shown = kind === "tarefa" && alreadyTask ? "Já virou tarefa" : label;
                            return {
                              label: shown,
                              icon,
                              ariaLabel: `${shown}: ${noteTitle(n)}`,
                              disabled: kind === "tarefa" && alreadyTask,
                              onClick: () => convertNote(n, kind),
                            };
                          }),
                          {
                            label: isArchived(n) ? "Desarquivar" : "Arquivar",
                            icon: Archive,
                            onClick: () => toggleArchive(n),
                          },
                          {
                            label: "Excluir",
                            icon: Trash,
                            ariaLabel: `Excluir nota ${noteTitle(n)}`,
                            danger: true,
                            onClick: () => deleteNote(n),
                          },
                        ]}
                      />
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {sheetOpen && (
        <Sheet
          title={editorWasNew ? "Nova nota" : "Editar nota"}
          subtitle={
            editorWasNew
              ? "Só salva depois que você escrever."
              : sheetNote
                ? `editada ${relativeNoteDate(sheetNote.updatedAt)}`
                : undefined
          }
          onClose={onSheetClose}
        >
          <div className="space-y-2">
            <Field label="Título">
              <input
                className="input"
                placeholder="Sem título"
                value={draft.title}
                onChange={(e) => setDraftField({ title: e.target.value })}
                aria-label="Título da nota"
              />
            </Field>
            <div>
              <span className="field-label">
                Texto{draftChecklist.total > 0 ? ` · ${draftChecklist.done} de ${draftChecklist.total} feitos` : ""}
              </span>
              <NoteBodyEditor body={draft.body} onChange={(body) => setDraftField({ body })} />
            </div>
            <VerMais
              label="Etiquetas e vínculos"
              openLabel="Esconder etiquetas e vínculos"
              defaultOpen={Boolean(
                draft.projectId || draft.subjectId || (!editorWasNew && draft.tagsText),
              )}
            >
            <div className="space-y-2">
            <Field label="Etiquetas" >
              <input
                className="input"
                placeholder="Ex.: casa, #urgente"
                value={draft.tagsText}
                onChange={(e) => setDraftField({ tagsText: e.target.value })}
                aria-label="Etiquetas da nota"
              />
            </Field>
            {draftTagsPreview.length > 0 && (
              <p className="-mt-1 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[var(--muted)]" role="status">
                <span className="marker">Etiquetas:</span>{" "}
                {draftTagsPreview.map((t) => (
                  <span key={t} className="inline-flex max-w-full items-center gap-1 break-all font-bold text-[var(--ink)]">
                    #{t}
                  </span>
                ))}
              </p>
            )}
            <div className={`grid gap-2 ${data.settings.modules.projetos && data.settings.modules.estudos ? "sm:grid-cols-2" : ""}`}>
              {data.settings.modules.projetos && (
              <Field label="Projeto ligado">
                <NotebookSelect
                  value={draft.projectId ?? ""}
                  label="Projeto ligado à nota"
                  onChange={(v) => {
                    const projectId = v || null;
                    const slugs = data.projects
                      .filter((p) => p.id === projectId || p.id === draftRef.current.projectId)
                      .map((p) => slugifyName(p.name));
                    setDraftField({
                      projectId,
                      tagsText: parseTagsInput(draftRef.current.tagsText)
                        .filter((t) => !slugs.includes(t))
                        .join(", "),
                    });
                  }}
                  options={[
                    { value: "", label: "Sem projeto" },
                    ...data.projects.map((p) => ({ value: p.id, label: p.name })),
                  ]}
                />
              </Field>
              )}
              {data.settings.modules.estudos && (
              <Field label="Estudo ligado (opcional)">
                <NotebookSelect
                  value={draft.subjectId ?? ""}
                  label="Estudo ligado à nota"
                  onChange={(v) => {
                    const subjectId = v || null;
                    const slugs = data.subjects
                      .filter((s) => s.id === subjectId || s.id === draftRef.current.subjectId)
                      .map((s) => slugifyName(s.name));
                    setDraftField({
                      subjectId,
                      tagsText: parseTagsInput(draftRef.current.tagsText)
                        .filter((t) => !slugs.includes(t))
                        .join(", "),
                    });
                  }}
                  options={[
                    { value: "", label: "Sem estudo ligado" },
                    ...data.subjects.map((s) => ({ value: s.id, label: s.name })),
                  ]}
                />
              </Field>
              )}
            </div>

            </div>
            </VerMais>
            {sheetNote && isArchived(sheetNote) && (
              <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--muted)]">
                <Archive size={16} aria-hidden />
                Esta nota está arquivada.
              </p>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button type="button" className="btn min-h-12 px-6 text-base" onClick={closeEditor}>
                Fechar
              </button>
              {sheetNote && (
                <span className="ml-auto">
                  <MenuContexto
                    label={`Mais ações da nota ${noteTitle(sheetNote)}`}
                    titulo={noteTitle(sheetNote)}
                    items={[
                      {
                        label: sheetNote.pinned ? "Desfixar" : "Fixar",
                        icon: PushPin,
                        pressed: sheetNote.pinned,
                        onClick: () => patchNote(sheetNote, { pinned: !sheetNote.pinned }),
                      },
                      ...conversions.map(({ kind, label, icon }) => {
                        const shown =
                          kind === "tarefa" && findTaskFromNote(data.tasks, sheetNote)
                            ? "Já virou tarefa"
                            : label;
                        return {
                          label: shown,
                          icon,
                          ariaLabel: `${shown}: ${noteTitle(sheetNote)}`,
                          disabled: kind === "tarefa" && Boolean(findTaskFromNote(data.tasks, sheetNote)),
                          onClick: () => convertNote(sheetNote, kind, true),
                        };
                      }),
                      {
                        label: isArchived(sheetNote) ? "Desarquivar" : "Arquivar",
                        icon: Archive,
                        onClick: () => toggleArchive(sheetNote),
                      },
                      {
                        label: "Excluir nota",
                        icon: Trash,
                        ariaLabel: `Excluir nota ${noteTitle(sheetNote)}`,
                        danger: true,
                        onClick: () => deleteNote(sheetNote),
                      },
                    ]}
                  />
                </span>
              )}
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
