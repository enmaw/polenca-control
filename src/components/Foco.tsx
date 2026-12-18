"use client";

import { useEffect, useRef, useState } from "react";
import { todayStr } from "@/lib/dates";
import { uid } from "@/lib/types";
import type { FocusSeed } from "@/lib/foco-planejado";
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
  type FocusDraftScope,
} from "@/lib/foco-rascunho";
import {
  Timer,
} from "./icons";
import { useData } from "./DataContext";
import { NotebookSelect, SectionTitle, VerMais } from "./ui";

const PREFS_KEY = "polenca-pomodoro";
let demoPrefs: Prefs | null = null;

interface Prefs {
  focusMin: number;
  breakMin: number;
}

let breakAway: {
  scope: FocusDraftScope;
  endsAt: number;
  prefs: Prefs;
  goal: string;
  taskId: string;
} | null = null;

function loadPrefs(demo: boolean): Prefs {
  if (demo) return demoPrefs ?? { focusMin: 25, breakMin: 5 };
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as Partial<Prefs>;
    const clamp = (v: unknown, max: number, fallback: number) =>
      typeof v === "number" && Number.isFinite(v)
        ? Math.max(1, Math.min(max, Math.round(v)))
        : fallback;
    return {
      focusMin: clamp(raw.focusMin, 120, 25),
      breakMin: clamp(raw.breakMin, 60, 5),
    };
  } catch {
    return { focusMin: 25, breakMin: 5 };
  }
}

function beep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    osc.frequency.value = 880;
    osc.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
    osc.onended = () => void ctx.close().catch(() => undefined);
  } catch {
  }
}

