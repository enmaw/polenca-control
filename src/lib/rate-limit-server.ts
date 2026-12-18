import { isIP } from "node:net";

type Bucket = { hits: number[]; windowMs: number };
const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;
let lastCleanupAt = 0;

// IPv6 vem em bloco: quem tem um /64 troca o endereço a cada pedido
// e furava o limite por IP. A chave do limite é o /64, não o endereço.
// IPv4 mapeado em IPv6 (::ffff:1.2.3.4) volta a ser o IPv4.
function normalizeIp(raw: string): string | null {
  const ip = raw.trim().toLowerCase().replace(/^\[|\]$/g, "");
  const kind = isIP(ip);
  if (kind === 4) return ip;
  if (kind !== 6) return null;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (mapped) return mapped[1];
  const [head, tail] = ip.split("::");
  const headParts = head ? head.split(":") : [];
  const tailParts = tail ? tail.split(":") : [];
  const parts = ip.includes("::")
    ? [...headParts, ...Array(8 - headParts.length - tailParts.length).fill("0"), ...tailParts]
    : ip.split(":");
  if (parts.length !== 8) return null;
  const prefix = parts.slice(0, 4).map((p) => parseInt(p || "0", 16).toString(16));
  return `${prefix.join(":")}::/64`;
}

export function clientIp(request: Request): string {
  // na Vercel quem escreve esses headers é a borda (cliente não forja
  // IP). fora dela, só entra valor com cara de IP: lixo vira "sem-ip"
  // e não cria bucket novo a cada pedido
  for (const header of ["x-vercel-forwarded-for", "x-real-ip", "x-forwarded-for"]) {
    const first = request.headers.get(header)?.split(",")[0];
    const ip = first ? normalizeIp(first) : null;
    if (ip) return ip;
  }
  return "sem-ip";
}

// limpa só o que venceu na janela do próprio bucket: limpar com a
// janela de quem chamou apagava hit válido de limite mais longo
function cleanupExpired(now: number): boolean {
  if (now - lastCleanupAt < 1_000) return false;
  lastCleanupAt = now;
  for (const [k, bucket] of buckets) {
    bucket.hits = bucket.hits.filter((t) => now - t < bucket.windowMs);
    if (!bucket.hits.length) buckets.delete(k);
  }
  return true;
}

function bucketFor(key: string, windowMs: number, now: number): Bucket | null {
  const existing = buckets.get(key);
  if (existing) {
    existing.windowMs = Math.max(existing.windowMs, windowMs);
    return existing;
  }
  if (buckets.size >= MAX_BUCKETS) {
    // memória sob ataque tem teto: limpa vencidos e, se continuar
    // cheio, recusa chave nova nesta instância
    cleanupExpired(now);
    if (buckets.size >= MAX_BUCKETS) return null;
  }
  const bucket: Bucket = { hits: [], windowMs };
  buckets.set(key, bucket);
  return bucket;
}

export function rateLimitCheck(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): { ok: boolean; retryAfterSeconds: number } {
  const bucket = bucketFor(key, windowMs, now);
  if (!bucket) return { ok: false, retryAfterSeconds: 60 };
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);
  if (bucket.hits.length >= limit) {
    return {
      ok: false,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.hits[0] + windowMs - now) / 1000)),
    };
  }
  return { ok: true, retryAfterSeconds: 0 };
}

export function recordRateHit(key: string, windowMs: number, now = Date.now()) {
  const bucket = bucketFor(key, windowMs, now);
  if (!bucket) return;
  bucket.hits = [...bucket.hits.filter((t) => now - t < windowMs), now];
}

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): { ok: boolean; retryAfterSeconds: number } {
  const checked = rateLimitCheck(key, limit, windowMs, now);
  if (checked.ok) recordRateHit(key, windowMs, now);
  return checked;
}

export function sameOrigin(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") return false;
  const origin = request.headers.get("origin");
  // GET same-origin não manda Origin; Sec-Fetch-Site o navegador
  // põe e outro site não forja. sem nenhum dos dois, recusa
  if (!origin) return fetchSite === "same-origin";
  try {
    const parsed = new URL(origin);
    // Origin de verdade é só esquema+host: caminho, usuário ou query
    // aqui é header montado à mão, não navegador
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return false;
    if (parsed.pathname !== "/" && parsed.pathname !== "") return false;
    // em produção só https vale (http no mesmo host é página rebaixada);
    // fora dela o dev local em http continua funcionando
    if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") return false;
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    return parsed.host === (request.headers.get("host") ?? new URL(request.url).host);
  } catch {
    return false;
  }
}

// corpo com teto durante a leitura: request.text() so confere o
// tamanho depois de ja ter enchido a memoria. null = passou do teto
export async function readTextLimited(
  request: Request,
  maxBytes: number,
): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}
