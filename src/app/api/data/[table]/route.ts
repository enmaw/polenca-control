import {
  clearAuthCookies, csrfOk, freshSession, jsonWithCookies, readSession,
  sessionCookies, sessionIdleState, supabaseEnv,
} from "../../../../lib/server-session";
import { clientIp, rateLimit, readTextLimited } from "../../../../lib/rate-limit-server";
import {
  contarEventoAlerta, registrarSeguranca,
} from "../../../../lib/auditoria-servidor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TABLES = new Set([
  "tasks", "habits", "habit_logs", "events", "transactions", "bills",
  "bill_payments", "checkins", "goals", "water_logs", "reading",
  "settings", "weekly_notes", "focus_logs", "credit_cards", "projects",
  "notes", "subjects", "study_items", "study_topics", "certificates",
  "debts", "category_budgets", "push_subscriptions",
]);

const QUERY_KEYS = /^(select|order|limit|offset|on_conflict|[a-z_]+)$/;
const SELECT_OK = /^(\*|[a-z_]+(,[a-z_]+)*)$/;
const ORDER_OK = /^[a-z_]+(\.(asc|desc))?(\.(nullsfirst|nullslast))?(,[a-z_]+(\.(asc|desc))?(\.(nullsfirst|nullslast))?)*$/;
// outro alvo de conflito vira oráculo de existência: só PK, user_id e endpoint.
const ON_CONFLICT_OK = new Set(["id", "user_id", "endpoint"]);
const PREFER_OK = /^(return=(minimal|representation|headers-only)|resolution=(merge-duplicates|ignore-duplicates)|count=(exact|planned|estimated))(,\s*(return=(minimal|representation|headers-only)|resolution=(merge-duplicates|ignore-duplicates)|count=(exact|planned|estimated)))*$/;

