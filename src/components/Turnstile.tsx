"use client";

import { useEffect, useRef, useState } from "react";

export const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
export const captchaEnabled = Boolean(turnstileSiteKey);

type TurnstileApi = {
  render: (
    el: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
      theme: "auto";
      appearance: "interaction-only";
      language: "pt-br";
    },
  ) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<void> | null = null;
function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("captcha não carregou"));
    document.head.appendChild(script);
  });
  return scriptPromise;
}

// só com NEXT_PUBLIC_TURNSTILE_SITE_KEY e provedor ligado no Supabase.
export function Turnstile({
  resetSignal,
  onToken,
}: {
  resetSignal: number;
  onToken: (token: string | null) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!captchaEnabled || !boxRef.current) return;
    let cancelled = false;
    loadTurnstile()
      .then(() => {
        if (cancelled || !boxRef.current || !window.turnstile) return;
        widgetRef.current = window.turnstile.render(boxRef.current, {
          sitekey: turnstileSiteKey,
          callback: (token) => onToken(token),
          "expired-callback": () => onToken(null),
          "error-callback": () => {
            onToken(null);
            setFailed(true);
          },
          theme: "auto",
          appearance: "interaction-only",
          language: "pt-br",
        });
      })
      .catch(() => {
        if (!cancelled) {
          onToken(null);
          setFailed(true);
        }
      });
    return () => {
      cancelled = true;
      if (widgetRef.current && window.turnstile) {
        window.turnstile.remove(widgetRef.current);
      }
      widgetRef.current = null;
    };
    // onToken é setState do pai; remontar a cada render quebraria o widget
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!resetSignal) return;
    onToken(null);
    if (widgetRef.current && window.turnstile) {
      window.turnstile.reset(widgetRef.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal]);

  if (!captchaEnabled) return null;
  return (
    <div>
      <div ref={boxRef} className="flex justify-center empty:hidden" />
      {failed && (
        <p className="text-center text-[13px] font-semibold text-[var(--rose)]" role="alert">
          A verificação anti-robô não carregou. Confira a conexão e recarregue.
        </p>
      )}
    </div>
  );
}
