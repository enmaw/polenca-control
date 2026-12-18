
export const GIRO_MAX_MS = 600;

export function giroEase(progresso: number): number {
  const p = Math.min(1, Math.max(0, progresso));
  return 1 - (1 - p) ** 3;
}

export function valorNoGiro(de: number, para: number, progresso: number): number {
  return de + (para - de) * giroEase(progresso);
}

export function duracaoGiro(de: number, para: number): number {
  if (de === para) return 0;
  const distancia = Math.abs(para - de);
  const escala = Math.max(Math.abs(para), Math.abs(de), 1);
  const fracao = Math.min(1, distancia / escala);
  return Math.round(240 + fracao * (GIRO_MAX_MS - 240));
}
