

export interface AutoRefreshInput {
  hasController: boolean;
  dirty: boolean;
  alreadyReloaded: boolean;
  msSinceLoad: number;
  interacted?: boolean;
  hidden?: boolean;
}

// recarrega sozinho sem texto não salvo: aba com JS velho sob SW
// novo mistura builds
export function shouldAutoRefresh(i: AutoRefreshInput): boolean {
  if (!i.hasController || i.dirty || i.alreadyReloaded) return false;
  return true;
}

export const UPDATE_SNOOZE_MS = 2 * 60_000;

export function parseSwVersion(script: string): string | null {
  const current = script.match(/const VERSION = "([A-Za-z0-9._-]+)"/);
  if (current) return current[1];
  const legacy = script.match(/polenca-([A-Za-z0-9._-]+)/);
  return legacy ? legacy[1] : null;
}

export function sanitizeBuildVersion(version: string): string {
  return version.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 64) || "dev";
}

export function isVersionMismatch(
  pageBuild: string | null | undefined,
  servedSwVersion: string | null | undefined,
): boolean {
  if (!pageBuild || !servedSwVersion) return false;
  return sanitizeBuildVersion(pageBuild) !== sanitizeBuildVersion(servedSwVersion);
}

export function recentlyReloaded(stored: string | null, now: number): boolean {
  if (!stored) return false;
  const at = Number(stored);
  if (!Number.isFinite(at) || at <= 0) return false;
  return now - at < 30_000;
}
