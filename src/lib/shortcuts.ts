export const G_SEQUENCE_TIMEOUT_MS = 800;

export type GTab = "hoje" | "tarefas" | "financas" | "calendario";

export const G_ROUTES: Record<string, GTab> = {
  h: "hoje",
  t: "tarefas",
  f: "financas",
  c: "calendario",
};

export interface GSequenceResult {
  target: GTab | null;
  pending: boolean;
  consumed: boolean;
}

export function gSequenceStep(
  pendingAt: number | null,
  key: string,
  now: number,
): GSequenceResult {
  const k = key.toLowerCase();
  if (pendingAt != null && now - pendingAt <= G_SEQUENCE_TIMEOUT_MS) {
    const target = G_ROUTES[k] ?? null;
    return { target, pending: false, consumed: true };
  }
  if (k === "g") return { target: null, pending: true, consumed: true };
  return { target: null, pending: false, consumed: false };
}
