"use client";

import { useEffect, useState } from "react";
import { ToggleNote } from "./ui";
import { useData } from "./DataContext";
import { getSupabase } from "@/lib/supabaseClient";

const VAPID_PUBLIC = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

type State = "indisponivel" | "desligado" | "ligado" | "trabalhando" | "erro";

export function PushSettings() {
  const { mode, userId } = useData();
  const [state, setState] = useState<State>("desligado");
  const [msg, setMsg] = useState<string | null>(null);

  const supported =
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  const configured = VAPID_PUBLIC.length > 0 && mode === "supabase";

  useEffect(() => {
    if (!supported || !configured) {
      setState("indisponivel");
      return;
    }
    let cancelled = false;
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => {
        if (!cancelled) setState(sub ? "ligado" : "desligado");
      })
      .catch(() => {
        if (!cancelled) setState("desligado");
      });
    return () => {
      cancelled = true;
    };
  }, [supported, configured]);

  async function enable() {
    setState("trabalhando");
    setMsg(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState("desligado");
        setMsg("O navegador bloqueou os avisos. Libere nas permissões dele.");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC) as BufferSource,
      });
      const client = getSupabase();
      if (!client || !userId) throw new Error("sem usuário");
      const json = sub.toJSON();
      const { error } = await client!.from("push_subscriptions").upsert(
        {
          user_id: userId,
          endpoint: json.endpoint,
          p256dh: json.keys?.p256dh,
          auth: json.keys?.auth,
          user_agent: navigator.userAgent.slice(0, 200),
        },
        { onConflict: "endpoint" },
      );
      if (error) {
        await sub.unsubscribe().catch(() => {});
        throw error;
      }
      setState("ligado");
      setMsg("Ligado neste aparelho.");
    } catch {
      setState("erro");
      setMsg("Não deu pra ativar. Confira a conexão e tente de novo.");
    }
  }

  async function disable() {
    setState("trabalhando");
    setMsg(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        const client = getSupabase();
        const { error } = await client!
          .from("push_subscriptions")
          .delete()
          .eq("endpoint", sub.endpoint);
        if (error) throw error;
        await sub.unsubscribe();
      }
      setState("desligado");
    } catch {
      setState("erro");
      setMsg("Não deu pra desligar. Confira a conexão e tente de novo.");
    }
  }

  const on = state === "ligado";
  return (
    <div className="flex min-h-14 items-center gap-3 px-4 py-3 sm:px-5">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-[15px] font-bold leading-snug">
          Com o app fechado
          <span className={`chip px-2 py-0.5 text-[13px] font-bold ${on ? "bg-[var(--mint-soft)] text-[var(--mint)]" : "bg-[var(--cream-soft)] text-[var(--muted)]"}`}>
            {state === "trabalhando" ? "aguardando…" : on ? "ligado" : !supported || !configured ? "indisponível" : "desligado"}
          </span>
        </p>
        <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[var(--muted)]">
          {!supported
            ? "Este navegador não recebe avisos com o app fechado. No iPhone, instale o app na tela inicial. Com o app aberto, vale o ajuste acima."
            : mode !== "supabase"
              ? "Só com conta. Sem conta, vale o ajuste acima."
              : !configured
                ? "Ainda não está pronto. Por enquanto, vale o ajuste acima."
                : "Um resumo por dia neste aparelho: contas, tarefas e hábitos da noite. Separado do ajuste acima."}
        </p>
        {msg && (
          <p role="status" className="mt-1.5 text-sm font-bold leading-snug text-[var(--ink)]">
            <span className="marker">{msg}</span>
          </p>
        )}
      </div>
      <span className="ml-auto shrink-0">
        <ToggleNote on={on} label="Lembretes com o app fechado"
          disabled={!supported || !configured || state === "trabalhando"}
          onToggle={() => void (on ? disable() : enable())} />
      </span>
    </div>
  );
}
