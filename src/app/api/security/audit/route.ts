import { clientIp, rateLimit, readTextLimited, sameOrigin } from "../../../../lib/rate-limit-server";
import { registrarSeguranca } from "../../../../lib/auditoria-servidor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// evento do cliente é sinal fraco: entra marcado e não conta pro alerta.
const EVENTS = new Set([
  "login_ok",
  "login_falhou",
  "login_bloqueado_local",
  "recuperacao_pedida",
  "link_pedido",
  "cadastro_pedido",
  "sessao_travada",
  "sessao_destravada",
  "sessao_expirada",
]);

const noStore = { "cache-control": "no-store" };

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return Response.json({ error: "recusado" }, { status: 403, headers: noStore });
  }
  const ip = clientIp(request);
  const limited = rateLimit(`audit:${ip}`, 30, 60_000);
  if (!limited.ok) {
    return Response.json(
      { error: "muitas tentativas" },
      { status: 429, headers: { ...noStore, "retry-after": String(limited.retryAfterSeconds) } },
    );
  }
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) {
    return Response.json({ error: "tipo inválido" }, { status: 415, headers: noStore });
  }
  const text = await readTextLimited(request, 256).catch(() => null);
  if (text === null) {
    return Response.json({ error: "grande demais" }, { status: 413, headers: noStore });
  }
  let event = "";
  try {
    const body = JSON.parse(text) as { event?: unknown };
    event = typeof body.event === "string" ? body.event : "";
  } catch {
    event = "";
  }
  if (!EVENTS.has(event)) {
    return Response.json({ error: "evento inválido" }, { status: 400, headers: noStore });
  }
  const perEvent = rateLimit(`audit:${ip}:${event}`, 10, 60_000);
  if (!perEvent.ok) {
    return new Response(null, { status: 204, headers: noStore });
  }
  registrarSeguranca({
    evento: "cliente",
    resultado: event.endsWith("_ok") || event.endsWith("_destravada") ? "ok" : "recusado",
    detalhe: event,
    request,
  });
  return new Response(null, { status: 204, headers: noStore });
}
