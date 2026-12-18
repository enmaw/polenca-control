"use client";

import { useEffect, useRef, useState } from "react";
import {
  isVersionMismatch,
  parseSwVersion,
  recentlyReloaded,
  shouldAutoRefresh,
  UPDATE_SNOOZE_MS,
} from "@/lib/sw-update";

const RELOADED_KEY = "polenca-sw-reloaded";

export function SwUpdate() {
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const waitingRef = useRef<ServiceWorker | null>(null);
  const reloadingRef = useRef(false);
  const loadedAtRef = useRef(Date.now());
  const editedRef = useRef(false);
  const interactedRef = useRef(false);
  const readyRef = useRef(false);
  const dismissedRef = useRef(false);
  const snoozeRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) {
      return;
    }
    let cancelled = false;
    const hadController = Boolean(navigator.serviceWorker.controller);

    const onEdit = () => { editedRef.current = true; };
    const onInteract = () => { interactedRef.current = true; };
    document.addEventListener("input", onEdit, true);
    document.addEventListener("change", onEdit, true);
    window.addEventListener("pointerdown", onInteract, true);
    window.addEventListener("keydown", onInteract, true);

    const applyUpdate = () => {
      if (reloadingRef.current) return;
      reloadingRef.current = true;
      try {
        sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
      } catch {
        // sem sessionStorage, o guard em memória ainda segura o loop
      }
      const waiting = waitingRef.current;
      if (waiting) {
        waiting.postMessage({ type: "SKIP_WAITING" });
        setTimeout(() => window.location.reload(), 3000);
      } else {
        window.location.reload();
      }
    };

    const onUpdateReady = (waiting: ServiceWorker | null) => {
      if (cancelled) return;
      waitingRef.current = waiting;
      const alreadyReloaded = (() => {
        try {
          return recentlyReloaded(sessionStorage.getItem(RELOADED_KEY), Date.now());
        } catch {
          return false;
        }
      })();
      if (
        shouldAutoRefresh({
          hasController: hadController,
          dirty: editedRef.current,
          alreadyReloaded,
          msSinceLoad: Date.now() - loadedAtRef.current,
          interacted: interactedRef.current,
          hidden: document.visibilityState === "hidden",
        })
      ) {
        applyUpdate();
      } else if (!readyRef.current) {
        readyRef.current = true;
        dismissedRef.current = false;
        setDismissed(false);
        setReady(true);
      }
    };

    const onControllerChange = () => {
      if (reloadingRef.current) {
        window.location.reload();
        return;
      }
      if (hadController) onUpdateReady(null);
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    let interval: ReturnType<typeof setInterval> | null = null;
    let reg: ServiceWorkerRegistration | null = null;
    const check = () => {
      reg?.update().catch(() => {});
      // handshake: o /sw.js servido agora é de outro build que o desta página?
      if (!hadController || reloadingRef.current) return;
      fetch("/sw.js", { cache: "no-store" })
        .then((r) => (r.ok ? r.text() : ""))
        .then((script) => {
          if (cancelled || !script) return;
          if (
            isVersionMismatch(
              process.env.NEXT_PUBLIC_POLENCA_BUILD,
              parseSwVersion(script),
            )
          ) {
            onUpdateReady(reg?.waiting ?? waitingRef.current);
          }
        })
        .catch(() => {});
    };
    const onVisible = () => {
      if (document.visibilityState === "hidden") {
        if (readyRef.current && !dismissedRef.current && !editedRef.current) applyUpdate();
        return;
      }
      if (readyRef.current) { dismissedRef.current = false; setDismissed(false); }
      check();
    };

    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((registration) => {
        if (cancelled) return;
        reg = registration;
        const track = (installing: ServiceWorker | null) => {
          if (!installing) return;
          const onState = () => {
            if (
              installing.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              onUpdateReady(registration.waiting ?? installing);
            }
          };
          installing.addEventListener("statechange", onState);
          onState(); // já instalado antes do listener: não perde o evento
        };
        if (registration.waiting && navigator.serviceWorker.controller) {
          onUpdateReady(registration.waiting);
        }
        // updatefound pode ter disparado antes deste JS.
        track(registration.installing);
        registration.addEventListener("updatefound", () => {
          track(registration.installing);
        });
        check();
        [3_000, 10_000, 30_000].forEach((ms) => setTimeout(check, ms));
        interval = setInterval(check, 60 * 1000);
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener("focus", check);
        window.addEventListener("online", check);
        // pageshow cobre bfcache/resume onde focus não dispara.
        window.addEventListener("pageshow", check);
      })
      .catch(() => {
      });

    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
      if (snoozeRef.current) clearTimeout(snoozeRef.current);
      document.removeEventListener("visibilitychange", onVisible);
      document.removeEventListener("input", onEdit, true);
      document.removeEventListener("change", onEdit, true);
      window.removeEventListener("pointerdown", onInteract, true);
      window.removeEventListener("keydown", onInteract, true);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      window.removeEventListener("pageshow", check);
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange,
      );
    };
  }, []);

  if (!ready || dismissed) return null;

  const atualizar = () => {
    if (reloadingRef.current) return;
    reloadingRef.current = true;
    try {
      sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
    } catch {
    }
    const waiting = waitingRef.current;
    if (waiting) {
      waiting.postMessage({ type: "SKIP_WAITING" });
      setTimeout(() => window.location.reload(), 3000);
    } else {
      window.location.reload();
    }
  };

  return (
    <div
      role="status"
      className="aviso-discreto aviso-pos aviso-pos-acima flex items-center gap-1 bg-[var(--butter-soft)] px-3 py-1.5 text-[13px] font-semibold leading-tight"
    >
      <span>Tem uma versão nova do Polenca.</span>
      <span className="flex shrink-0 items-center gap-1">
        <button
          className="min-h-11 px-2 font-bold text-[var(--ink)] underline decoration-wavy decoration-[var(--pink)] underline-offset-4"
          onClick={atualizar}
        >
          atualizar
        </button>
        <button
          className="min-h-11 px-2 font-semibold text-[var(--muted)]"
          onClick={() => {
            dismissedRef.current = true;
            setDismissed(true);
            if (snoozeRef.current) clearTimeout(snoozeRef.current);
            snoozeRef.current = setTimeout(() => {
              dismissedRef.current = false;
              setDismissed(false);
            }, UPDATE_SNOOZE_MS);
          }}
        >
          depois
        </button>
      </span>
    </div>
  );
}