async function handle(
  request: Request,
  context: { params: Promise<{ table: string }> },
) {
  const { table } = await context.params;
  if (!TABLES.has(table)) return jsonWithCookies({ error: "not found" }, 404);
  const current = readSession(request);
  if (!current) return jsonWithCookies({ error: "auth session missing" }, 401);
  const idle = sessionIdleState(current);
  if (idle === "signout") {
    return jsonWithCookies({ error: "auth session missing" }, 401, clearAuthCookies());
  }
  if (idle === "lock") {
    return jsonWithCookies({ error: "sessao travada" }, 423);
  }
  if (!csrfOk(request, current)) return jsonWithCookies({ error: "pedido recusado" }, 403);

  const limited = rateLimit(`bff-data:${current.user.id}:${clientIp(request)}`, 300, 60_000);
  if (!limited.ok) return jsonWithCookies({ error: "rate limit exceeded" }, 429);

  const url = new URL(request.url);
  if (url.search.length > 8192) return jsonWithCookies({ error: "pedido grande" }, 414);
  for (const [name, value] of url.searchParams) {
    if (!QUERY_KEYS.test(name) || ["or", "and", "not"].includes(name) || value.length > 4096) {
      return jsonWithCookies({ error: "consulta recusada" }, 400);
    }
    if (name === "select" && !SELECT_OK.test(value)) {
      return jsonWithCookies({ error: "consulta recusada" }, 400);
    }
    if (name === "order" && !ORDER_OK.test(value)) {
      return jsonWithCookies({ error: "consulta recusada" }, 400);
    }
    if ((name === "limit" || name === "offset") &&
        (!/^\d{1,7}$/.test(value) || Number(value) > (name === "limit" ? 10_000 : 1_000_000))) {
      return jsonWithCookies({ error: "consulta recusada" }, 400);
    }
    if (name === "on_conflict" && !ON_CONFLICT_OK.has(value)) {
      return jsonWithCookies({ error: "consulta recusada" }, 400);
    }
  }

  let body: string | undefined;
  if (request.method !== "GET" && request.method !== "HEAD") {
    const text = await readTextLimited(request, 2_000_000);
    if (text === null) return jsonWithCookies({ error: "pedido grande" }, 413);
    if (text) {
      try {
        const parsed: unknown = JSON.parse(text);
        // dono é sempre quem está na sessão, nunca o que veio no corpo
        const rows = Array.isArray(parsed) ? parsed : [parsed];
        for (const row of rows) {
          if (row && typeof row === "object" && !Array.isArray(row)) {
            (row as Record<string, unknown>).user_id = current.user.id;
            // created_at forjado furava a fila do cron de push
            if (table === "push_subscriptions") {
              delete (row as Record<string, unknown>).created_at;
            }
          }
        }
        body = JSON.stringify(parsed);
      } catch {
        return jsonWithCookies({ error: "pedido incompleto" }, 400);
      }
    }
  }

  let fresh = await freshSession(current);
  if (fresh && request.method !== "GET" && request.method !== "HEAD") {
    fresh = { ...fresh, lastActivityAt: Date.now() };
  }
  if (!fresh) return jsonWithCookies({ error: "auth session missing" }, 401);
  const { url: supabaseUrl, anonKey } = supabaseEnv();
  if (!supabaseUrl || !anonKey) return jsonWithCookies({ error: "não configurado" }, 503);

  const headers = new Headers({
    apikey: anonKey,
    authorization: `Bearer ${fresh.access}`,
    "content-type": "application/json",
  });
  for (const name of ["accept", "prefer", "range", "range-unit"]) {
    const value = request.headers.get(name);
    if (!value || value.length > 512) continue;
    // prefer/range crus deixavam tx=rollback e afins passarem
    if (name === "prefer" && !PREFER_OK.test(value)) continue;
    if (name === "range" && !/^\d+-\d*$/.test(value)) continue;
    if (name === "range-unit" && value !== "items") continue;
    headers.set(name, value);
  }

  let upstream: Response;
  try {
    upstream = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/rest/v1/${table}${url.search}`,
      {
        method: request.method, headers, body, cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      },
    );
  } catch {
    return jsonWithCookies({ error: "servidor de dados não respondeu" }, 502);
  }
  // erro do PostgREST não volta cru; cliente só precisa do status.
  if (upstream.status >= 400) {
    const responseHeaders = new Headers({
      "cache-control": "no-store",
      "content-type": "application/json",
    });
    if (fresh.access !== current.access || fresh.lastActivityAt !== current.lastActivityAt) {
      for (const value of sessionCookies(fresh)) responseHeaders.append("set-cookie", value);
    }
    return new Response(
      JSON.stringify({ error: "pedido recusado", code: String(upstream.status) }),
      { status: upstream.status, headers: responseHeaders },
    );
  }
  const responseHeaders = new Headers({ "cache-control": "no-store" });
  for (const name of ["content-type", "content-range", "preference-applied"]) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  if (fresh.access !== current.access || fresh.lastActivityAt !== current.lastActivityAt) {
    for (const value of sessionCookies(fresh)) responseHeaders.append("set-cookie", value);
  }
  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

async function handleAuditado(
  request: Request,
  context: { params: Promise<{ table: string }> },
) {
  try {
    const resposta = await handle(request, context);
    const status = resposta.status;
    if (status === 403) {
      registrarSeguranca({ evento: "dados", resultado: "csrf", status, request });
      contarEventoAlerta("csrf");
    } else if (status === 423) {
      registrarSeguranca({ evento: "dados", resultado: "travada", status, request });
      contarEventoAlerta("travada_423");
    } else if (status === 429) {
      registrarSeguranca({ evento: "dados", resultado: "rate_limit", status, request });
      contarEventoAlerta("rate_limit");
    } else if (status >= 500) {
      registrarSeguranca({ evento: "dados", resultado: "erro_5xx", status, request });
      contarEventoAlerta("erro_5xx");
    }
    return resposta;
  } catch {
    registrarSeguranca({
      evento: "dados", resultado: "erro_5xx", status: 500,
      detalhe: "excecao", request,
    });
    contarEventoAlerta("erro_5xx");
    return jsonWithCookies({ error: "erro interno" }, 500);
  }
}

export const GET = handleAuditado;
export const POST = handleAuditado;
export const PATCH = handleAuditado;
export const DELETE = handleAuditado;
