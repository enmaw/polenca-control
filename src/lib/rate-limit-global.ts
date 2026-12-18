// chave nunca carrega e-mail/IP cru de logado
import { createHash } from "node:crypto";
import { rateLimit } from "./rate-limit-server";

export function rateGlobalConfigurado(
  env: Record<string, string | undefined> = process.env,
) {
  return Boolean(
    env.UPSTASH_REDIS_REST_URL?.startsWith("https://") &&
      env.UPSTASH_REDIS_REST_TOKEN,
  );
}

export async function rateLimitGlobal(
  key: string,
  limit: number,
  windowMs: number,
  fetchFn: typeof fetch = fetch,
  env: Record<string, string | undefined> = process.env,
): Promise<{ ok: boolean; retryAfterSeconds: number; global: boolean }> {
  if (!rateGlobalConfigurado(env)) {
    return { ...rateLimit(key, limit, windowMs), global: false };
  }
  // chave é hash, pra não guardar IP/id em texto no Redis
  const janela = Math.floor(Date.now() / windowMs);
  const chave = `polenca:rl:${createHash("sha256")
    .update(`${key}:${windowMs}:${janela}`)
    .digest("hex")
    .slice(0, 40)}`;
  try {
    const resposta = await fetchFn(`${env.UPSTASH_REDIS_REST_URL}/pipeline`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.UPSTASH_REDIS_REST_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", chave],
        ["PEXPIRE", chave, String(windowMs), "NX"],
        ["PTTL", chave],
      ]),
      signal: AbortSignal.timeout(2_000),
    });
    if (!resposta.ok) throw new Error("upstash");
    const dados = (await resposta.json()) as { result?: unknown }[];
    const total = Number(dados[0]?.result ?? 0);
    const ttl = Number(dados[2]?.result ?? windowMs);
    if (!Number.isFinite(total) || total <= 0) throw new Error("upstash");
    if (total > limit) {
      return {
        ok: false,
        retryAfterSeconds: Math.max(1, Math.ceil((ttl > 0 ? ttl : windowMs) / 1000)),
        global: true,
      };
    }
    return { ok: true, retryAfterSeconds: 0, global: true };
  } catch {
    // Redis fora do ar não abre a porteira: volta pro limite local
    return { ...rateLimit(key, limit, windowMs), global: false };
  }
}

// checar bloqueio não conta hit
export async function consultarRateGlobal(
  key: string,
  windowMs: number,
  fetchFn: typeof fetch = fetch,
  env: Record<string, string | undefined> = process.env,
): Promise<number | null> {
  if (!rateGlobalConfigurado(env)) return null;
  const janela = Math.floor(Date.now() / windowMs);
  const chave = `polenca:rl:${createHash("sha256")
    .update(`${key}:${windowMs}:${janela}`)
    .digest("hex")
    .slice(0, 40)}`;
  try {
    const resposta = await fetchFn(
      `${env.UPSTASH_REDIS_REST_URL}/get/${chave}`,
      {
        headers: { authorization: `Bearer ${env.UPSTASH_REDIS_REST_TOKEN}` },
        signal: AbortSignal.timeout(2_000),
      },
    );
    if (!resposta.ok) return null;
    const dados = (await resposta.json()) as { result?: unknown };
    const total = Number(dados.result ?? 0);
    return Number.isFinite(total) ? total : null;
  } catch {
    return null;
  }
}
