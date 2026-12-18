import {
  createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual,
} from "node:crypto";
import { createClient, type Session, type SupabaseClient, type User } from "@supabase/supabase-js";
import { sameOrigin } from "./rate-limit-server";

// token só cifrado em cookie httpOnly; JS nunca vê
export interface BffUser {
  id: string;
  email: string | null;
  created_at: string | null;
  last_sign_in_at: string | null;
  new_email: string | null;
  user_metadata: Record<string, unknown>;
}

export interface SessionPayload {
  v: 1;
  access: string;
  refresh: string;
  expiresAt: number;
  authAt: number;
  // última atividade de verdade (login, edição, ping de uso): a
  // trava de 2h/12h vale no servidor, não só escondendo a tela
  lastActivityAt?: number;
  csrf: string;
  recovery?: boolean;
  recoveryAt?: number;
  user: BffUser;
}

export interface PendingPayload {
  v: 1;
  verifier: string;
  purpose: "login" | "signup" | "recovery";
  exp: number;
}

const prod = () => process.env.NODE_ENV === "production";
export const sessionCookieName = () => (prod() ? "__Host-polenca-session" : "polenca-session");
export const pendingCookieName = () => (prod() ? "__Host-polenca-pending" : "polenca-pending");
export const csrfCookieName = () => (prod() ? "__Host-polenca-csrf" : "polenca-csrf");
export const passkeyCookieName = () => (prod() ? "__Host-polenca-passkey" : "polenca-passkey");
export const SESSION_MAX_MS = 7 * 24 * 60 * 60_000;

export function supabaseEnv() {
  return {
    url: process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    anonKey: process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  };
}

function secret(): string | null {
  // produção exige segredo próprio: reusar outro mistura as chaves
  // (vazar um decifra o cookie)
  const configured = process.env.BFF_SESSION_SECRET;
  // segredo curto vira chave AES fraca pra cookie vazado: fail-closed
  if (configured) return configured.length >= 32 ? configured : null;
  if (prod()) return null;
  return process.env.CRON_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? null;
}

export function bffConfigured(): boolean {
  const { url, anonKey } = supabaseEnv();
  return Boolean(url && anonKey && secret());
}

function key(): Buffer {
  const value = secret();
  if (!value) throw new Error("BFF sem segredo de sessão");
  return createHash("sha256").update(`polenca-bff:${value}`).digest();
}

export function seal(payload: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([
    cipher.update(JSON.stringify(payload), "utf8"),
    cipher.final(),
  ]);
  return [iv, cipher.getAuthTag(), body]
    .map((part) => part.toString("base64url"))
    .join(".");
}

export function unseal<T>(value: string | null | undefined): T | null {
  if (!value || value.length > 16_384) return null;
  try {
    const [iv, tag, body] = value.split(".").map((p) => Buffer.from(p, "base64url"));
    if (!iv || !tag || !body) return null;
    const decipher = createDecipheriv("aes-256-gcm", key(), iv);
    decipher.setAuthTag(tag);
    return JSON.parse(
      Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8"),
    ) as T;
  } catch {
    return null;
  }
}

export function cookieValue(request: Request, name: string): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

