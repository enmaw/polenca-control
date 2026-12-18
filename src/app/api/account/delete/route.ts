// só no servidor: id vem do JWT, nunca do corpo; service role não sai daqui.
import { createClient } from "@supabase/supabase-js";
import {
  ACCOUNT_DATA_TABLES,
  validateDeleteAccountBody,
} from "../../../../lib/delete-account";
import { clientIp, rateLimit, rateLimitCheck, recordRateHit } from "../../../../lib/rate-limit-server";
import {
  clearAuthCookies, csrfOk, freshSession, readSession,
} from "../../../../lib/server-session";
import {
  contarEventoAlerta, registrarSeguranca,
} from "../../../../lib/auditoria-servidor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body: Record<string, unknown>, status: number) {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

const noPersist = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};

export async function POST(request: Request) {
  const current = readSession(request);
  if (!current || !csrfOk(request, current)) {
    registrarSeguranca({
      evento: "conta_excluida", resultado: "csrf", status: 403,
      acao: "delete", request,
    });
    contarEventoAlerta("csrf");
    return json({ error: "Pedido recusado — nada foi apagado." }, 403);
  }

  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) {
    return json({ error: "Pedido recusado — nada foi apagado." }, 415);
  }

  const ip = clientIp(request);
  // toda tentativa conta no teto; senha errada tem teto mais apertado, por IP e conta.
  const geral = rateLimit(`delete-geral:${ip}`, 20, 15 * 60_000);
  const limited = geral.ok
    ? rateLimitCheck(`delete:${ip}`, 5, 15 * 60_000)
    : geral;
  if (!limited.ok) {
    return Response.json(
      { error: "Muitas tentativas em pouco tempo. Aguarde e tente de novo — nada foi apagado." },
      { status: 429, headers: { "cache-control": "no-store", "retry-after": String(limited.retryAfterSeconds) } },
    );
  }
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return json(
      {
        error:
          "A exclusão de conta não está configurada no servidor agora. Sua conta não foi excluída.",
      },
      503,
    );
  }

  let body: unknown;
  try {
    const reader = request.body?.getReader();
    if (!reader) throw new Error("sem corpo");
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 4096) {
        await reader.cancel().catch(() => undefined);
        return json({ error: "Pedido grande demais — nada foi apagado." }, 413);
      }
      chunks.push(value);
    }
    const text = new TextDecoder().decode(
      chunks.length === 1
        ? chunks[0]
        : chunks.reduce((acc, c) => {
            const merged = new Uint8Array(acc.byteLength + c.byteLength);
            merged.set(acc);
            merged.set(c, acc.byteLength);
            return merged;
          }, new Uint8Array(0)),
    );
    body = JSON.parse(text);
  } catch {
    return json({ error: "Pedido incompleto — nada foi apagado." }, 400);
  }
  const valid = validateDeleteAccountBody(body);
  if ("error" in valid) return json({ error: valid.error }, 400);

  const fresh = await freshSession(current);
  if (!fresh) {
    return json(
      {
        error:
          "Sua sessão não foi confirmada. Entre de novo e tente outra vez — nada foi apagado.",
      },
      401,
    );
  }
  const anon = createClient(supabaseUrl, anonKey, noPersist);
  const { data: userData, error: userError } = await anon.auth.getUser(fresh.access);
  const user = userData?.user;
  if (userError || !user) {
    return json(
      {
        error:
          "Sua sessão não foi confirmada. Entre de novo e tente outra vez — nada foi apagado.",
      },
      401,
    );
  }
  if (!user.email) {
    return json(
      {
        error:
          "Esta conta não tem e-mail para confirmar a senha, então não consegui excluir. Nada foi apagado.",
      },
      400,
    );
  }

  const limitedUser = rateLimitCheck(`delete-usuario:${user.id}`, 5, 15 * 60_000);
  if (!limitedUser.ok) {
    return Response.json(
      { error: "Muitas tentativas em pouco tempo. Aguarde e tente de novo — nada foi apagado." },
      { status: 429, headers: { "cache-control": "no-store", "retry-after": String(limitedUser.retryAfterSeconds) } },
    );
  }

  const { data: reauth, error: reauthError } =
    await anon.auth.signInWithPassword({
      email: user.email,
      password: valid.password,
      options: { captchaToken: valid.captchaToken },
    });
  if (reauthError || reauth?.user?.id !== user.id) {
    registrarSeguranca({
      evento: "conta_excluida", resultado: "falhou",
      status: reauthError?.status === 429 ? 429 : 401,
      acao: "delete", detalhe: "reauth", request, email: user.email,
    });
    contarEventoAlerta(
      reauthError?.status === 429 ? "rate_limit" : "reauth_falhou",
    );
    recordRateHit(`delete:${ip}`, 15 * 60_000);
    recordRateHit(`delete-usuario:${user.id}`, 15 * 60_000);
    if (reauthError?.status === 429) {
      return json(
        {
          error:
            "Muitas tentativas em pouco tempo. Aguarde um minutinho e tente de novo — nada foi apagado.",
        },
        429,
      );
    }
    return json(
      {
        error:
          "A senha não confere. Confira e tente de novo — nada foi apagado. Se você entrou pelo link do e-mail e ainda não tem senha, defina uma em Ajustes, na parte da conta.",
      },
      401,
    );
  }
  await anon.auth.signOut({ scope: "local" }).catch(() => undefined);

  const admin = createClient(supabaseUrl, serviceKey, noPersist);
  for (const table of ACCOUNT_DATA_TABLES) {
    const { error } = await admin.from(table).delete().eq("user_id", user.id);
    if (error) {
      registrarSeguranca({
        evento: "conta_excluida", resultado: "erro_5xx", status: 500,
        acao: "delete", detalhe: "dados", request,
      });
      contarEventoAlerta("erro_5xx");
      return json(
        {
          error:
            "Não consegui apagar todos os dados agora. Sua conta ainda existe e parte dos dados pode já ter sido apagada; tente de novo para terminar a exclusão.",
        },
        500,
      );
    }
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    registrarSeguranca({
      evento: "conta_excluida", resultado: "erro_5xx", status: 500,
      acao: "delete", detalhe: "auth", request,
    });
    contarEventoAlerta("erro_5xx");
    return json(
      {
        error:
          "Os dados foram apagados, mas não consegui excluir a conta agora. Ela ainda existe; tente de novo para terminar a exclusão.",
      },
      500,
    );
  }

  registrarSeguranca({
    evento: "conta_excluida", resultado: "ok", status: 200,
    acao: "delete", request, email: user.email,
  });
  const response = json({ ok: true }, 200);
  for (const value of clearAuthCookies()) response.headers.append("set-cookie", value);
  return response;
}
