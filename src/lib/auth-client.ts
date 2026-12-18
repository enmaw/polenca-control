"use client";

import type { PasskeyInfo } from "./passkey";

// manda a credencial uma vez e recebe só o perfil; token nenhum volta
export interface AuthUser {
  id: string;
  email: string | null;
  created_at: string | null;
  last_sign_in_at: string | null;
  new_email: string | null;
  user_metadata: Record<string, unknown>;
}

export interface SessionInfo {
  authenticatedAt: number;
  lastActivityAt: number;
  expiresAt: number;
  locksAt: number;
  idleSignoutAt: number;
}

export interface DeviceInfo {
  resumo: string;
  primeiroEm: string;
  ultimoEm: string;
  atual: boolean;
}

export interface AuthResult {
  user: AuthUser | null;
  session?: SessionInfo | null;
  recovering?: boolean;
  locked?: boolean;
  needsConfirmation?: boolean;
  configured?: boolean;
  error?: string;
  status: number;
  challengeId?: string;
  options?: Record<string, unknown>;
  passkey?: PasskeyInfo;
  passkeys?: PasskeyInfo[];
  devices?: DeviceInfo[] | null;
}

export function csrfToken(): string {
  for (const part of document.cookie.split(";")) {
    const eq = part.indexOf("=");
    const name = part.slice(0, eq).trim();
    if (name === "__Host-polenca-csrf" || name === "polenca-csrf") {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return "";
}

export async function authApi(
  action: string,
  body: Record<string, unknown> = {},
): Promise<AuthResult> {
  const res = await fetch(`/api/auth/${action}`, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "content-type": "application/json",
      "x-polenca-csrf": csrfToken(),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json().catch(() => ({}))) as Omit<AuthResult, "status">;
  const result = { ...data, user: data.user ?? null, status: res.status };
  if (result.user && ["login", "signup", "exchange", "unlock", "passkey-login-verify"].includes(action)) {
    window.dispatchEvent(new CustomEvent("polenca-auth", { detail: result }));
  }
  return result;
}

export async function fetchSession(): Promise<AuthResult> {
  const res = await fetch("/api/auth/session", {
    credentials: "same-origin",
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as Omit<AuthResult, "status">;
  return { ...data, user: data.user ?? null, status: res.status };
}

export function clearLegacySessionKeys(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && /^sb-.*-auth-token/.test(key)) keys.push(key);
    }
    for (const key of keys) localStorage.removeItem(key);
  } catch {
  }
}
