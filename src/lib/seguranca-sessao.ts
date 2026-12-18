// trava com senha depois de 2h sem uso, sai depois de 12h e pede
// senha de novo a cada 7 dias mesmo usando todo dia
export const SESSION_LOCK_MS = 2 * 60 * 60 * 1000;
export const SESSION_IDLE_SIGNOUT_MS = 12 * 60 * 60 * 1000;
export const SESSION_ABSOLUTE_MS = 7 * 24 * 60 * 60 * 1000;

export type SessionGuardState = "ok" | "lock" | "signout";

export function sessionGuardState(
  now: number,
  lastActivityAt: number,
  authenticatedAt: number,
): SessionGuardState {
  if (!Number.isFinite(lastActivityAt) || !Number.isFinite(authenticatedAt)) return "lock";
  if (now - lastActivityAt >= SESSION_IDLE_SIGNOUT_MS) return "signout";
  if (now - lastActivityAt >= SESSION_LOCK_MS) return "lock";
  if (now - authenticatedAt >= SESSION_ABSOLUTE_MS) return "lock";
  return "ok";
}

export function formatSessionMoment(at: number | null | undefined, now = Date.now()): string | null {
  if (typeof at !== "number" || !Number.isFinite(at) || at <= 0) return null;
  const date = new Date(at);
  const hora = new Intl.DateTimeFormat("pt-BR", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
  const dia = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const hoje = new Date(now);
  const diaHoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime();
  const diffDias = Math.round((diaHoje - dia) / 86_400_000);
  if (diffDias === 0) return `hoje às ${hora}`;
  if (diffDias === 1) return `ontem às ${hora}`;
  if (diffDias === -1) return `amanhã às ${hora}`;
  const rotulo = new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() !== hoje.getFullYear() ? { year: "numeric" } : {}),
  }).format(date);
  return `${rotulo} às ${hora}`;
}

const activityKey = (userId: string) => `polenca-ultima-atividade:${userId}`;
const authKey = (userId: string) => `polenca-autenticado-em:${userId}`;

function readTime(key: string): number | null {
  try {
    const value = Number(localStorage.getItem(key));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function writeTime(key: string, value: number) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
  }
}

export function loadSessionTimes(userId: string, lastSignInAt?: string | null) {
  const now = Date.now();
  const lastActivityAt = readTime(activityKey(userId)) ?? now;
  const fromServer = lastSignInAt ? Date.parse(lastSignInAt) : NaN;
  const authenticatedAt =
    readTime(authKey(userId)) ??
    (Number.isFinite(fromServer) ? fromServer : now);
  writeTime(activityKey(userId), lastActivityAt);
  writeTime(authKey(userId), authenticatedAt);
  return { lastActivityAt, authenticatedAt };
}

export function markSessionActivity(userId: string, now = Date.now()) {
  writeTime(activityKey(userId), now);
}

export function markSessionAuthenticated(userId: string, now = Date.now()) {
  writeTime(authKey(userId), now);
  writeTime(activityKey(userId), now);
}

export function clearSessionTimes(userId: string | null) {
  if (!userId) return;
  try {
    localStorage.removeItem(activityKey(userId));
    localStorage.removeItem(authKey(userId));
  } catch {
  }
}
