// fechar rodando: decorrido conta só até o teto e nasce pausado
import { completePlannedStudy } from "./foco-planejado";
import type { AppData } from "./types";
import { completeTaskFocus } from "./v30";

export const FOCUS_DRAFT_KEY = "polenca-focus-draft-v1";

// demo e conta nunca dividem o rascunho; o da demo vive só na memória
export type FocusDraftScope = "real" | "demo";

let demoDraftRaw: string | null = null;
const demoStorage: DraftStorage = {
  getItem: () => demoDraftRaw,
  setItem: (_key, value) => { demoDraftRaw = value; },
  removeItem: () => { demoDraftRaw = null; },
};

export function focusDraftKey(scope: FocusDraftScope = "real"): string {
  return scope === "demo" ? `${FOCUS_DRAFT_KEY}-demo` : FOCUS_DRAFT_KEY;
}

export const FOCUS_DRAFT_LIVE_MS = 20_000;

export interface FocusDraft {
  // Id da sessão = id do focusLog quando registrar (idempotência)
  id: string;
  taskId?: string | null;
  studyItemId?: string | null;
  goal: string;
  plannedMinutes: number;
  accumulatedSeconds: number;
  runningSince: number | null;
  startedDate: string;
  updatedAt: number;
}

type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStorage(): DraftStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function clampPlanned(minutes: number): number {
  // NaN passaria pelo max/min e envenenava teto, rascunho e log
  return Number.isFinite(minutes)
    ? Math.max(1, Math.min(120, Math.round(minutes)))
    : 25;
}

export function draftElapsedSeconds(draft: FocusDraft, now: number): number {
  const cap = clampPlanned(draft.plannedMinutes) * 60;
  const running =
    draft.runningSince == null ? 0 : Math.max(0, (now - draft.runningSince) / 1000);
  const total = Math.max(0, draft.accumulatedSeconds) + running;
  return Math.min(cap, Math.floor(total));
}

export function draftMinutes(draft: FocusDraft, now: number): number {
  return Math.floor(draftElapsedSeconds(draft, now) / 60);
}

export function freezeDraft(draft: FocusDraft, now: number): FocusDraft {
  return {
    ...draft,
    plannedMinutes: clampPlanned(draft.plannedMinutes),
    accumulatedSeconds: draftElapsedSeconds(draft, now),
    runningSince: null,
    updatedAt: now,
  };
}

export function isDraftLive(draft: FocusDraft, now: number): boolean {
  return draft.runningSince != null && now - draft.updatedAt < FOCUS_DRAFT_LIVE_MS;
}

export function parseDraft(raw: string | null): FocusDraft | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const d = parsed as Record<string, unknown>;
  if (typeof d.id !== "string" || !d.id) return null;
  if (typeof d.plannedMinutes !== "number" || !Number.isFinite(d.plannedMinutes)) return null;
  if (typeof d.accumulatedSeconds !== "number" || !Number.isFinite(d.accumulatedSeconds)) return null;
  if (typeof d.startedDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d.startedDate)) return null;
  const runningSince =
    typeof d.runningSince === "number" && Number.isFinite(d.runningSince) && d.runningSince > 0
      ? d.runningSince
      : null;
  const optionalId = (v: unknown) => (typeof v === "string" && v ? v : null);
  const plannedMinutes = clampPlanned(d.plannedMinutes);
  return {
    id: d.id,
    taskId: optionalId(d.taskId),
    studyItemId: optionalId(d.studyItemId),
    goal: typeof d.goal === "string" ? d.goal : "",
    plannedMinutes,
    accumulatedSeconds: Math.min(
      plannedMinutes * 60,
      Math.max(0, Math.floor(d.accumulatedSeconds)),
    ),
    runningSince,
    startedDate: d.startedDate,
    updatedAt:
      typeof d.updatedAt === "number" && Number.isFinite(d.updatedAt) ? d.updatedAt : 0,
  };
}

function resolveStorage(
  storage: DraftStorage | null | undefined,
  scope: FocusDraftScope,
): DraftStorage | null {
  if (storage !== undefined) return storage;
  return scope === "demo" ? demoStorage : defaultStorage();
}

export function loadDraft(
  storage?: DraftStorage | null,
  scope: FocusDraftScope = "real",
): FocusDraft | null {
  try {
    return parseDraft(resolveStorage(storage, scope)?.getItem(focusDraftKey(scope)) ?? null);
  } catch {
    return null;
  }
}

export function saveDraft(
  draft: FocusDraft,
  storage?: DraftStorage | null,
  scope: FocusDraftScope = "real",
): void {
  try {
    resolveStorage(storage, scope)?.setItem(focusDraftKey(scope), JSON.stringify(draft));
  } catch {
  }
}

