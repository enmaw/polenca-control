"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getSupabase, supabaseConfigured } from "@/lib/supabaseClient";
import {
  authApi, clearLegacySessionKeys, fetchSession,
  type AuthResult, type AuthUser,
} from "@/lib/auth-client";
import { clearCache, loadRemote, syncRemote } from "@/lib/store";
import { applyUndoPatch, mergeAppData, sameData } from "@/lib/sync-merge";
import { emptyData, type AppData } from "@/lib/types";
import { CenterMessage, LoginScreen, NewPasswordScreen, SessionLockScreen } from "./AuthScreens";
import { Sheet } from "./Sheet";
import { SwUpdate } from "./SwUpdate";
import { usernameFromMetadata } from "@/lib/auth";
import { isEmptyAccount } from "@/lib/onboarding";
import { demoData, isDemoUrl } from "@/lib/demo";
import { addMonths, monthOf, todayStr } from "@/lib/dates";
import { avisoMereceAparecer } from "@/lib/aviso";
import {
  clearSessionTimes, loadSessionTimes, markSessionActivity,
  markSessionAuthenticated, sessionGuardState,
} from "@/lib/seguranca-sessao";
import { auditSecurity } from "@/lib/auditoria-seguranca";

interface Aviso {
  message: string;
  undo: (() => void) | null;
  action?: { label: string; onClick: () => void };
}

interface DataCtx {
  data: AppData;
  mode: "demo" | "supabase";
  // demo isolada do link ?demo=1: dados de mentira, só na memória
  demo: boolean;
  exitDemo: () => void;
  email: string | null;
  userId: string | null;
  username: string | null;
  accountCreatedMonth: string | null;
  syncError: string | null;
  initialPullDone: boolean;
  online: boolean;
    pendingSync: boolean;
  lastSyncAt: number | null;
  update: (mutate: (draft: AppData) => void, message?: string, action?: { label: string; onClick: () => void }) => void;
  notify: (message: string, undo?: () => void) => void;
  retrySync: () => void;
    signOut: (options?: { force?: boolean }) => Promise<boolean>;
}

const Ctx = createContext<DataCtx | null>(null);

export function useData(): DataCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useData fora do DataProvider");
  return ctx;
}

const RETRY_DELAYS_MS = [5_000, 15_000, 45_000, 120_000, 300_000];
const PULL_THROTTLE_MS = 15_000;

