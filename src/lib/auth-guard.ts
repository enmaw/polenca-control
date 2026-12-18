// trava local de força bruta; o limite de verdade é do Supabase
const KEY = "polenca-auth-falhas-v1";
const WINDOW_MS = 15 * 60 * 1000;
const DELAYS_MS = [0, 0, 5_000, 15_000, 30_000, 60_000, 300_000];

type Failures = Record<string, number[]>;

function load(): Failures {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Failures = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
      if (Array.isArray(value)) {
        out[key] = value.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      }
    }
    return out;
  } catch {
    return {};
  }
}

function save(value: Failures) {
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
  }
}

const bucket = (action: string, email: string) =>
  `${action}:${email.trim().toLowerCase().slice(0, 254)}`;

export function authRetryDelayMs(failureCount: number): number {
  return DELAYS_MS[Math.min(Math.max(failureCount, 0), DELAYS_MS.length - 1)];
}

export function authBlockedForMs(action: string, email: string, now = Date.now()): number {
  const failures = (load()[bucket(action, email)] ?? []).filter((t) => now - t < WINDOW_MS);
  if (!failures.length) return 0;
  const delay = authRetryDelayMs(failures.length);
  return Math.max(0, failures[failures.length - 1] + delay - now);
}

export function recordAuthFailure(action: string, email: string, now = Date.now()) {
  const all = load();
  const key = bucket(action, email);
  all[key] = [...(all[key] ?? []).filter((t) => now - t < WINDOW_MS), now].slice(-20);
  save(all);
}

export function clearAuthFailures(action: string, email: string) {
  const all = load();
  delete all[bucket(action, email)];
  save(all);
}

export function authBlockedMessage(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return seconds < 60
    ? `Muitas tentativas. Espere ${seconds}s e tente de novo.`
    : `Muitas tentativas. Espere ${Math.ceil(seconds / 60)} min e tente de novo.`;
}
