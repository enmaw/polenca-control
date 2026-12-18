"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toggleTask } from "@/lib/actions";
import { addDays, shortDate, todayStr } from "@/lib/dates";
import { uid, type Task } from "@/lib/types";
import { completeTaskFocus } from "@/lib/v30";
import {
  clearDraft,
  draftElapsedSeconds,
  draftMinutes,
  draftOnReturn,
  forgetDraftLeftRunning,
  freezeDraft,
  loadDraft,
  markDraftLeftRunning,
  registerFocusDraft,
  saveDraft,
  type FocusDraft,
} from "@/lib/foco-rascunho";
import { useData } from "./DataContext";
import { useViewportBox } from "./Sheet";

export interface ModoFocoProps {
  task: Task | null;
  goal?: string;
  minutes?: number;
  onExit: () => void;
}

type Phase = "pronto" | "rodando" | "pausado" | "fim";

const DURATIONS = [15, 25, 50];

function initialMinutes(minutes?: number): number {
  return minutes != null && Number.isFinite(minutes) && minutes > 0
    ? Math.max(1, Math.min(120, Math.round(minutes)))
    : 25;
}

export function ModoFoco({ task, goal, minutes, onExit }: ModoFocoProps) {
  const { data, update, notify, demo } = useData();
  // rascunho da demo vive em outra chave: nunca vaza pra conta (nem o contrário)
  const draftScope = demo ? "demo" as const : "real" as const;
  const saveScopedDraft = (d: FocusDraft) => saveDraft(d, undefined, draftScope);
  const clearScopedDraft = (id?: string) => clearDraft(id, undefined, draftScope);
  const loadScopedDraft = () => loadDraft(undefined, draftScope);
  const viewport = useViewportBox();
  const titleId = useId();

  const [duration, setDuration] = useState(() => initialMinutes(minutes));
  const [phase, setPhase] = useState<Phase>("pronto");
  const [secondsLeft, setSecondsLeft] = useState(() => initialMinutes(minutes) * 60);
  const [goalText, setGoalText] = useState(goal ?? "");
  const [completeOnFinish, setCompleteOnFinish] = useState(false);
  const [completedHere, setCompletedHere] = useState(false);
  const [summary, setSummary] = useState<{ minutes: number; natural: boolean } | null>(null);
  const [interrupted, setInterrupted] = useState<FocusDraft | null>(null);
  const [recoveredMsg, setRecoveredMsg] = useState<string | null>(null);
  const [adoptedLabel, setAdoptedLabel] = useState<string | null>(null);

  const overlayRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const continuarRef = useRef<HTMLButtonElement>(null);
  const exitRef = useRef<HTMLButtonElement>(null);
  const endAtRef = useRef<number | null>(null);
  // um logId por sessão: repetir registro não duplica.
  const logIdRef = useRef(uid());
  const registeredRef = useRef(false);
  const goalRef = useRef(goal ?? "");
  const completeRef = useRef(false);
  const dataRef = useRef(data);
  const audioRef = useRef<AudioContext | null>(null);
  const sessionRef = useRef<{
    startedDate: string;
    baseAccumulated: number;
    runningSince: number | null;
  } | null>(null);
  const sessionTaskIdRef = useRef<string | null>(task?.id ?? null);
  const sessionStudyItemIdRef = useRef<string | null>(null);
  const durationRef = useRef(duration);
  useEffect(() => { durationRef.current = duration; }, [duration]);

  useEffect(() => { dataRef.current = data; }, [data]);

  function snapshotDraft(now: number, freeze = false): FocusDraft | null {
    const s = sessionRef.current;
    if (!s) return null;
    const draft: FocusDraft = {
      id: logIdRef.current,
      taskId: sessionTaskIdRef.current,
      studyItemId: sessionStudyItemIdRef.current,
      goal: goalRef.current,
      plannedMinutes: durationRef.current,
      accumulatedSeconds: s.baseAccumulated,
      runningSince: s.runningSince,
      startedDate: s.startedDate,
      updatedAt: now,
    };
    if (freeze || s.runningSince == null) return freezeDraft(draft, now);
    return {
      ...draft,
      accumulatedSeconds: draftElapsedSeconds(draft, now),
      runningSince: now,
    };
  }

  function persistDraft(freeze = false) {
    const draft = snapshotDraft(Date.now(), freeze);
    if (draft) saveScopedDraft(draft);
  }

  function leaveDraft() {
    const draft = snapshotDraft(Date.now());
    if (!draft) return;
    saveScopedDraft(draft);
    if (draft.runningSince != null) markDraftLeftRunning(draft, draftScope);
    else forgetDraftLeftRunning(draft.id, draftScope);
  }

  function sair() {
    leaveDraft();
    onExit();
  }
  const sairRef = useRef(sair);
  useEffect(() => { sairRef.current = sair; });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      const now = Date.now();
      const stored = loadScopedDraft();
      const sameOwner =
        stored != null &&
        (stored.taskId ?? null) === (task?.id ?? null) &&
        !stored.studyItemId;
      const back = draftOnReturn(now, {
        currentSessionId: logIdRef.current,
        scope: draftScope,
        autoResume: sameOwner,
      });
      if (back.kind === "live") {
        timer = setTimeout(check, back.retryInMs);
        return;
      }
      if (back.kind === "none") return;
      const draft = back.draft;
      if (dataRef.current.focusLogs.some((l) => l.id === draft.id)) {
        clearScopedDraft(draft.id);
        return;
      }
      if (sessionRef.current) return;
      if (back.kind === "interrupted") {
        setInterrupted((prev) => prev ?? draft);
        return;
      }
      logIdRef.current = draft.id;
      registeredRef.current = false;
      sessionTaskIdRef.current = draft.taskId ?? null;
      sessionStudyItemIdRef.current = draft.studyItemId ?? null;
      goalRef.current = draft.goal;
      setGoalText(draft.goal);
      setDuration(draft.plannedMinutes);
      durationRef.current = draft.plannedMinutes;
      completeRef.current = false;
      setCompleteOnFinish(false);
      if (back.kind === "expired") {
        sessionRef.current = {
          startedDate: draft.startedDate,
          baseAccumulated: draft.plannedMinutes * 60,
          runningSince: null,
        };
        finishSession(draft.plannedMinutes, true);
        return;
      }
      const elapsed = draftElapsedSeconds(draft, now);
      const remaining = Math.max(0, draft.plannedMinutes * 60 - elapsed);
      sessionRef.current = {
        startedDate: draft.startedDate,
        baseAccumulated: elapsed,
        runningSince: now,
      };
      endAtRef.current = now + remaining * 1000;
      setSecondsLeft(remaining);
      setPhase("rodando");
      saveScopedDraft({
        ...draft,
        accumulatedSeconds: elapsed,
        runningSince: now,
        updatedAt: now,
      });
    };
    check();
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (interrupted && data.focusLogs.some((l) => l.id === interrupted.id)) {
      clearScopedDraft(interrupted.id);
      setInterrupted(null);
    }
  }, [data.focusLogs, interrupted]);

  useEffect(() => {
    if (phase !== "rodando") return;
    const id = setInterval(() => persistDraft(), 15_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") persistDraft();
    };
    const onPageHide = () => persistDraft();
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onPageHide);
      void audioRef.current?.close().catch(() => undefined);
      audioRef.current = null;
      if (dataRef.current.focusLogs.some((l) => l.id === logIdRef.current)) {
        clearScopedDraft(logIdRef.current);
      } else {
        leaveDraft();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (sessionRef.current) persistDraft(sessionRef.current.runningSince == null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goalText]);

  const liveTask = task ? data.tasks.find((t) => t.id === task.id) ?? null : null;
  const shownTask = liveTask ?? task;

  // capture na window: roda antes do Esc do Sheet/Dashboard.
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        sairRef.current();
        return;
      }
      // Ctrl+K abriria a Busca por baixo do overlay.
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key !== "Tab") return;
      const panel = overlayRef.current;
      if (!panel) return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(
          "button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex='-1'])",
        ),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!panel.contains(document.activeElement)) {
        e.preventDefault();
        e.stopPropagation();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        e.stopPropagation();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        e.stopPropagation();
        first.focus();
      }
    }
    window.addEventListener("keydown", onKey, true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, []);

  useEffect(() => {
    if (phase === "pronto") {
      if (interrupted) continuarRef.current?.focus({ preventScroll: true });
      else startRef.current?.focus({ preventScroll: true });
    }
    if (phase === "pausado") startRef.current?.focus({ preventScroll: true });
    if (phase === "fim") exitRef.current?.focus({ preventScroll: true });
  }, [phase, completedHere, interrupted]);

  function remainingSeconds(): number {
    if (endAtRef.current == null) return secondsLeft;
    return Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000));
  }

  function beep() {
    try {
      const ctx = audioRef.current ?? new AudioContext();
      audioRef.current = ctx;
      void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch {
    }
  }

  function register(minutesToLog: number) {
    if (minutesToLog < 1 || registeredRef.current) return;
    registeredRef.current = true;
    const logId = logIdRef.current;
    const now = Date.now();
    const date = sessionRef.current?.startedDate ?? todayStr();
    const createdAt = new Date(now).toISOString();
    const sessionTaskId = sessionTaskIdRef.current;
    if (sessionTaskId && task && sessionTaskId === task.id && completeRef.current) {
      const willComplete = dataRef.current.tasks.some(
        (t) => t.id === task.id && !t.done,
      );
      update((draft) => {
        completeTaskFocus(draft, {
          taskId: sessionTaskId,
          minutes: minutesToLog,
          date,
          logId,
          createdAt,
          goal: goalRef.current.trim() || undefined,
          completeTask: true,
        });
      });
      if (willComplete) setCompletedHere(true);
    } else {
      const draft = snapshotDraft(now) ?? {
        id: logId,
        taskId: sessionTaskId,
        studyItemId: sessionStudyItemIdRef.current,
        goal: goalRef.current,
        plannedMinutes: durationRef.current,
        accumulatedSeconds: minutesToLog * 60,
        runningSince: null,
        startedDate: date,
        updatedAt: now,
      };
      update((d) => {
        registerFocusDraft(d, draft, { minutes: minutesToLog, now });
      });
    }
  }

  function finishSession(minutesToLog: number, natural: boolean) {
    endAtRef.current = null;
    register(minutesToLog);
    clearScopedDraft(logIdRef.current);
    sessionRef.current = null;
    setSummary({ minutes: minutesToLog, natural });
    setPhase("fim");
    if (natural) {
      setSecondsLeft(0);
      beep();
      if (!demo && "Notification" in window && Notification.permission === "granted") {
        try {
          new Notification("Foco concluído", {
            body: `${minutesToLog} minutos registrados.`,
          });
        } catch {
        }
      }
    }
  }

  useEffect(() => {
    if (phase !== "rodando") return;
    const tick = () => {
      const left = remainingSeconds();
      if (left <= 0) finishSession(duration, true);
      else setSecondsLeft(left);
    };
    tick();
    const id = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, duration]);

  function startPause() {
    const now = Date.now();
    if (phase === "rodando") {
      const draft = snapshotDraft(now, true);
      if (sessionRef.current && draft) {
        sessionRef.current.baseAccumulated = draft.accumulatedSeconds;
        sessionRef.current.runningSince = null;
        saveScopedDraft(draft);
      }
      setSecondsLeft(remainingSeconds());
      endAtRef.current = null;
      setPhase("pausado");
      return;
    }
    if (phase === "fim") return;
    if (phase === "pronto" && interrupted) return;
    try {
      audioRef.current ??= new AudioContext();
      void audioRef.current.resume();
    } catch {
    }
    if (!sessionRef.current) {
      sessionRef.current = {
        startedDate: todayStr(),
        baseAccumulated: Math.max(0, duration * 60 - secondsLeft),
        runningSince: now,
      };
    } else {
      sessionRef.current.runningSince = now;
    }
    persistDraft();
    endAtRef.current = now + secondsLeft * 1000;
    setPhase("rodando");
  }

  function continuarInterrompida() {
    if (!interrupted) return;
    const draft = interrupted;
    logIdRef.current = draft.id;
    registeredRef.current = false;
    sessionTaskIdRef.current = draft.taskId ?? null;
    sessionStudyItemIdRef.current = draft.studyItemId ?? null;
    sessionRef.current = {
      startedDate: draft.startedDate,
      baseAccumulated: draft.accumulatedSeconds,
      runningSince: null,
    };
    const sameOwner =
      (draft.taskId ?? null) === (task?.id ?? null) && !draft.studyItemId;
    setAdoptedLabel(
      sameOwner
        ? null
        : draft.goal.trim() ||
            data.tasks.find((t) => t.id === draft.taskId)?.title ||
            data.studyItems.find((i) => i.id === draft.studyItemId)?.title ||
            "Foco",
    );
    completeRef.current = false;
    setCompleteOnFinish(false);
    setDuration(draft.plannedMinutes);
    durationRef.current = draft.plannedMinutes;
    setSecondsLeft(Math.max(0, draft.plannedMinutes * 60 - draft.accumulatedSeconds));
    setGoalText(draft.goal);
    goalRef.current = draft.goal;
    setPhase("pausado");
    saveScopedDraft(draft);
    forgetDraftLeftRunning(draft.id, draftScope);
    setInterrupted(null);
    setRecoveredMsg(null);
  }

  function registrarInterrompida() {
    if (!interrupted) return;
    const draft = interrupted;
    const minutes = draftMinutes(draft, Date.now());
    if (minutes >= 1) {
      update((d) => {
        registerFocusDraft(d, draft);
      });
      setRecoveredMsg(`sessão registrada: ${minutes} min`);
    }
    clearScopedDraft(draft.id);
    setInterrupted(null);
  }

  function descartarInterrompida() {
    if (!interrupted) return;
    const draft = interrupted;
    clearScopedDraft(draft.id);
    setInterrupted(null);
    notify("Sessão descartada", () => {
      if (loadScopedDraft()) return;
      saveScopedDraft(draft);
      setInterrupted(draft);
    });
  }

  function encerrar() {
    if (phase !== "rodando" && phase !== "pausado") return;
    const left = remainingSeconds();
    setSecondsLeft(left);
    const elapsedMin = Math.floor((duration * 60 - left) / 60);
    finishSession(elapsedMin, false);
  }

  function focarDeNovo() {
    logIdRef.current = uid();
    registeredRef.current = false;
    sessionRef.current = null;
    sessionTaskIdRef.current = task?.id ?? null;
    sessionStudyItemIdRef.current = null;
    setAdoptedLabel(null);
    setRecoveredMsg(null);
    setGoalText(goal ?? "");
    goalRef.current = goal ?? "";
    completeRef.current = false;
    setCompleteOnFinish(false);
    setCompletedHere(false);
    setSummary(null);
    setSecondsLeft(duration * 60);
    setPhase("pronto");
  }

  function concluirAgora() {
    if (!task) return;
    update((draft) => {
      const draftTask = draft.tasks.find((t) => t.id === task.id);
      /* Só conclui: se já concluiu fora daqui, toggleTask reabriria. */
      if (!draftTask || draftTask.done) return;
      toggleTask(draft, task.id);
      const done = draft.tasks.find((t) => t.id === task.id);
      if (done) done.pinned = false;
    });
    setCompletedHere(true);
  }

  function chooseDuration(next: number) {
    if (phase !== "pronto") return;
    setDuration(next);
    setSecondsLeft(next * 60);
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const ratio = Math.max(0, Math.min(1, 1 - secondsLeft / (duration * 60)));
  const durations = DURATIONS.includes(duration)
    ? DURATIONS
    : [...DURATIONS, duration].sort((a, b) => a - b);

  const metaParts: string[] = [];
  if (shownTask?.dueDate) {
    const today = todayStr();
    const when =
      shownTask.dueDate < today
        ? `atrasada · ${shortDate(shownTask.dueDate)}`
        : shownTask.dueDate === today
          ? "para hoje"
          : shownTask.dueDate === addDays(today, 1)
            ? "para amanhã"
            : `para ${shortDate(shownTask.dueDate)}`;
    metaParts.push(shownTask.dueTime ? `${when} às ${shownTask.dueTime}` : when);
  }
  if (shownTask && shownTask.subtasks.length > 0) {
    const doneCount = shownTask.subtasks.filter((s) => s.done).length;
    metaParts.push(`${doneCount} de ${shownTask.subtasks.length} partes feitas`);
  }
  if (shownTask?.priority === "alta" && !shownTask.done) metaParts.push("prioridade alta");

  const goalMeta =
    !adoptedLabel && task && goal?.trim() && goal.trim() !== shownTask?.title
      ? goal.trim()
      : null;
  const canComplete = Boolean(!adoptedLabel && task && liveTask && !liveTask.done);
  const interruptedMinutes = interrupted ? draftMinutes(interrupted, Date.now()) : 0;
  const interruptedLabel = interrupted
    ? interrupted.goal.trim() ||
      data.tasks.find((t) => t.id === interrupted.taskId)?.title ||
      data.studyItems.find((i) => i.id === interrupted.studyItemId)?.title ||
      "foco"
    : "";
  const chipText =
    phase === "pronto"
      ? "pronto"
      : phase === "rodando"
        ? "focando"
        : phase === "pausado"
          ? "pausado"
          : summary?.natural
            ? "tempo cumprido"
            : "encerrada";
  const statusText =
    phase === "fim" && summary
      ? summary.minutes >= 1
        ? `${summary.natural ? "Tempo cumprido" : "Sessão encerrada"}. ${summary.minutes} min registrados.${completedHere ? " Tarefa concluída." : ""}`
        : "Sessão encerrada. Menos de 1 min, nada registrado."
      : phase === "rodando"
        ? "Pode sair e voltar: o tempo continua correndo."
        : phase === "pausado"
          ? "Pausado. O tempo focado está salvo."
          : "Pronto pra começar.";

  if (typeof document === "undefined") return null;

  /* portal no body: transform ancestral prenderia o fixed */
  return createPortal(
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[70] box-border flex flex-col overflow-hidden text-[var(--ink)]"
      style={{
        ...(viewport ? { height: viewport.height, top: viewport.top, bottom: "auto" as const } : null),
        backgroundColor: "var(--bg)",
        backgroundImage: "radial-gradient(var(--dot) 1.35px, transparent 1.5px)",
        backgroundSize: "30px 30px",
        paddingTop: "max(1rem, env(safe-area-inset-top))",
        paddingBottom: "max(1rem, env(safe-area-inset-bottom))",
        paddingLeft: "max(1rem, env(safe-area-inset-left))",
        paddingRight: "max(1rem, env(safe-area-inset-right))",
      }}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col">
        <div className="flex shrink-0 items-center justify-between gap-3">
          <span className="marker font-display text-[22px] leading-none">modo foco</span>
          <button
            ref={exitRef}
            type="button"
            className="btn-ghost min-h-11 px-4"
            onClick={sair}
            aria-label="Sair do modo foco (Esc)"
          >
            Sair <span aria-hidden className="hidden font-semibold text-[var(--muted)] sm:inline">(Esc)</span>
          </button>
        </div>

        <main className="animate-rise flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain text-center motion-reduce:animate-none">
          <div className="m-auto w-full max-w-xl py-6 sm:py-8">
            {interrupted && (
              <div
                role="status"
                className="mb-6 border-b border-dashed border-[var(--pencil)] pb-4"
              >
                <p className="break-words px-1 text-sm font-semibold leading-relaxed">
                  <span className="marker font-bold">sessão interrompida</span>
                  {": "}
                  {interruptedMinutes >= 1
                    ? `${interruptedMinutes} min`
                    : "menos de 1 min"}
                  {" de "}
                  {interruptedLabel}
                </p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  <button ref={continuarRef} type="button" className="btn min-h-12 px-5 text-base" onClick={continuarInterrompida}>
                    Continuar
                  </button>
                  {interruptedMinutes >= 1 && (
                    <button type="button" className="btn-ghost min-h-11 px-4" onClick={registrarInterrompida}>
                      Registrar parcial
                    </button>
                  )}
                  <button type="button" className="btn-ghost min-h-11 px-4" onClick={descartarInterrompida}>
                    Descartar sessão
                  </button>
                </div>
              </div>
            )}
            {recoveredMsg && !interrupted && (
              <p role="status" className="mb-6 text-sm font-semibold text-[var(--muted)]">
                <span className="marker font-bold text-[var(--ink)]">{recoveredMsg}</span>
              </p>
            )}
            <h2
              id={titleId}
              className="text-balance break-words font-display text-2xl leading-tight sm:text-3xl"
            >
              {adoptedLabel ?? (shownTask ? shownTask.title : "Foco")}
            </h2>
            {goalMeta && (
              <p className="mt-2 break-words text-base font-semibold text-[var(--muted)]">
                {goalMeta}
              </p>
            )}
            {!adoptedLabel && metaParts.length > 0 && (
              <p className="mt-1.5 text-sm font-semibold text-[var(--muted)]">
                {metaParts.join(" · ")}
              </p>
            )}

            {!task && (
              <label className="mx-auto mt-5 block max-w-md text-left">
                <span className="field-label">Objetivo da sessão</span>
                <input
                  className="input min-h-11 text-center"
                  placeholder="Ex.: revisar frações"
                  value={goalText}
                  disabled={phase === "fim"}
                  onChange={(e) => {
                    setGoalText(e.target.value);
                    goalRef.current = e.target.value;
                  }}
                  aria-label="Objetivo da sessão de foco"
                />
              </label>
            )}

            <div
              className="relative mx-auto mt-7 flex h-56 w-56 items-center justify-center sm:h-64 sm:w-64"
              role="timer"
              aria-label={
                phase === "fim" && summary?.natural
                  ? "Tempo cumprido"
                  : `${chipText}: faltam ${mm} minutos e ${ss} segundos`
              }
            >
              <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
                <circle cx="60" cy="60" r="52" fill="var(--card)" stroke="var(--pencil)"
                  strokeWidth="1.6" strokeDasharray="3 5" strokeLinecap="round" />
                <circle cx="60" cy="60" r="52" fill="none"
                  stroke="var(--viz-6)" strokeWidth="9" strokeLinecap="round" opacity="0.55"
                  strokeDasharray={`${ratio * 326.7} 326.7`}
                  transform="rotate(2 60 60)"
                  className="transition-[stroke-dasharray] duration-500 motion-reduce:transition-none" />
                <circle cx="60" cy="60" r="52" fill="none"
                  stroke="var(--peach)" strokeWidth="2.2" strokeLinecap="round"
                  strokeDasharray={`${ratio * 326.7} 326.7`}
                  className="transition-[stroke-dasharray] duration-500 motion-reduce:transition-none" />
              </svg>
              <div className="relative flex flex-col items-center justify-center gap-2">
                <span className="num text-6xl leading-none sm:text-7xl">
                  {mm}:{ss}
                </span>
                <span
                  aria-hidden
                  className={`chip ${phase === "fim" ? "animate-pop bg-[var(--mint-soft)] text-[var(--mint)]" : "bg-[var(--peach-soft)] text-[var(--peach)]"}`}
                >
                  {chipText}
                </span>
              </div>
            </div>

            <p className="mt-6 text-sm font-semibold text-[var(--muted)]">
              {phase === "pronto" ? "quanto tempo de foco?" : "duração desta sessão"}
            </p>
            <div
              className="mt-2 flex flex-wrap justify-center gap-1.5"
              role="group"
              aria-label="Duração da sessão"
            >
              {durations.map((m) => (
                <button
                  key={m}
                  type="button"
                  className="choice-chip min-h-11 px-4 disabled:cursor-not-allowed disabled:opacity-60"
                  aria-pressed={duration === m}
                  aria-label={`${m} minutos de foco`}
                  disabled={phase !== "pronto"}
                  onClick={() => chooseDuration(m)}
                >
                  {m} min
                </button>
              ))}
            </div>

            {phase !== "fim" ? (
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button
                  ref={startRef}
                  type="button"
                  className="btn min-h-12 min-w-40 px-7 text-base"
                  onClick={startPause}
                  aria-pressed={phase === "rodando"}
                  disabled={Boolean(interrupted) && phase === "pronto"}
                  aria-label={
                    interrupted && phase === "pronto"
                      ? "Começar (decida a sessão interrompida antes)"
                      : undefined
                  }
                >
                  {phase === "rodando" ? "Pausar" : phase === "pausado" ? "Continuar" : "Começar"}
                </button>
                <button
                  type="button"
                  className="btn-ghost min-h-12 px-5"
                  onClick={encerrar}
                  disabled={phase === "pronto"}
                  aria-label={phase === "pronto" ? "Encerrar (comece a sessão antes)" : "Encerrar e registrar a sessão"}
                >
                  Encerrar
                </button>
              </div>
            ) : (
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button type="button" className="btn min-h-12 min-w-40 px-7 text-base" onClick={focarDeNovo}>
                  Focar de novo
                </button>
                {canComplete && !completedHere && (
                  <button type="button" className="btn-ghost min-h-12 px-5" onClick={concluirAgora}>
                    Concluir a tarefa agora
                  </button>
                )}
              </div>
            )}

            {phase !== "fim" && canComplete && (
              <label className="mt-4 flex min-h-11 cursor-pointer items-center justify-center gap-2.5 px-2 text-center font-semibold leading-snug">
                <input
                  type="checkbox"
                  className="check-note"
                  checked={completeOnFinish}
                  onChange={(e) => {
                    setCompleteOnFinish(e.target.checked);
                    completeRef.current = e.target.checked;
                  }}
                />
                <span>Concluir a tarefa ao terminar a sessão</span>
              </label>
            )}
            {phase === "fim" && completedHere && (
              <p className="mt-4">
                <span className="marker font-display text-[22px] leading-none">tarefa concluída</span>
              </p>
            )}

            <p
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="mt-4 break-words px-2 text-base font-semibold leading-relaxed text-[var(--muted)]"
            >
              {phase === "fim" ? <span className="marker text-[var(--ink)]">{statusText}</span> : statusText}
            </p>
          </div>
        </main>
      </div>
    </div>,
    document.body,
  );
}