export function Foco({ initialGoal = "", seed = null }: { initialGoal?: string; seed?: (FocusSeed & { nonce: number }) | null } = {}) {
  const { data, update, notify, demo } = useData();
  // rascunho da demo vive em outra chave: nunca vaza pra conta (nem o contrário)
  const draftScope = demo ? "demo" as const : "real" as const;
  const saveScopedDraft = (d: FocusDraft) => saveDraft(d, undefined, draftScope);
  const clearScopedDraft = (id?: string) => clearDraft(id, undefined, draftScope);
  const loadScopedDraft = () => loadDraft(undefined, draftScope);
  const [prefs, setPrefs] = useState<Prefs>({ focusMin: 25, breakMin: 5 });
  const [phase, setPhase] = useState<"foco" | "pausa">("foco");
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [taskId, setTaskId] = useState<string>("");
  const [goal, setGoal] = useState(initialGoal);
  const [studyItemId, setStudyItemId] = useState<string | null>(null);
  const [interrupted, setInterrupted] = useState<FocusDraft | null>(null);
  useEffect(() => { if (initialGoal) setGoal(initialGoal); }, [initialGoal]);
  const endAt = useRef<number | null>(null);
  const startBtnRef = useRef<HTMLButtonElement>(null);
  // um id do começar ao registrar: repetir nunca duplica.
  const sessionRef = useRef<{
    id: string;
    startedDate: string;
    baseAccumulated: number;
    runningSince: number | null;
  } | null>(null);
  const dataRef = useRef(data);
  useEffect(() => { dataRef.current = data; }, [data]);
  const goalRef = useRef(goal);
  const taskIdRef = useRef(taskId);
  const studyItemIdRef = useRef(studyItemId);
  const prefsRef = useRef(prefs);
  const phaseRef = useRef(phase);
  const runningRef = useRef(running);
  useEffect(() => { phaseRef.current = phase; }, [phase]);
  useEffect(() => { runningRef.current = running; }, [running]);
  useEffect(() => { goalRef.current = goal; }, [goal]);
  useEffect(() => { taskIdRef.current = taskId; }, [taskId]);
  useEffect(() => { studyItemIdRef.current = studyItemId; }, [studyItemId]);
  useEffect(() => { prefsRef.current = prefs; }, [prefs]);
  useEffect(() => {
    if (sessionRef.current) persistDraft(sessionRef.current.runningSince == null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal, taskId, studyItemId, prefs]);

  function snapshotDraft(now: number, freeze = false): FocusDraft | null {
    const s = sessionRef.current;
    if (!s) return null;
    // encurtar duração não corta o já focado.
    const rawElapsed =
      s.baseAccumulated +
      (s.runningSince == null ? 0 : Math.max(0, (now - s.runningSince) / 1000));
    const draft: FocusDraft = {
      id: s.id,
      taskId: taskIdRef.current || null,
      studyItemId: studyItemIdRef.current,
      goal: goalRef.current,
      plannedMinutes: Math.max(
        prefsRef.current.focusMin,
        Math.ceil(rawElapsed / 60),
      ),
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

  useEffect(() => {
    if (!seed) return;
    const current = snapshotDraft(Date.now(), true);
    if (current) {
      saveScopedDraft(current);
      forgetDraftLeftRunning(current.id, draftScope);
      sessionRef.current = null;
      setInterrupted((prev) => prev ?? current);
    }
    setGoal(seed.goal);
    setTaskId("");
    setStudyItemId(seed.studyItemId);
    setPhase("foco");
    setRunning(false);
    endAt.current = null;
    setPrefs((p) => ({ ...p, focusMin: seed.minutes }));
    setSecondsLeft(seed.minutes * 60);
    requestAnimationFrame(() => startBtnRef.current?.focus({ preventScroll: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed?.nonce]);

  useEffect(() => {
    const p = loadPrefs(demo);
    setPrefs(p);
    setSecondsLeft(p.focusMin * 60);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      const now = Date.now();
      const back = draftOnReturn(now, {
        currentSessionId: sessionRef.current?.id,
        scope: draftScope,
        autoResume: !seed,
      });
      if (back.kind === "live") {
        timer = setTimeout(check, back.retryInMs);
        return;
      }
      if (back.kind !== "none" || seed) {
        if (breakAway?.scope === draftScope) breakAway = null;
      }
      if (back.kind === "none") {
        if (breakAway?.scope === draftScope) {
          const away = breakAway;
          breakAway = null;
          setGoal(away.goal);
          setTaskId(away.taskId);
          setPrefs(away.prefs);
          const left = Math.round((away.endsAt - now) / 1000);
          if (left > 0) {
            setPhase("pausa");
            endAt.current = away.endsAt;
            setSecondsLeft(left);
            setRunning(true);
          } else {
            setPhase("foco");
            setSecondsLeft(away.prefs.focusMin * 60);
          }
        }
        return;
      }
      const draft = back.draft;
      // já registrada em outra tela: não retoma nem registra de novo
      if (dataRef.current.focusLogs.some((l) => l.id === draft.id)) {
        clearScopedDraft(draft.id);
        return;
      }
      if (sessionRef.current) return;
      if (back.kind === "interrupted") {
        setInterrupted((prev) => prev ?? draft);
        return;
      }
      if (back.kind === "expired") {
        const minutes = draft.plannedMinutes;
        update(
          (d) => {
            registerFocusDraft(d, draft, { minutes, now });
          },
          draft.studyItemId
            ? `Estudo cumprido: ${minutes} min registrados`
            : `Foco concluído: ${minutes} min registrados`,
        );
        clearScopedDraft(draft.id);
        setGoal(draft.goal);
        setTaskId(draft.taskId ?? "");
        setStudyItemId(null);
        setPrefs((p) => ({ ...p, focusMin: minutes }));
        setPhase("pausa");
        endAt.current = null;
        setRunning(false);
        setSecondsLeft(loadPrefs(demo).breakMin * 60);
        return;
      }
      const elapsed = draftElapsedSeconds(draft, now);
      const remaining = Math.max(0, draft.plannedMinutes * 60 - elapsed);
      sessionRef.current = {
        id: draft.id,
        startedDate: draft.startedDate,
        baseAccumulated: elapsed,
        runningSince: now,
      };
      setGoal(draft.goal);
      setTaskId(draft.taskId ?? "");
      setStudyItemId(draft.studyItemId ?? null);
      setPrefs((p) => ({ ...p, focusMin: draft.plannedMinutes }));
      setPhase("foco");
      endAt.current = now + remaining * 1000;
      setSecondsLeft(remaining);
      setRunning(true);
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
    if (!running || phase !== "foco") return;
    const id = setInterval(() => persistDraft(), 15_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, phase]);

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
      const s = sessionRef.current;
      if (s && dataRef.current.focusLogs.some((l) => l.id === s.id)) {
        clearScopedDraft(s.id);
      } else {
        const draft = snapshotDraft(Date.now());
        if (draft) {
          saveScopedDraft(draft);
          if (draft.runningSince != null) markDraftLeftRunning(draft, draftScope);
          else forgetDraftLeftRunning(draft.id, draftScope);
        }
      }
      if (phaseRef.current === "pausa" && runningRef.current && endAt.current) {
        breakAway = {
          scope: draftScope,
          endsAt: endAt.current,
          prefs: prefsRef.current,
          goal: goalRef.current,
          taskId: taskIdRef.current,
        };
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openTasks = data.tasks.filter((t) => !t.done && t.list === "geral");
  const top3 = openTasks.filter((t) => t.pinned);
  const taskOptions = [...top3, ...openTasks.filter((t) => !t.pinned)].slice(0, 12);
  const selectedTask = taskId ? data.tasks.find((t) => t.id === taskId) : undefined;
  const selectedMissing = Boolean(taskId) && !taskOptions.some((t) => t.id === taskId);

  function savePrefs(rawNext: Prefs) {
    const next: Prefs = {
      focusMin: Math.max(1, Math.min(120, Math.round(rawNext.focusMin) || 25)),
      breakMin: Math.max(1, Math.min(60, Math.round(rawNext.breakMin) || 5)),
    };
    // trocar duração pausado reinicia; rascunho velho não ressuscita.
    if (!running && phase === "foco" && next.focusMin !== prefs.focusMin && sessionRef.current) {
      clearScopedDraft(sessionRef.current.id);
      sessionRef.current = null;
    }
    setPrefs(next);
    try {
      const toSave = next.focusMin === prefs.focusMin
        ? { ...next, focusMin: loadPrefs(demo).focusMin }
        : next;
      if (demo) demoPrefs = toSave;
      else localStorage.setItem(PREFS_KEY, JSON.stringify(toSave));
    } catch {
    }
    if (!running && phase === "foco" && next.focusMin !== prefs.focusMin) {
      setSecondsLeft(next.focusMin * 60);
    }
    if (!running && phase === "pausa" && next.breakMin !== prefs.breakMin) {
      setSecondsLeft(next.breakMin * 60);
    }
  }

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      if (endAt.current == null) return;
      const left = Math.max(0, Math.round((endAt.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left <= 0) {
        setRunning(false);
        endAt.current = null;
        beep();
        if (phase === "foco") {
          const minutes = prefs.focusMin;
          const draft = snapshotDraft(Date.now()) ?? {
            id: uid(),
            taskId: taskId || null,
            studyItemId,
            goal,
            plannedMinutes: minutes,
            accumulatedSeconds: minutes * 60,
            runningSince: null,
            startedDate: todayStr(),
            updatedAt: Date.now(),
          };
          update(
            (d) => {
              registerFocusDraft(d, draft, { minutes });
            },
            studyItemId
              ? `Estudo cumprido: ${minutes} min registrados`
              : `Foco concluído: ${minutes} min registrados`,
          );
          clearScopedDraft(draft.id);
          sessionRef.current = null;
          setStudyItemId(null);
          if (!demo && "Notification" in window && Notification.permission === "granted") {
            try {
              new Notification("Foco concluído", {
                body: `${minutes} minutos. Hora da pausa de ${prefs.breakMin} min.`, icon: "/icon.svg", badge: "/icon.svg", tag: "foco-concluido",
              });
            } catch {
            }
          }
          setPhase("pausa");
          setSecondsLeft(prefs.breakMin * 60);
        } else {
          setPhase("foco");
          setSecondsLeft(prefs.focusMin * 60);
        }
      }
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, phase]);

  function startPause() {
    const now = Date.now();
    if (running) {
      const draft = snapshotDraft(now, true);
      if (sessionRef.current && draft) {
        sessionRef.current.baseAccumulated = draft.accumulatedSeconds;
        sessionRef.current.runningSince = null;
        saveScopedDraft(draft);
      }
      setRunning(false);
      endAt.current = null;
      return;
    }
    /* com interrompida aguardando, começar outra apagaria o rascunho */
    if (phase === "foco" && interrupted) return;
    if (phase === "foco") {
      if (!sessionRef.current) {
        sessionRef.current = {
          id: uid(),
          startedDate: todayStr(),
          baseAccumulated: Math.max(0, prefs.focusMin * 60 - secondsLeft),
          runningSince: now,
        };
      } else {
        sessionRef.current.runningSince = now;
      }
      persistDraft();
    }
    endAt.current = now + secondsLeft * 1000;
    setRunning(true);
  }

  function continuarInterrompida() {
    if (!interrupted) return;
    const draft = interrupted;
    sessionRef.current = {
      id: draft.id,
      startedDate: draft.startedDate,
      baseAccumulated: draft.accumulatedSeconds,
      runningSince: null,
    };
    setGoal(draft.goal);
    setTaskId(draft.taskId ?? "");
    setStudyItemId(draft.studyItemId ?? null);
    setPrefs((p) => ({ ...p, focusMin: draft.plannedMinutes }));
    setPhase("foco");
    setRunning(false);
    endAt.current = null;
    setSecondsLeft(Math.max(0, draft.plannedMinutes * 60 - draft.accumulatedSeconds));
    saveScopedDraft(draft);
    forgetDraftLeftRunning(draft.id, draftScope);
    setInterrupted(null);
    requestAnimationFrame(() => startBtnRef.current?.focus({ preventScroll: true }));
  }

  function registrarInterrompida() {
    if (!interrupted) return;
    const draft = interrupted;
    const minutes = draftMinutes(draft, Date.now());
    if (minutes >= 1) {
      update(
        (d) => {
          registerFocusDraft(d, draft);
        },
        `Sessão registrada: ${minutes} min`,
      );
    }
    clearScopedDraft(draft.id);
    setInterrupted(null);
    requestAnimationFrame(() => startBtnRef.current?.focus({ preventScroll: true }));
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
    requestAnimationFrame(() => startBtnRef.current?.focus({ preventScroll: true }));
  }

  const started = running || phase === "pausa" || secondsLeft < (phase === "foco" ? prefs.focusMin : prefs.breakMin) * 60;
  function encerrar() {
    if (!started) return;
    const now = Date.now();
    const draft = phase === "foco" ? snapshotDraft(now, true) : null;
    const elapsedMin = draft
      ? draftMinutes(draft, now)
      : phase === "foco"
        ? Math.floor((prefs.focusMin * 60 - secondsLeft) / 60)
        : 0;
    setRunning(false);
    endAt.current = null;
    setPhase("foco");
    setSecondsLeft(prefs.focusMin * 60);
    if (elapsedMin >= 1) {
      const toRegister: FocusDraft = draft ?? {
        id: uid(),
        taskId: taskId || null,
        studyItemId,
        goal,
        plannedMinutes: prefs.focusMin,
        accumulatedSeconds: elapsedMin * 60,
        runningSince: null,
        startedDate: todayStr(),
        updatedAt: now,
      };
      update(
        (d) => {
          registerFocusDraft(d, toRegister, { minutes: elapsedMin });
        },
        `Sessão salva: ${elapsedMin} min`,
      );
    }
    if (phase === "foco" && elapsedMin < 1) {
      notify("Menos de 1 min. Nada foi registrado.");
    }
    if (draft) clearScopedDraft(draft.id);
    sessionRef.current = null;
  }

  const interruptedMinutes = interrupted ? draftMinutes(interrupted, Date.now()) : 0;
  const interruptedLabel = interrupted
    ? interrupted.goal.trim() ||
      data.tasks.find((t) => t.id === interrupted.taskId)?.title ||
      data.studyItems.find((i) => i.id === interrupted.studyItemId)?.title ||
      "foco"
    : "";
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const total = (phase === "foco" ? prefs.focusMin : prefs.breakMin) * 60;
  const ratio = total > 0 ? 1 - secondsLeft / total : 0;
  const chipText =
    phase === "pausa"
      ? running ? "pausando" : started ? "pausa pausada" : "pausa"
      : running ? "focando" : started ? "pausado" : "pronto";

  return (
    <section className="card widget-card animate-rise h-full min-w-0 scroll-mb-44" aria-label="Foco">
      <SectionTitle icon={Timer} accent="peach">Foco</SectionTitle>

      {interrupted && (
        <div
          role="status"
          className="mb-3 border-b border-dashed border-[var(--pencil)] pb-3"
        >
          <p className="break-words text-sm font-semibold">
            <span className="marker font-bold">Sessão interrompida</span>
            {": "}
            {interruptedMinutes >= 1 ? `${interruptedMinutes} min` : "menos de 1 min"}
            {" de "}
            {interruptedLabel}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="btn min-h-12 px-5 text-base" onClick={continuarInterrompida}>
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

      <div className="flex flex-wrap items-center gap-4">
        <div
          className="relative mx-auto flex h-32 w-32 shrink-0 items-center justify-center"
          role="timer"
          aria-label={`${chipText}: faltam ${mm} minutos e ${ss} segundos de ${phase === "foco" ? "foco" : "pausa"}`}
        >
          <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
            <circle cx="60" cy="60" r="52" fill="var(--card)" stroke="var(--pencil)"
              strokeWidth="2" strokeDasharray="3 5" strokeLinecap="round" />
            <circle cx="60" cy="60" r="52" fill="none"
              stroke={phase === "foco" ? "var(--viz-6)" : "var(--viz-3)"}
              strokeWidth="11" strokeLinecap="round" opacity="0.55"
              strokeDasharray={`${ratio * 326.7} 326.7`}
              transform="rotate(2 60 60)"
              style={{ transition: "stroke-dasharray 0.6s ease" }} />
            <circle cx="60" cy="60" r="52" fill="none"
              stroke={phase === "foco" ? "var(--peach)" : "var(--mint)"}
              strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${ratio * 326.7} 326.7`}
              style={{ transition: "stroke-dasharray 0.6s ease" }} />
          </svg>
          <div className="relative flex flex-col items-center justify-center gap-1">
            <span className="num text-[28px] leading-none">
              {mm}:{ss}
            </span>
            <span aria-hidden className={`chip ${phase === "foco" ? "bg-[var(--peach-soft)] text-[var(--peach)]" : "bg-[var(--mint-soft)] text-[var(--mint)]"}`}>
              {chipText}
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1 basis-52 space-y-2.5">
          <label className="block">
            <span className="field-label">{phase === "pausa" ? "Próxima sessão (opcional)" : "Em que você vai focar?"}</span>
            <input
              className="input min-h-11"
              placeholder="Ex.: revisar frações"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              aria-label="Objetivo da sessão de foco"
            />
          </label>
          {studyItemId && (
            <p className="text-[13px] font-semibold text-[var(--muted)]">
              <span className="font-bold text-[var(--ink)]">Estudo planejado.</span>{" "}
              Ao concluir, marca como feito no Calendário.
            </p>
          )}
          <p className="text-[13px] font-bold text-[var(--muted)]" id="foco-duracao-label">Quanto tempo de foco?</p>
          <div className="-mt-1.5 flex flex-wrap gap-1.5" role="group" aria-labelledby="foco-duracao-label">
            {[...new Set([15, 25, 50, prefs.focusMin])].sort((a, b) => a - b).map((m) => (
              <button key={m} type="button" className="choice-chip min-h-11 px-3.5"
                aria-pressed={prefs.focusMin === m} aria-label={`${m} minutos de foco`}
                disabled={running}
                title={running ? "Pause para trocar a duração" : undefined}
                onClick={() => savePrefs({ ...prefs, focusMin: m })}>
                {m} min
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 scroll-mb-44">
            <button
              ref={startBtnRef}
              className="btn min-h-12 flex-1 basis-36 justify-center px-6 text-base sm:flex-none"
              onClick={startPause}
              aria-pressed={running}
              disabled={Boolean(interrupted) && phase === "foco" && !running}
              title={
                interrupted && phase === "foco" && !running
                  ? "Decida a sessão interrompida para começar outra"
                  : undefined
              }
            >
              {running ? "Pausar" : secondsLeft < total ? "Continuar" : "Começar"}
            </button>
            <button
              type="button"
              className="btn-ghost min-h-12 px-4"
              onClick={encerrar}
              disabled={!started}
              aria-disabled={!started}
              title={started ? "Encerrar a sessão" : "Comece a sessão para poder encerrar"}
            >
              Encerrar
            </button>
          </div>
          <p className="text-[13px] font-semibold text-[var(--muted)]" role="status" aria-live="polite">
            {running && <span className="marker mr-1 font-bold text-[var(--ink)]">{phase === "foco" ? "focando" : "pausando"}</span>}
            {interrupted && phase === "foco" && !running
              ? "Resolva a sessão interrompida acima pra começar outra."
              : phase === "pausa"
                ? running
                  ? "o tempo da pausa está correndo."
                  : started
                    ? "Pausa pausada."
                    : "Pausa pronta pra começar."
                : running
                  ? "Pode trocar de aba, o tempo continua correndo."
                  : started
                    ? "Pausado. O tempo focado está salvo."
                    : "Pronto pra começar."}
          </p>
        </div>
      </div>

      <div className="mt-3">
        <VerMais ariaLabel="ligar a uma tarefa e tempos" hint="tarefa e tempos">
          <div className="space-y-2.5">
          <div>
            <span className="field-label">Tarefa do foco</span>
            <NotebookSelect
              className="min-w-0"
              value={taskId}
              label="Tarefa do foco"
              onChange={setTaskId}
              options={[
                { value: "", label: "Sem tarefa específica" },
                ...(selectedMissing
                  ? [{
                      value: taskId,
                      label: selectedTask
                        ? `${selectedTask.title}${selectedTask.done ? " (concluída)" : ""}`
                        : "Tarefa removida",
                    }]
                  : []),
                ...taskOptions.map((t) => ({
                  value: t.id,
                  label: `${t.pinned ? "(fixada) " : ""}${t.title}`,
                })),
              ]}
            />
            {taskOptions.length === 0 && (
              <span className="mt-1 block text-[13px] font-semibold text-[var(--muted)]">
                Nenhuma tarefa aberta pra ligar.
              </span>
            )}
          </div>
          </div>
      <p className="mt-3 px-1 text-[13px] font-semibold text-[var(--muted)]">
        {running
          ? "Pause para trocar os tempos."
          : started && phase === "foco"
            ? "Trocar agora reinicia a sessão e apaga o tempo focado."
            : "Ajuste os minutos se quiser."}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-3 px-1 py-1 text-sm">
        <label className="flex min-h-11 items-center gap-1.5 font-semibold">
          Foco
          <input
            key={`foco-${prefs.focusMin}`}
            type="number"
            min={1}
            max={120}
            className="input min-h-11 !w-20"
            disabled={running}
            defaultValue={prefs.focusMin}
            onBlur={(e) => {
              const v = Number(e.target.value);
              if (!Number.isFinite(v) || v < 1) e.target.value = String(prefs.focusMin);
              else if (Math.round(v) !== prefs.focusMin) savePrefs({ ...prefs, focusMin: v });
              else e.target.value = String(prefs.focusMin);
            }}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
            aria-label="Minutos de foco"
          />
          min
        </label>
        <label className="flex min-h-11 items-center gap-1.5 font-semibold">
          Pausa
          <input
            key={`pausa-${prefs.breakMin}`}
            type="number"
            min={1}
            max={60}
            className="input min-h-11 !w-20"
            disabled={running}
            defaultValue={prefs.breakMin}
            onBlur={(e) => {
              const v = Number(e.target.value);
              if (!Number.isFinite(v) || v < 1) e.target.value = String(prefs.breakMin);
              else if (Math.round(v) !== prefs.breakMin) savePrefs({ ...prefs, breakMin: v });
              else e.target.value = String(prefs.breakMin);
            }}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
            aria-label="Minutos de pausa"
          />
          min
        </label>
      </div>
        </VerMais>
      </div>
    </section>
  );
}
