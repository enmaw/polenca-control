import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { csrfToken } from "./auth-client";

// URL/chave daqui são de mentira: tudo passa pelo nosso servidor
export const supabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_POLENCA_BFF === "1" ||
    (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
);

let client: SupabaseClient | null = null;
let sessionRefresh: Promise<unknown> | null = null;

function refreshSessionOnce(): Promise<unknown> {
  sessionRefresh ??= fetch("/api/auth/session", {
    credentials: "same-origin",
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null).finally(() => { sessionRefresh = null; });
  return sessionRefresh;
}

async function bffFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const url = new URL(raw);
  const match = /^\/rest\/v1\/([a-z_]+)$/.exec(url.pathname);
  if (!match) throw new Error("chamada fora do BFF recusada");
  const headers = new Headers(init?.headers);
  headers.delete("authorization");
  headers.delete("apikey");
  headers.set("x-polenca-csrf", csrfToken());
  // sync silencioso tenta de novo com espera crescente (upsert/delete
  // são idempotentes); 401/403 pode ser refresh em outra instância
  let last: Response | null = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const bodyLen = typeof init?.body === "string" ? init.body.length : 0;
      const res = await fetch(`/api/data/${match[1]}${url.search}`, {
        ...init,
        headers,
        credentials: "same-origin",
        // escrita pequena sobrevive ao fechar a aba (keepalive tem
        // teto de ~64KB; corpo grande segue no caminho normal)
        keepalive: init?.keepalive ?? (bodyLen > 0 && bodyLen < 60_000),
        signal: init?.signal ?? AbortSignal.timeout(20_000),
      });
      if (![401, 403, 429].includes(res.status) && res.status < 500) return res;
      if (res.status === 403 && attempt > 0) return res;
      last = res;
      if (res.status === 401 || res.status === 403) {
        await refreshSessionOnce();
        headers.set("x-polenca-csrf", csrfToken());
      }
    } catch (e) {
      if (attempt === 3) throw e;
    }
    await new Promise((r) => setTimeout(r, [400, 1200, 3000][attempt]));
  }
  return last as Response;
}

export function getSupabase(): SupabaseClient | null {
  if (!supabaseConfigured) return null;
  if (!client) {
    client = createClient("https://polenca.invalid", "bff", {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: { fetch: bffFetch },
    });
  }
  return client;
}