function cookie(name: string, value: string, maxAge: number, httpOnly: boolean): string {
  return [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${Math.max(0, Math.floor(maxAge))}`,
    "SameSite=Lax",
    ...(prod() ? ["Secure"] : []),
    ...(httpOnly ? ["HttpOnly"] : []),
  ].join("; ");
}

export function sessionCookies(payload: SessionPayload): string[] {
  const left = Math.max(0, (payload.authAt + SESSION_MAX_MS - Date.now()) / 1000);
  return [
    cookie(sessionCookieName(), seal(payload), left, true),
    cookie(csrfCookieName(), payload.csrf, left, false),
  ];
}

export function pendingCookies(payload: PendingPayload, csrf: string): string[] {
  const left = Math.max(0, (payload.exp - Date.now()) / 1000);
  return [
    cookie(pendingCookieName(), seal(payload), left, true),
    cookie(csrfCookieName(), csrf, Math.max(left, 3600), false),
  ];
}

export function csrfCookie(csrf: string): string {
  return cookie(csrfCookieName(), csrf, 3600, false);
}

export function clearPendingCookie(): string {
  return cookie(pendingCookieName(), "", 0, true);
}

// desafio de passkey amarrado a quem confirmou a senha: sessão
// roubada sem a senha não cadastra passkey própria
export interface PasskeyChallengePayload {
  v: 1;
  challengeId: string;
  userId: string;
  exp: number;
}

export function passkeyChallengeCookie(payload: PasskeyChallengePayload): string {
  const left = Math.max(0, (payload.exp - Date.now()) / 1000);
  return cookie(passkeyCookieName(), seal(payload), left, true);
}

export function readPasskeyChallenge(
  request: Request,
): PasskeyChallengePayload | null {
  const payload = unseal<PasskeyChallengePayload>(
    cookieValue(request, passkeyCookieName()),
  );
  if (!payload || payload.v !== 1 || !payload.challengeId || !payload.userId ||
      payload.exp < Date.now()) {
    return null;
  }
  return payload;
}

export function clearPasskeyChallengeCookie(): string {
  return cookie(passkeyCookieName(), "", 0, true);
}

export function clearAuthCookies(): string[] {
  return [
    cookie(sessionCookieName(), "", 0, true),
    cookie(pendingCookieName(), "", 0, true),
    cookie(passkeyCookieName(), "", 0, true),
    cookie(csrfCookieName(), "", 0, false),
  ];
}

export const SESSION_LOCK_MS = 2 * 60 * 60_000;
export const SESSION_IDLE_SIGNOUT_MS = 12 * 60 * 60_000;

export function sessionIdleState(
  payload: SessionPayload,
  now = Date.now(),
): "ok" | "lock" | "signout" {
  const last = payload.lastActivityAt ?? payload.authAt;
  if (!Number.isFinite(last)) return "lock";
  if (now - last >= SESSION_IDLE_SIGNOUT_MS) return "signout";
  if (now - last >= SESSION_LOCK_MS) return "lock";
  return "ok";
}

export interface SessionInfo {
  authenticatedAt: number;
  lastActivityAt: number;
  expiresAt: number;
  locksAt: number;
  idleSignoutAt: number;
}

export function sessionInfo(payload: SessionPayload): SessionInfo | null {
  const last = payload.lastActivityAt ?? payload.authAt;
  if (!Number.isFinite(payload.authAt) || !Number.isFinite(last)) return null;
  return {
    authenticatedAt: payload.authAt,
    lastActivityAt: last,
    expiresAt: payload.authAt + SESSION_MAX_MS,
    locksAt: last + SESSION_LOCK_MS,
    idleSignoutAt: last + SESSION_IDLE_SIGNOUT_MS,
  };
}

export function readSession(request: Request): SessionPayload | null {
  const payload = unseal<SessionPayload>(cookieValue(request, sessionCookieName()));
  if (!payload || payload.v !== 1 || !payload.access || !payload.refresh) return null;
  if (Date.now() - payload.authAt > SESSION_MAX_MS) return null;
  return payload;
}

export function readPending(request: Request): PendingPayload | null {
  const payload = unseal<PendingPayload>(cookieValue(request, pendingCookieName()));
  if (!payload || payload.v !== 1 || !payload.verifier || payload.exp < Date.now()) return null;
  return payload;
}

export const newCsrf = () => randomBytes(32).toString("base64url");

function equal(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

// CSRF: mesma origem + header + token do cookie legível
export function csrfOk(request: Request, session?: SessionPayload | null): boolean {
  if (!sameOrigin(request)) return false;
  const header = request.headers.get("x-polenca-csrf") ?? "";
  const fromCookie = cookieValue(request, csrfCookieName()) ?? "";
  if (!header || !fromCookie || !equal(header, fromCookie)) return false;
  return !session || equal(header, session.csrf);
}

export function pendingEmail(email: string | null, next: string | null | undefined) {
  const pending = next?.trim() || null;
  if (!pending || pending.toLowerCase() === email?.trim().toLowerCase()) return null;
  return pending;
}

export function profile(user: User): BffUser {
  const meta = user.user_metadata ?? {};
  const clean: Record<string, unknown> = {};
  for (const name of ["username", "display_name", "name"]) {
    if (typeof meta[name] === "string") clean[name] = meta[name];
  }
  return {
    id: user.id,
    email: user.email ?? null,
    created_at: user.created_at ?? null,
    last_sign_in_at: user.last_sign_in_at ?? null,
    new_email: pendingEmail(user.email ?? null, user.new_email),
    user_metadata: clean,
  };
}

export function payloadFromSession(
  session: Session,
  previous?: SessionPayload | null,
  extra: { authAt?: number; recovery?: boolean } = {},
): SessionPayload {
  return {
    v: 1,
    access: session.access_token,
    refresh: session.refresh_token,
    expiresAt: (session.expires_at ?? Math.floor(Date.now() / 1000) + 3600) * 1000,
    authAt: extra.authAt ?? previous?.authAt ?? Date.now(),
    lastActivityAt: extra.authAt ? Date.now() : previous?.lastActivityAt ?? Date.now(),
    // login/reauth gira o CSRF junto: token de antes não vale depois
    csrf: extra.authAt ? newCsrf() : previous?.csrf ?? newCsrf(),
    recovery: extra.recovery ?? previous?.recovery,
    recoveryAt:
      extra.recovery === true
        ? Date.now()
        : extra.recovery === false
          ? undefined
          : previous?.recoveryAt,
    user: profile(session.user),
  };
}

// cliente do Auth no servidor, com storage só na memória do pedido:
// o verificador PKCE sai daqui pro cookie pendente, nunca pro JS.
export function authClient(storage = new Map<string, string>()): SupabaseClient {
  const { url, anonKey } = supabaseEnv();
  return createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      flowType: "pkce",
      storageKey: "polenca-bff",
      storage: {
        getItem: (k) => storage.get(k) ?? null,
        setItem: (k, v) => void storage.set(k, v),
        removeItem: (k) => void storage.delete(k),
      },
    },
  });
}

export async function clientForSession(payload: SessionPayload) {
  const storage = new Map<string, string>();
  const client = authClient(storage);
  const { data, error } = await client.auth.setSession({
    access_token: payload.access,
    refresh_token: payload.refresh,
  });
  if (error || !data.session) return { client, session: null as Session | null, error };
  return { client, session: data.session, error: null };
}

const refreshing = new Map<string, Promise<SessionPayload | null>>();

// refresh com trava por token: pedidos paralelos dividem o mesmo
// refresh em vez de reusar token rotacionado e derrubar a sessão.
export function freshSession(payload: SessionPayload): Promise<SessionPayload | null> {
  if (payload.expiresAt - Date.now() > 120_000) return Promise.resolve(payload);
  const id = createHash("sha256").update(payload.refresh).digest("hex");
  let pending = refreshing.get(id);
  if (!pending) {
    pending = (async () => {
      const client = authClient();
      const { data, error } = await client.auth.refreshSession({
        refresh_token: payload.refresh,
      });
      if (error || !data.session) return null;
      return payloadFromSession(data.session, payload);
    })().finally(() => refreshing.delete(id));
    refreshing.set(id, pending);
  }
  return pending;
}

export function jsonWithCookies(
  body: Record<string, unknown>,
  status: number,
  cookies: string[] = [],
): Response {
  const headers = new Headers({ "cache-control": "no-store" });
  for (const value of cookies) headers.append("set-cookie", value);
  return Response.json(body, { status, headers });
}
