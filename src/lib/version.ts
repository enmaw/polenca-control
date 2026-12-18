export const RELEASE_DATE = "2026-12-18";

export function buildStampDate(stamp: string | undefined): string | null {
  const match = /^build-([0-9a-z]+)$/.exec(stamp ?? "");
  if (!match) return null;
  const ms = parseInt(match[1], 36);
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function writtenVersionDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const monthName = new Intl.DateTimeFormat("pt-BR", { month: "long" })
    .format(new Date(year, month - 1, day))
    .toLocaleLowerCase("pt-BR");
  return `${day} de ${monthName} de ${year}`;
}

export function friendlyVersion(stamp: string | undefined): string {
  return `versão de ${writtenVersionDate(buildStampDate(stamp) ?? RELEASE_DATE)}`;
}