// saiu rodando nesta abertura = trocou de aba; memória zerada =
// fechou o app. é isso que separa os dois
const leftRunning = new Set<string>();

export function markDraftLeftRunning(
  draft: FocusDraft,
  scope: FocusDraftScope = "real",
): void {
  if (draft.runningSince != null) leftRunning.add(`${scope}:${draft.id}`);
}

export function forgetDraftLeftRunning(
  id: string,
  scope: FocusDraftScope = "real",
): void {
  leftRunning.delete(`${scope}:${id}`);
}

export function clearDraft(
  id?: string,
  storage?: DraftStorage | null,
  scope: FocusDraftScope = "real",
): void {
  try {
    if (id && loadDraft(storage, scope)?.id !== id) return;
    resolveStorage(storage, scope)?.removeItem(focusDraftKey(scope));
    if (id) forgetDraftLeftRunning(id, scope);
    else {
      for (const key of leftRunning) {
        if (key.startsWith(`${scope}:`)) leftRunning.delete(key);
      }
    }
  } catch {
  }
}

// autoResume:false vira banner, mas a marca fica pra próxima tela
export type DraftReturn =
  | { kind: "running" | "expired" | "interrupted"; draft: FocusDraft; retryInMs: null }
  | { kind: "live"; draft: null; retryInMs: number }
  | { kind: "none"; draft: null; retryInMs: null };

export function draftOnReturn(
  now: number,
  opts: {
    currentSessionId?: string | null;
    storage?: DraftStorage | null;
    scope?: FocusDraftScope;
    autoResume?: boolean;
  } = {},
): DraftReturn {
  const scope = opts.scope ?? "real";
  const stored = loadDraft(opts.storage, scope);
  if (!stored || stored.id === opts.currentSessionId) {
    return { kind: "none", draft: null, retryInMs: null };
  }
  if (leftRunning.has(`${scope}:${stored.id}`)) {
    if (stored.runningSince == null) {
      forgetDraftLeftRunning(stored.id, scope);
    } else if (opts.autoResume !== false) {
      forgetDraftLeftRunning(stored.id, scope);
      const expired =
        draftElapsedSeconds(stored, now) >= clampPlanned(stored.plannedMinutes) * 60;
      return { kind: expired ? "expired" : "running", draft: stored, retryInMs: null };
    } else {
      return { kind: "interrupted", draft: freezeDraft(stored, now), retryInMs: null };
    }
  }
  if (isDraftLive(stored, now)) {
    return {
      kind: "live",
      draft: null,
      retryInMs: FOCUS_DRAFT_LIVE_MS - (now - stored.updatedAt) + 500,
    };
  }
  return { kind: "interrupted", draft: freezeDraft(stored, now), retryInMs: null };
}

export function registerFocusDraft(
  data: AppData,
  draft: FocusDraft,
  opts: { now?: number; minutes?: number } = {},
): { registered: boolean; minutes: number } {
  const now = opts.now ?? Date.now();
  const planned = clampPlanned(draft.plannedMinutes);
  const rawMinutes = opts.minutes ?? draftMinutes(draft, now);
  const minutes = Number.isFinite(rawMinutes)
    ? Math.max(0, Math.min(planned, Math.floor(rawMinutes)))
    : 0;
  if (minutes < 1) return { registered: false, minutes: 0 };
  if (data.focusLogs.some((l) => l.id === draft.id)) return { registered: false, minutes };

  const date = draft.startedDate;
  const createdAt = new Date(now).toISOString();
  const goal = draft.goal.trim();

  if (draft.studyItemId) {
    if (minutes >= planned) {
      const created = completePlannedStudy(data, {
        studyItemId: draft.studyItemId,
        minutes,
        date,
        logId: draft.id,
        createdAt,
        goal,
      });
      return { registered: created, minutes };
    }
    // parcial de planejado não marca cumprido (nem bloqueia o cheio depois)
    // e não cai na tarefa que por acaso ficou selecionada na tela
    const item = data.studyItems.find((i) => i.id === draft.studyItemId);
    data.focusLogs.push({
      id: draft.id,
      date,
      minutes,
      taskId: null,
      subjectId: null,
      goal: goal || item?.title || null,
      studyItemId: null,
      createdAt,
    });
    return { registered: true, minutes };
  }
  if (draft.taskId) {
    const created = completeTaskFocus(data, {
      taskId: draft.taskId,
      minutes,
      date,
      logId: draft.id,
      createdAt,
      goal: goal || undefined,
      completeTask: false,
    });
    return { registered: created, minutes };
  }
  data.focusLogs.push({
    id: draft.id,
    date,
    minutes,
    taskId: null,
    subjectId: null,
    goal: goal || null,
    studyItemId: null,
    createdAt,
  });
  return { registered: true, minutes };
}