/* sair apaga push deste aparelho e rascunhos locais; nunca trava (teto 2s) */
async function dropLocalAccountTraces(): Promise<void> {
  try {
    for (const key of [
      "polenca-focus-draft-v1",
      "polenca-capturas-recentes",
      "polenca-notificacoes",
      "polenca-notificados",
      "polenca-last-sync",
      "polenca-profile-v1",
      "polenca-cache-v1",
      "central-pen-v1",
      "polenca-rastros-dono",
    ]) {
      localStorage.removeItem(key);
    }
  } catch {
  }
  const client = getSupabase();
  const drop = (async () => {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    if (client) {
      await client
        .from("push_subscriptions")
        .delete()
        .eq("endpoint", sub.endpoint)
        .then(() => undefined, () => undefined);
    }
    await sub.unsubscribe().catch(() => undefined);
  })().catch(() => undefined);
  await Promise.race([
    drop,
    new Promise((resolve) => setTimeout(resolve, 2_000)),
  ]);
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [demoMode] = useState(
    () => typeof window !== "undefined" && isDemoUrl(window.location.search, window.location.hash),
  );
  const [data, setData] = useState<AppData | null>(() => (demoMode ? demoData() : null));
  const [session, setSession] = useState<AuthUser | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [authReady, setAuthReady] = useState(!supabaseConfigured || demoMode);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [initialPullDone, setInitialPullDone] = useState(
    demoMode || !supabaseConfigured,
  );
  const [online, setOnline] = useState(
    () => typeof navigator === "undefined" || navigator.onLine,
  );
  const [bootAttempt, setBootAttempt] = useState(0);
  const [pendingSync, setPendingSync] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [sessionLocked, setSessionLocked] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const signOutAnswerRef = useRef<((ok: boolean) => void) | null>(null);
  const signOutPromiseRef = useRef<Promise<boolean> | null>(null);

  const dataRef = useRef<AppData | null>(data);
  const sessionRef = useRef<AuthUser | null>(null);
  const lastSyncedRef = useRef<AppData | null>(null);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const avisoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const opChainRef = useRef<Promise<void>>(Promise.resolve());
  const pullPromiseRef = useRef<Promise<void> | null>(null);
  const syncPromiseRef = useRef<Promise<void> | null>(null);
  const syncDirtyRef = useRef(false);
  // sem o primeiro pull não empurra: sobrescreveria outro aparelho.
  const needsPullRef = useRef(true);
  const loadedUserRef = useRef<string | null>(null);
  const generationRef = useRef(0);
  const retryAttemptRef = useRef(0);
  const lastPullAtRef = useRef(0);
  const ownSignOutRef = useRef(false);
  const lastActivityRef = useRef(Date.now());
  const authenticatedAtRef = useRef(Date.now());
  const sessionLockedRef = useRef(false);

  const commit = useCallback((next: AppData) => {
    dataRef.current = next;
    setData(next);
  }, []);

  const enqueue = useCallback((op: () => Promise<void>): Promise<void> => {
    const run = opChainRef.current.then(op, op);
    opChainRef.current = run.catch(() => undefined);
    return run;
  }, []);

  const trySyncRef = useRef<(() => Promise<void>) | null>(null);
  const pullRef = useRef<((reason: string) => Promise<void>) | null>(null);

  const scheduleSync = useCallback((delayMs = 600) => {
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => void trySyncRef.current?.(), delayMs);
  }, []);

  const scheduleRetry = useCallback(() => {
    if (!navigator.onLine) return;
    const delay = RETRY_DELAYS_MS[Math.min(retryAttemptRef.current, RETRY_DELAYS_MS.length - 1)];
    retryAttemptRef.current += 1;
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => {
      if (needsPullRef.current) void pullRef.current?.("retry");
      else void trySyncRef.current?.();
    }, delay);
  }, []);

  // com pendência não rebaseia: diff é o que falta subir.
  const pullRemote = useCallback(
    (reason: string): Promise<void> => {
      const client = getSupabase();
      const s = sessionRef.current;
      if (!client || !s) return Promise.resolve();
      if (pullPromiseRef.current) return pullPromiseRef.current;
      if (reason === "visibility" && Date.now() - lastPullAtRef.current < PULL_THROTTLE_MS) {
        return Promise.resolve();
      }
      lastPullAtRef.current = Date.now();
      const generation = generationRef.current;
      const userId = s.id;
      const stale = () =>
        generation !== generationRef.current || sessionRef.current?.id !== userId;

      const promise = enqueue(async () => {
        try {
          const remote = await loadRemote(client);
          if (stale()) return;
          const current = dataRef.current;
          const merged = current
            ? mergeAppData(lastSyncedRef.current ?? remote, current, remote)
            : remote;
          lastSyncedRef.current = structuredClone(remote);
          needsPullRef.current = false;
          setInitialPullDone(true);
          retryAttemptRef.current = 0;
          commit(merged);
          const pending = !sameData(merged, remote);
          setPendingSync(pending);
          setSyncError(null);
          if (pending) scheduleSync(0);
        } catch (e) {
          if (stale()) return;
          if (!dataRef.current || retryAttemptRef.current >= 4) setSyncError("Não deu pra carregar seus dados agora. Confira a conexão — ele continua tentando sozinho.");
          const hasPending =
            dataRef.current &&
            lastSyncedRef.current &&
            !sameData(dataRef.current, lastSyncedRef.current);
          if (needsPullRef.current || hasPending) scheduleRetry();
        } finally {
          if (pullPromiseRef.current === promise) pullPromiseRef.current = null;
        }
      });
      pullPromiseRef.current = promise;
      return promise;
    },
    [commit, enqueue, scheduleRetry, scheduleSync],
  );
  pullRef.current = pullRemote;

  const trySync = useCallback((): Promise<void> => {
    const client = getSupabase();
    const s = sessionRef.current;
    if (!client || !s || !dataRef.current || !lastSyncedRef.current) {
      return Promise.resolve();
    }
    if (needsPullRef.current) return pullRemote("sync");
    if (syncPromiseRef.current) {
      syncDirtyRef.current = true;
      return syncPromiseRef.current;
    }
    const generation = generationRef.current;
    const userId = s.id;
    const stale = () =>
      generation !== generationRef.current || sessionRef.current?.id !== userId;

    const promise = enqueue(async () => {
      let failed = false;
      try {
        for (;;) {
          const current = dataRef.current;
          const base = lastSyncedRef.current;
          if (!current || !base || stale()) return;
          /* normaliza antes de empurrar pra duplicado não envenenar o sync */
          const normalized = mergeAppData(base, current, base);
          const snapshot = sameData(normalized, current) ? current : normalized;
          if (snapshot !== current) commit(snapshot);
          if (sameData(snapshot, base)) {
            setPendingSync(false);
            return;
          }
          try {
            await syncRemote(client, userId, base, snapshot);
          } catch (e) {
            failed = true;
            if (stale()) return;
            setPendingSync(true);
            if (navigator.onLine && retryAttemptRef.current >= 4) setSyncError("Não está salvando no servidor agora. Ele continua tentando sozinho.");
            scheduleRetry();
            return;
          }
          if (stale()) return;
          lastSyncedRef.current = structuredClone(snapshot);
          retryAttemptRef.current = 0;
          setSyncError(null);
          setLastSyncAt(Date.now());
          const latest = dataRef.current ?? snapshot;
          const pending = !sameData(latest, snapshot);
          setPendingSync(pending);
          if (!pending) return;
        }
      } finally {
        if (syncPromiseRef.current === promise) syncPromiseRef.current = null;
        if (syncDirtyRef.current) {
          syncDirtyRef.current = false;
          if (!failed) void trySyncRef.current?.();
        }
      }
    });
    syncPromiseRef.current = promise;
    return promise;
  }, [commit, enqueue, pullRemote, scheduleRetry]);
  trySyncRef.current = trySync;

  const persist = useCallback(
    (prev: AppData, next: AppData) => {
      if (demoMode) return;
      const client = getSupabase();
      if (!client) return;
      const s = sessionRef.current;
      if (!s) return;
      const base = lastSyncedRef.current ?? prev;
      const pending = !sameData(next, base);
      setPendingSync(pending);
      if (pending) scheduleSync(600);
      else if (syncTimer.current) clearTimeout(syncTimer.current);
    },
    [scheduleSync, demoMode],
  );

  const armAvisoTimer = useCallback((ms: number) => {
    if (avisoTimer.current) clearTimeout(avisoTimer.current);
    avisoTimer.current = setTimeout(() => setAviso(null), ms);
  }, []);
  const closeAviso = useCallback(() => {
    if (avisoTimer.current) clearTimeout(avisoTimer.current);
    setAviso(null);
  }, []);
  const showAviso = useCallback((
    message: string,
    undo: (() => void) | null,
    action?: Aviso["action"],
    visual = avisoMereceAparecer(message),
  ) => {
    if (!visual) return;
    setAviso({ message, undo, action });
    armAvisoTimer(undo || action ? 7_000 : 6_000);
  }, [armAvisoTimer]);
  useEffect(() => {
    document.documentElement.style.setProperty("--aviso-lift", aviso ? "3.75rem" : "0px");
    return () => { document.documentElement.style.removeProperty("--aviso-lift"); };
  }, [aviso]);

  const update = useCallback(
    (mutate: (draft: AppData) => void, message?: string, action?: Aviso["action"]) => {
      const prev = dataRef.current;
      if (!prev) return;
      const draft = structuredClone(prev);
      mutate(draft);
      commit(draft);
      persist(prev, draft);
      if (message) {
        /* undo reverte só o que esta ação mexeu, sobre o estado atual */
        showAviso(message, () => {
          const current = dataRef.current;
          if (!current) return;
          const patched = applyUndoPatch(current, prev, draft);
          commit(patched);
          persist(current, patched);
        }, action);
      }
    },
    [commit, persist, showAviso],
  );

  const startSession = useCallback(
    (s: AuthUser, recovering = false) => {
      setSession(s);
      sessionRef.current = s;
      setRecovering(recovering);
      if (loadedUserRef.current === s.id) {
        if (needsPullRef.current) void pullRemote("initial");
        return;
      }
      // rastro local tem dono: outra conta apaga o da anterior.
      try {
        const dono = localStorage.getItem("polenca-rastros-dono");
        if (dono && dono !== s.id) {
          clearCache();
          void dropLocalAccountTraces();
        }
        localStorage.setItem("polenca-rastros-dono", s.id);
      } catch {
      }
      if (loadedUserRef.current !== null) {
        clearCache();
        void dropLocalAccountTraces();
        generationRef.current += 1;
        pullPromiseRef.current = null;
        syncPromiseRef.current = null;
        syncDirtyRef.current = false;
        dataRef.current = null;
        setData(null);
        lastSyncedRef.current = null;
        setPendingSync(false);
      }
      loadedUserRef.current = s.id;
      const times = loadSessionTimes(s.id, s.last_sign_in_at);
      lastActivityRef.current = times.lastActivityAt;
      authenticatedAtRef.current = times.authenticatedAt;
      const guard = sessionGuardState(Date.now(), times.lastActivityAt, times.authenticatedAt);
      sessionLockedRef.current = guard !== "ok";
      setSessionLocked(guard !== "ok");
      if (guard !== "ok") auditSecurity("sessao_travada");
      ownSignOutRef.current = false;
      needsPullRef.current = true;
      setInitialPullDone(false);
      retryAttemptRef.current = 0;
      void pullRemote("initial");
    },
    [pullRemote],
  );

  // sessão vem do cookie httpOnly; token não existe neste lado.
  useEffect(() => {
    if (demoMode) {
      if (/^#\/?demo(\/|$)/.test(window.location.hash)) {
        window.history.replaceState(null, "", "/hoje?demo=1");
      }
      return;
    }
    clearCache();
    if (!supabaseConfigured) return;
    let cancelled = false;

    const apply = (result: AuthResult, freshLogin = false) => {
      if (cancelled) return;
      setAuthReady(true);
      if (!result.user) {
        // sem sessão no servidor, nenhum rastro local fica.
        clearCache();
        void dropLocalAccountTraces();
        loadedUserRef.current = null;
        dataRef.current = null;
        setData(null);
        sessionRef.current = null;
        setSession(null);
        return;
      }
      if (freshLogin) {
        markSessionAuthenticated(result.user.id);
        lastActivityRef.current = Date.now();
        authenticatedAtRef.current = Date.now();
        sessionLockedRef.current = false;
        setSessionLocked(false);
      }
      startSession(result.user, Boolean(result.recovering));
      if (result.locked && !freshLogin) {
        sessionLockedRef.current = true;
        setSessionLocked(true);
      }
    };

    const onAuth = (event: Event) => {
      apply((event as CustomEvent<AuthResult>).detail, true);
    };
    window.addEventListener("polenca-auth", onAuth);

    void (async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const code = params.get("code");
        if (code) {
          const result = await authApi("exchange", { code });
          params.delete("code");
          const qs = params.toString();
          window.history.replaceState(
            null, "",
            `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`,
          );
          if (result.user) {
            apply(result, true);
            return;
          }
          setSyncError("Esse link expirou ou já foi usado. Peça um novo abaixo.");
        }
        const session = await fetchSession();
        if (session.user) {
          apply(session);
          return;
        }
        clearLegacySessionKeys();
        apply(session);
      } catch {
        if (cancelled) return;
        setAuthReady(true);
        setSyncError("Não deu pra verificar sua entrada. Confira a conexão e tente de novo.");
      }
    })();

    return () => {
      cancelled = true;
      window.removeEventListener("polenca-auth", onAuth);
    };
  }, [startSession, demoMode, bootAttempt]);

  useEffect(() => {
    setOnline(navigator.onLine);
    const onOnline = () => {
      setOnline(true);
      retryAttemptRef.current = 0;
      if (!sessionRef.current && !demoMode) setBootAttempt((n) => n + 1);
      else void pullRemote("online");
    };
    const onOffline = () => setOnline(false);
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      void pullRemote("visibility");
      // renova o cookie antes do access vencer; 401 aqui é sessão morta
      if (sessionRef.current) {
        void fetchSession().then((result) => {
          if (result.status === 401 && sessionRef.current) {
            clearCache();
            void dropLocalAccountTraces();
            loadedUserRef.current = null;
            sessionRef.current = null;
            setSession(null);
            dataRef.current = null;
            setData(null);
          } else if (result.user) {
            sessionRef.current = result.user;
            setSession(result.user);
          }
        }).catch(() => undefined);
      }
    };
    const heartbeat = setInterval(onVisible, 10 * 60_000);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(heartbeat);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pullRemote, demoMode]);

  const usernameSyncedFor = useRef<string | null>(null);
  useEffect(() => {
    if (demoMode || !session || !data) return;
    if (needsPullRef.current) return;
    const username = usernameFromMetadata(session.user_metadata);
    if (!username || usernameSyncedFor.current === session.id) return;
    if (data.settings.name === username) {
      usernameSyncedFor.current = session.id;
      return;
    }
    if (data.settings.onboardingDone === true || !isEmptyAccount(data)) return;
    usernameSyncedFor.current = session.id;
    update((d) => { d.settings.name = username; });
  }, [session, data, update, demoMode]);

  const doSignOut = useCallback(async (): Promise<boolean> => {
    setRecovering(false);
    clearSessionTimes(sessionRef.current?.id ?? loadedUserRef.current);
    sessionLockedRef.current = false;
    setSessionLocked(false);
    const client = getSupabase();
    await dropLocalAccountTraces();
    ownSignOutRef.current = true;
    generationRef.current += 1;
    pullPromiseRef.current = null;
    syncPromiseRef.current = null;
    syncDirtyRef.current = false;
    loadedUserRef.current = null;
    needsPullRef.current = true;
    if (syncTimer.current) clearTimeout(syncTimer.current);
    try {
      if (client) await authApi("signout");
    } catch {
    }
    clearCache();
    sessionRef.current = null;
    setSession(null);
    dataRef.current = null;
    setData(null);
    lastSyncedRef.current = null;
    setPendingSync(false);
    setSyncError(null);
    setRecovering(false);
    setConfirmSignOut(false);
    return true;
  }, []);

  const exitDemo = useCallback(() => {
    window.location.assign("/hoje");
  }, []);

  const signOut = useCallback((options?: { force?: boolean }): Promise<boolean> => {
    if (demoMode) { exitDemo(); return Promise.resolve(true); }
    if (options?.force) return doSignOut();
    if (signOutPromiseRef.current) return signOutPromiseRef.current;
    const client = getSupabase();
    const hasPending =
      client &&
      sessionRef.current &&
      dataRef.current &&
      lastSyncedRef.current &&
      !sameData(dataRef.current, lastSyncedRef.current);
    if (!hasPending) return doSignOut();
    const promise = new Promise<boolean>((resolve) => {
      signOutAnswerRef.current = resolve;
    });
    signOutPromiseRef.current = promise;
    setConfirmSignOut(true);
    return promise;
  }, [doSignOut, demoMode, exitDemo]);

  function answerSignOut(leave: boolean) {
    if (signingOut) return;
    const answer = signOutAnswerRef.current;
    signOutAnswerRef.current = null;
    signOutPromiseRef.current = null;
    if (!leave) {
      setConfirmSignOut(false);
      answer?.(false);
      return;
    }
    setSigningOut(true);
    void doSignOut().then((ok) => {
      setSigningOut(false);
      setConfirmSignOut(false);
      answer?.(ok);
    });
  }

  /* 2h parado trava, 12h sai, 7 dias pede senha */
  useEffect(() => {
    if (demoMode || !session) return;
    const userId = session.id;
    let lastWrite = 0;
    let lastPing = 0;
    const activity = () => {
      if (sessionLockedRef.current) return;
      const now = Date.now();
      lastActivityRef.current = now;
      if (now - lastWrite > 30_000) {
        lastWrite = now;
        markSessionActivity(userId, now);
      }
      if (now - lastPing > 5 * 60_000) {
        lastPing = now;
        void authApi("activity").then((result) => {
          if (result.status === 423) {
            sessionLockedRef.current = true;
            setSessionLocked(true);
          }
        }).catch(() => undefined);
      }
    };
    const check = () => {
      if (sessionLockedRef.current) return;
      const guard = sessionGuardState(
        Date.now(), lastActivityRef.current, authenticatedAtRef.current,
      );
      if (guard === "ok") return;
      const hasPending = dataRef.current && lastSyncedRef.current &&
        !sameData(dataRef.current, lastSyncedRef.current);
      if (guard === "signout" && !hasPending) {
        auditSecurity("sessao_expirada");
        void doSignOut();
        return;
      }
      sessionLockedRef.current = true;
      setSessionLocked(true);
      auditSecurity("sessao_travada");
    };
    const events = ["pointerdown", "keydown", "touchstart", "wheel"] as const;
    for (const event of events) window.addEventListener(event, activity, { passive: true });
    const timer = setInterval(check, 30_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    check();
    return () => {
      for (const event of events) window.removeEventListener(event, activity);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [demoMode, session, doSignOut]);

  /* fechar com pendência tenta subir com keepalive */
  useEffect(() => {
    if (demoMode) return;
    const flush = () => {
      if (pendingSync) void trySyncRef.current?.();
    };
    const onHidden = () => {
      if (document.visibilityState === "hidden") flush();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!pendingSync) return;
      flush();
      event.preventDefault();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [demoMode, pendingSync]);

  const notify = useCallback((message: string, undo?: () => void) => {
    showAviso(message, undo ?? null);
  }, [showAviso]);

  const retrySync = useCallback(() => {
    retryAttemptRef.current = 0;
    if (!sessionRef.current && !demoMode) {
      setBootAttempt((n) => n + 1);
      return;
    }
    void pullRemote("manual");
  }, [pullRemote, demoMode]);

  if (!demoMode && !online) {
    return (
      <>
        <CenterMessage
          text="Sem conexão. O Polenca precisa de internet pra carregar e salvar seus dados."
          isError
          actionLabel="Tentar de novo"
          onAction={() => {
            if (!navigator.onLine) return;
            setOnline(true);
            retrySync();
          }}
        />
        <SwUpdate />
      </>
    );
  }

  if (!demoMode && !supabaseConfigured) {
    return (
      <>
        <CenterMessage
          text="Servidor não configurado neste ambiente."
          isError
        />
        <SwUpdate />
      </>
    );
  }

  if (!authReady) {
    return (<><CenterMessage text="Carregando…" /><SwUpdate /></>);
  }

  if (supabaseConfigured && !session && !demoMode) {
    return (<><LoginScreen /><SwUpdate /></>);
  }

  if (session && sessionLocked && !demoMode) {
    return (
      <>
        <SessionLockScreen
          email={session.email ?? null}
          onUnlock={() => {
            markSessionAuthenticated(session.id);
            lastActivityRef.current = Date.now();
            authenticatedAtRef.current = Date.now();
            sessionLockedRef.current = false;
            setSessionLocked(false);
          }}
          onSignOut={() => void doSignOut()}
        />
        <SwUpdate />
      </>
    );
  }

  if (recovering && session) {
    return (<><NewPasswordScreen onDone={() => setRecovering(false)} /><SwUpdate /></>);
  }

  if (!data) {
    return (
      <>
        <CenterMessage
          text={syncError ?? "Carregando seus dados…"}
          isError={Boolean(syncError)}
          actionLabel={syncError ? "Tentar de novo" : undefined}
          onAction={syncError ? retrySync : undefined}
        />
        <SwUpdate />
      </>
    );
  }

  return (
    <Ctx.Provider
      value={{
        data,
        mode: demoMode ? "demo" : "supabase",
        demo: demoMode,
        exitDemo,
        email: demoMode ? null : session?.email ?? null,
        userId: demoMode ? null : session?.id ?? null,
        username: demoMode ? null : usernameFromMetadata(session?.user_metadata),
        accountCreatedMonth: demoMode ? addMonths(monthOf(todayStr()), -1) : session?.created_at ? session.created_at.slice(0, 7) : null,
        syncError,
        initialPullDone,
        online,
        pendingSync,
        lastSyncAt,
        update,
        notify,
        retrySync,
        signOut,
      }}
    >
      {children}
      {confirmSignOut && (
        <Sheet
          title="Sair mesmo assim?"
          subtitle="Há alterações que ainda não salvaram no servidor."
          onClose={() => answerSignOut(false)}
        >
          <div className="space-y-4">
            <p className="text-sm font-semibold leading-relaxed text-[var(--muted)]">
              Se sair agora, elas se perdem — nada fica guardado neste
              aparelho. Ficando, salvam assim que o servidor responder.
            </p>
            <button
              type="button"
              className="btn min-h-12 w-full justify-center text-base"
              disabled={signingOut}
              onClick={() => answerSignOut(false)}
            >
              Ficar e salvar
            </button>
            <button
              type="button"
              className="min-h-11 w-full px-3 text-sm font-bold text-[var(--rose)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4 disabled:opacity-60"
              disabled={signingOut}
              onClick={() => answerSignOut(true)}
            >
              {signingOut ? "Saindo…" : "Sair e perder as alterações"}
            </button>
          </div>
        </Sheet>
      )}
      <SwUpdate />
      {aviso && (
        <div
          role="status"
          aria-live="polite"
          className="aviso-discreto aviso-pos flex items-center gap-1 px-3 py-1.5 text-[13px] font-semibold leading-tight"
          onMouseEnter={() => { if (avisoTimer.current) clearTimeout(avisoTimer.current); }}
          onMouseLeave={() => armAvisoTimer(aviso.undo || aviso.action ? 7_000 : 6_000)}
          onFocus={() => { if (avisoTimer.current) clearTimeout(avisoTimer.current); }}
          onBlur={() => armAvisoTimer(aviso.undo || aviso.action ? 7_000 : 6_000)}
        >
          <span className="min-w-0">{aviso.message}</span>
          {aviso.action && (
            <button
              className="min-h-11 shrink-0 px-2 font-bold text-[var(--pink)] underline decoration-wavy decoration-[var(--pencil)] underline-offset-4"
              onClick={() => {
                aviso.action?.onClick();
                closeAviso();
              }}
            >
              {aviso.action.label}
            </button>
          )}
          {aviso.undo && (
            <button
              className="min-h-11 shrink-0 px-2 font-bold text-[var(--pink)] underline decoration-wavy decoration-[var(--pencil)] underline-offset-4"
              onClick={() => {
                aviso.undo?.();
                closeAviso();
              }}
            >
              Desfazer
            </button>
          )}
          <button type="button" aria-label="Fechar aviso" onClick={closeAviso}
            className="font-hand min-h-11 min-w-11 shrink-0 px-1.5 text-lg leading-none text-[var(--muted)]">
            ×
          </button>
        </div>
      )}
    </Ctx.Provider>
  );
}

export { emptyData };
