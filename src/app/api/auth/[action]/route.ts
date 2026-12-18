import type { Session } from "@supabase/supabase-js";
import {
  authClient, bffConfigured, clearAuthCookies, clearPasskeyChallengeCookie,
  clearPendingCookie, clientForSession, csrfCookie, csrfOk, freshSession,
  jsonWithCookies, newCsrf, passkeyChallengeCookie, payloadFromSession,
  pendingCookies, profile, readPasskeyChallenge, readPending,
  readSession, sessionCookies, sessionIdleState, sessionInfo,
  type PendingPayload, type SessionPayload,
} from "../../../../lib/server-session";
import { clientIp, readTextLimited } from "../../../../lib/rate-limit-server";
import { rateLimitGlobal } from "../../../../lib/rate-limit-global";
import { validarCaptcha } from "../../../../lib/turnstile-server";
import { cadastroPublico, ACOES_CAPTCHA_PUBLICO } from "../../../../lib/publico";
import { campoIscaPreenchido } from "../../../../lib/honeypot";
import { ipBloqueadoPorIsca, registrarIsca } from "../../../../lib/honeypot-server";
import { validateEmail, validateNewPassword, validateSignup, validateUsername } from "../../../../lib/auth";
import {
  cleanCredential, cleanPasskeyInfo, passkeyErrorCode,
  validChallengeId, validPasskeyId,
} from "../../../../lib/passkey";
import {
  contarEventoAlerta, registrarSeguranca,
} from "../../../../lib/auditoria-servidor";
import {
  aparelhosDaConta, avaliarAcessoPadrao, avisarMudancaPadrao,
} from "../../../../lib/alerta-login";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = Record<string, unknown>;
const str = (body: Body, name: string, max = 512) =>
  typeof body[name] === "string" && (body[name] as string).length <= max
    ? (body[name] as string)
    : null;

async function readBody(request: Request, max = 16_384): Promise<Body | null> {
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) return null;
  const text = await readTextLimited(request, max);
  if (text === null) return null;
  try {
    const parsed: unknown = JSON.parse(text || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Body)
      : null;
  } catch {
    return null;
  }
}

function origin(request: Request): string {
  return new URL(request.url).origin;
}

function pendingFrom(
  storage: Map<string, string>,
  purpose: PendingPayload["purpose"],
  csrf: string,
): string[] {
  const verifier = storage.get("polenca-bff-code-verifier");
  if (!verifier) return [csrfCookie(csrf)];
  return pendingCookies(
    { v: 1, verifier, purpose, exp: Date.now() + 60 * 60_000 },
    csrf,
  );
}

function sessionResponse(
  session: Session,
  previous: SessionPayload | null,
  extra: { authAt?: number; recovery?: boolean; needsConfirmation?: boolean } = {},
) {
  const payload = payloadFromSession(session, previous, extra);
  return jsonWithCookies(
    {
      user: payload.user,
      session: sessionInfo(payload),
      recovering: Boolean(payload.recovery),
      needsConfirmation: Boolean(extra.needsConfirmation),
    },
    200,
    // consome o pending pra propósito velho não contaminar a próxima confirmação.
    [...sessionCookies(payload), clearPendingCookie()],
  );
}

// erro de passkey sem enumerar conta: só código conhecido passa.
function passkeyErro(error: unknown, generico: string, cookies: string[] = []) {
  const code = passkeyErrorCode(error);
  if (code === "rate_limit") {
    return jsonWithCookies({ error: "rate limit exceeded" }, 429, cookies);
  }
  if (code === "passkey_disabled") {
    return jsonWithCookies({ error: code }, 503, cookies);
  }
  return jsonWithCookies({ error: code ?? generico }, 400, cookies);
}

// mexer em passkey pede a senha atual; a sessão da conferência morre na hora.
async function confirmarSenha(
  fresh: SessionPayload,
  password: string,
  captchaToken?: string,
): Promise<boolean> {
  if (!fresh.user.email || !password) return false;
  const client = authClient();
  const { data, error } = await client.auth.signInWithPassword({
    email: fresh.user.email, password, options: { captchaToken },
  });
  if (error || !data.session || data.session.user.id !== fresh.user.id) {
    return false;
  }
  await client.auth.signOut({ scope: "local" }).catch(() => undefined);
  return true;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ action: string }> },
) {
  const { action } = await context.params;
  if (action !== "session") return jsonWithCookies({ error: "not found" }, 404);
  if (!bffConfigured()) return jsonWithCookies({ user: null, configured: false }, 200);
  const current = readSession(request);
  if (!current) {
    return jsonWithCookies({ user: null, configured: true }, 200, [csrfCookie(newCsrf())]);
  }
  const idle = sessionIdleState(current);
  if (idle === "signout") {
    registrarSeguranca({
      evento: "sessao", resultado: "recusado", status: 401,
      acao: "session", detalhe: "expirada", request,
    });
    return jsonWithCookies({ user: null, configured: true }, 401, clearAuthCookies());
  }
  const fresh = await freshSession(current);
  if (!fresh) {
    registrarSeguranca({
      evento: "sessao", resultado: "erro_5xx", status: 503,
      acao: "session", detalhe: "refresh", request,
    });
    contarEventoAlerta("erro_5xx");
    // refresh falhou pode ser instabilidade: 503 sem limpar cookie.
    return jsonWithCookies({ user: null, configured: true }, 503);
  }
  const client = authClient();
  const { data, error } = await client.auth.getUser(fresh.access);
  if (error || !data.user || data.user.id !== fresh.user.id) {
    const status = error?.status ?? 401;
    if (status >= 500) {
      registrarSeguranca({
        evento: "sessao", resultado: "erro_5xx", status: 503,
        acao: "session", detalhe: "auth-fora", request,
      });
      contarEventoAlerta("erro_5xx");
      return jsonWithCookies({ user: null, configured: true }, 503);
    }
    registrarSeguranca({
      evento: "sessao", resultado: "recusado", status: 401,
      acao: "session", detalhe: "invalida", request,
    });
    return jsonWithCookies({ user: null, configured: true }, 401, clearAuthCookies());
  }
  const payload = { ...fresh, user: profile(data.user) };
  return jsonWithCookies(
    {
      user: payload.user,
      session: sessionInfo(payload),
      recovering: Boolean(payload.recovery),
      configured: true,
      locked: idle === "lock",
    },
    200,
    sessionCookies(payload),
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ action: string }> },
) {
  const { action } = await context.params;
  try {
    const resposta = await postAuth(request, context);
    auditarResposta(action, resposta.status, request);
    return resposta;
  } catch {
    registrarSeguranca({
      evento: "login", resultado: "erro_5xx", status: 500,
      acao: action, detalhe: "excecao", request,
    });
    contarEventoAlerta("erro_5xx");
    return jsonWithCookies({ error: "erro interno" }, 500);
  }
}

function auditarResposta(action: string, status: number, request: Request) {
  if (status === 403) {
    registrarSeguranca({
      evento: "login", resultado: "csrf", status, acao: action, request,
    });
    contarEventoAlerta("csrf");
  } else if (status === 429) {
    registrarSeguranca({
      evento: "login", resultado: "rate_limit", status, acao: action, request,
    });
    contarEventoAlerta("rate_limit");
  } else if (status === 423) {
    registrarSeguranca({
      evento: "sessao", resultado: "travada", status, acao: action, request,
    });
    contarEventoAlerta("travada_423");
  } else if (status >= 500) {
    registrarSeguranca({
      evento: "login", resultado: "erro_5xx", status, acao: action, request,
    });
    contarEventoAlerta("erro_5xx");
  } else if (status === 401 && ["login", "unlock", "exchange", "passkey-login-verify"].includes(action)) {
    contarEventoAlerta("login_falhou");
  } else if (
    status === 401 && ["update-password", "change-email"].includes(action)
  ) {
    contarEventoAlerta("reauth_falhou");
  }
}

async function postAuth(
  request: Request,
  context: { params: Promise<{ action: string }> },
) {
  const { action } = await context.params;
  if (!bffConfigured()) return jsonWithCookies({ error: "auth não configurada" }, 503);
  const current = readSession(request);
  if (!csrfOk(request, current)) return jsonWithCookies({ error: "pedido recusado" }, 403);
  const body = await readBody(
    request,
    action === "passkey-login-verify" || action === "passkey-register-verify"
      ? 65_536
      : 16_384,
  );
  if (!body) return jsonWithCookies({ error: "pedido incompleto" }, 400);

  // action fora da lista morre antes do rate limit (bucket sem texto do atacante).
  const ACTIONS = new Set([
    "login", "unlock", "activity", "signup", "reset", "otp", "resend", "exchange",
    "signout", "signout-others", "devices", "update-name", "update-password",
    "change-email",
    "passkey-login-options", "passkey-login-verify",
    "passkey-register-options", "passkey-register-verify",
    "passkey-list", "passkey-delete",
  ]);
  if (!ACTIONS.has(action)) return jsonWithCookies({ error: "not found" }, 404);
  const ip = clientIp(request);
  const limited = await rateLimitGlobal(`bff-auth:${action}:${ip}`, 30, 15 * 60_000);
  if (!limited.ok) {
    return jsonWithCookies(
      { error: "rate limit exceeded" },
      429,
    );
  }
  // sem a env, signup morre aqui mesmo se reabrirem no painel.
  if (action === "signup" && !cadastroPublico()) {
    return jsonWithCookies({ error: "cadastro fechado" }, 403);
  }

  // isca preenchida/IP insistente: erro genérico, sem contar se a conta existe.
  if (ACOES_CAPTCHA_PUBLICO.has(action)) {
    if (campoIscaPreenchido(body)) {
      await registrarIsca(request, ip, "campo");
      return jsonWithCookies({ error: "invalid login credentials" }, 400);
    }
    if (await ipBloqueadoPorIsca(ip)) {
      return jsonWithCookies({ error: "rate limit exceeded" }, 429);
    }
  }

  const email = str(body, "email", 254)?.trim() ?? "";
  const password = str(body, "password", 256) ?? "";
  const captchaBruto = str(body, "captchaToken", 4096) ?? undefined;
  const captcha = await validarCaptcha(action, captchaBruto, ip);
  if (!captcha.ok) return jsonWithCookies({ error: captcha.error }, captcha.status);
  const captchaToken = captcha.tokenParaSupabase;
  const csrf = current?.csrf ?? newCsrf();

  if (action === "login" || action === "unlock") {
    if (validateEmail(email) || !password) return jsonWithCookies({ error: "invalid login credentials" }, 400);
    const client = authClient();
    const { data, error } = await client.auth.signInWithPassword({
      email, password, options: { captchaToken },
    });
    if (error || !data.session) {
      // erro cru enumera conta: só captcha e rate limit passam.
      const msg = error?.message ?? "";
      if (/captcha/i.test(msg)) {
        registrarSeguranca({
          evento: action === "unlock" ? "desbloqueio" : "login",
          resultado: "recusado", status: 400, acao: action,
          detalhe: "captcha", request, email,
        });
        return jsonWithCookies({ error: msg }, 400);
      }
      if (error?.status === 429) return jsonWithCookies({ error: "rate limit exceeded" }, 429);
      registrarSeguranca({
        evento: action === "unlock" ? "desbloqueio" : "login",
        resultado: "falhou", status: 401, acao: action, request, email,
      });
      return jsonWithCookies({ error: "invalid login credentials" }, 401);
    }
    if (action === "unlock" && (!current || data.session.user.id !== current.user.id)) {
      await client.auth.signOut({ scope: "local" }).catch(() => undefined);
      registrarSeguranca({
        evento: "desbloqueio", resultado: "falhou", status: 401,
        acao: action, detalhe: "outra-conta", request, email,
      });
      return jsonWithCookies({ error: "invalid login credentials" }, 401);
    }
    registrarSeguranca({
      evento: action === "unlock" ? "desbloqueio" : "login",
      resultado: "ok", status: 200, acao: action, request, email,
    });
    avaliarAcessoPadrao({
      userId: data.session.user.id,
      tipo: action === "unlock" ? "desbloqueio" : "login",
      request,
    });
    return sessionResponse(data.session, current, { authAt: Date.now(), recovery: false });
  }

  if (action === "passkey-login-options") {
    const client = authClient();
    const { data, error } = await client.auth.passkey.startAuthentication({
      options: { captchaToken },
    });
    if (error || !data) return passkeyErro(error, "invalid login credentials");
    return jsonWithCookies(
      { challengeId: data.challenge_id, options: data.options },
      200,
    );
  }

  if (action === "passkey-login-verify") {
    const unlock = body.unlock === true;
    if (unlock && !current) {
      return jsonWithCookies({ error: "invalid login credentials" }, 401);
    }
    const challengeId = body.challengeId;
    const credential = cleanCredential(body.credential, "get");
    if (!validChallengeId(challengeId) || !credential) {
      return jsonWithCookies({ error: "invalid login credentials" }, 400);
    }
    const client = authClient();
    const { data, error } = await client.auth.passkey.verifyAuthentication(
      { challengeId, credential } as unknown as Parameters<
        typeof client.auth.passkey.verifyAuthentication
      >[0],
    );
    if (error || !data.session) {
      registrarSeguranca({
        evento: unlock ? "desbloqueio" : "login",
        resultado: "falhou", status: 401, acao: action,
        detalhe: "passkey", request,
      });
      return passkeyErro(error, "invalid login credentials");
    }
    if (unlock && data.session.user.id !== current?.user.id) {
      await client.auth.signOut({ scope: "local" }).catch(() => undefined);
      registrarSeguranca({
        evento: "desbloqueio", resultado: "falhou", status: 401,
        acao: action, detalhe: "outra-conta", request,
        email: data.session.user.email ?? undefined,
      });
      return jsonWithCookies({ error: "invalid login credentials" }, 401);
    }
    registrarSeguranca({
      evento: unlock ? "desbloqueio" : "login",
      resultado: "ok", status: 200, acao: action, request,
      email: data.session.user.email ?? undefined,
    });
    avaliarAcessoPadrao({
      userId: data.session.user.id,
      tipo: unlock ? "desbloqueio" : "login",
      request,
    });
    return sessionResponse(data.session, current, {
      authAt: Date.now(), recovery: false,
    });
  }

  if (action === "signup") {
    const username = str(body, "username", 30) ?? "";
    const invalid = validateSignup({ username, email, password });
    if (invalid) return jsonWithCookies({ error: invalid }, 400);
    const storage = new Map<string, string>();
    const client = authClient(storage);
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: origin(request),
        captchaToken,
        data: { username: username.trim(), display_name: username.trim() },
      },
    });
    if (error) {
      const msg = error.message ?? "";
      if (/captcha|password/i.test(msg)) {
        return jsonWithCookies({ error: msg }, error.status ?? 400);
      }
      if (error.status === 429) return jsonWithCookies({ error: "rate limit exceeded" }, 429);
      return jsonWithCookies({ error: "não deu pra criar a conta agora" }, 400);
    }
    registrarSeguranca({
      evento: "cadastro", resultado: "ok", status: 200,
      acao: action, request, email,
      detalhe: data.session ? undefined : "confirmacao",
    });
    if (data.session) {
      avaliarAcessoPadrao({
        userId: data.session.user.id, tipo: "cadastro", request,
      });
      return sessionResponse(data.session, null, { authAt: Date.now() });
    }
    return jsonWithCookies(
      { user: null, needsConfirmation: true },
      200,
      pendingFrom(storage, "signup", csrf),
    );
  }

  if (action === "reset" || action === "otp" || action === "resend") {
    if (validateEmail(email)) return jsonWithCookies({ error: "invalid email" }, 400);
    const storage = new Map<string, string>();
    const client = authClient(storage);
    const result =
      action === "reset"
        ? await client.auth.resetPasswordForEmail(email, {
            redirectTo: origin(request), captchaToken,
          })
        : action === "otp"
          ? await client.auth.signInWithOtp({
              email,
              options: {
                emailRedirectTo: origin(request),
                shouldCreateUser: false,
                captchaToken,
              },
            })
          : await client.auth.resend({
              type: "signup",
              email,
              options: { emailRedirectTo: origin(request), captchaToken },
            });
    if (result.error && result.error.status === 429) {
      return jsonWithCookies({ error: "rate limit exceeded" }, 429);
    }
    registrarSeguranca({
      evento: action === "reset" ? "recuperacao_pedida"
        : action === "otp" ? "link_pedido" : "reenvio_pedido",
      resultado: "ok", status: 200, acao: action, request, email,
    });
    contarEventoAlerta("recuperacao_pedida");
    return jsonWithCookies(
      { ok: true },
      200,
      pendingFrom(storage, action === "reset" ? "recovery" : action === "otp" ? "login" : "signup", csrf),
    );
  }

  if (action === "exchange") {
    const code = str(body, "code", 2048) ?? "";
    const pending = readPending(request);
    if (!code || !pending) return jsonWithCookies({ error: "otp_expired" }, 400);
    const storage = new Map([["polenca-bff-code-verifier", pending.verifier]]);
    const client = authClient(storage);
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (error || !data.session) {
      registrarSeguranca({
        evento: "troca_codigo", resultado: "falhou", status: 400,
        acao: action, detalhe: pending.purpose, request,
      });
      contarEventoAlerta("login_falhou");
      return jsonWithCookies({ error: "otp_expired" }, 400);
    }
    registrarSeguranca({
      evento: "troca_codigo", resultado: "ok", status: 200,
      acao: action, detalhe: pending.purpose, request,
      email: data.session.user.email,
    });
    avaliarAcessoPadrao({
      userId: data.session.user.id,
      tipo: pending.purpose === "recovery" ? "recuperacao"
        : pending.purpose === "signup" ? "cadastro" : "link",
      request,
    });
    return sessionResponse(data.session, null, {
      authAt: Date.now(),
      recovery: pending.purpose === "recovery",
    });
  }

  if (!current) return jsonWithCookies({ error: "auth session missing" }, 401);
  const idle = sessionIdleState(current);
  if (idle === "signout") {
    return jsonWithCookies({ error: "auth session missing" }, 401, clearAuthCookies());
  }
  if (idle === "lock" && action !== "signout") {
    return jsonWithCookies({ error: "sessao travada" }, 423);
  }
  if (action === "activity") {
    const touched = { ...current, lastActivityAt: Date.now() };
    return jsonWithCookies({ ok: true }, 200, sessionCookies(touched));
  }
  const fresh = await freshSession(current);
  if (!fresh) return jsonWithCookies({ error: "auth session missing" }, 401, clearAuthCookies());

  if (action === "signout") {
    const { client } = await clientForSession(fresh);
    await client.auth.signOut({ scope: "local" }).catch(() => undefined);
    registrarSeguranca({
      evento: "sair", resultado: "ok", status: 200, acao: action, request,
    });
    return jsonWithCookies({ ok: true }, 200, clearAuthCookies());
  }

  if (action === "signout-others") {
    const { client, session, error } = await clientForSession(fresh);
    if (error || !session) return jsonWithCookies({ error: "auth session missing" }, 401);
    const { error: outError } = await client.auth.signOut({ scope: "others" });
    if (outError) return jsonWithCookies({ error: outError.message }, outError.status ?? 400);
    registrarSeguranca({
      evento: "sessoes_revogadas", resultado: "ok", status: 200,
      acao: action, request, email: fresh.user.email,
    });
    avisarMudancaPadrao({ userId: fresh.user.id, tipo: "sessoes_revogadas" });
    return sessionResponse(session, fresh);
  }

  if (action === "devices") {
    const devices = await aparelhosDaConta(fresh.user.id, request);
    return jsonWithCookies({ devices }, 200, sessionCookies(fresh));
  }

  if (action === "passkey-list") {
    const { client, session, error } = await clientForSession(fresh);
    if (error || !session) return jsonWithCookies({ error: "auth session missing" }, 401);
    const { data, error: listError } = await client.auth.passkey.list();
    const cookies = sessionCookies(payloadFromSession(session, fresh));
    if (listError) return passkeyErro(listError, "passkey_failed", cookies);
    const passkeys = (data ?? [])
      .map(cleanPasskeyInfo)
      .filter((p) => p !== null);
    return jsonWithCookies({ passkeys }, 200, cookies);
  }

  if (action === "passkey-register-options") {
    const currentPassword = str(body, "currentPassword", 256) ?? "";
    if (!(await confirmarSenha(fresh, currentPassword, captchaToken))) {
      return jsonWithCookies({ error: "invalid login credentials" }, 401);
    }
    const { client, session, error } = await clientForSession(fresh);
    if (error || !session) return jsonWithCookies({ error: "auth session missing" }, 401);
    const { data, error: startError } =
      await client.auth.passkey.startRegistration();
    const cookies = sessionCookies(payloadFromSession(session, fresh));
    if (startError || !data) {
      return passkeyErro(startError, "passkey_failed", cookies);
    }
    return jsonWithCookies(
      { challengeId: data.challenge_id, options: data.options },
      200,
      [
        ...cookies,
        passkeyChallengeCookie({
          v: 1,
          challengeId: data.challenge_id,
          userId: fresh.user.id,
          exp: Date.now() + 5 * 60_000,
        }),
      ],
    );
  }

  if (action === "passkey-register-verify") {
    const challengeId = body.challengeId;
    const credential = cleanCredential(body.credential, "create");
    const bound = readPasskeyChallenge(request);
    // só desafio nascido depois da senha, pra esta conta.
    if (!validChallengeId(challengeId) || !credential || !bound ||
        bound.challengeId !== challengeId || bound.userId !== fresh.user.id) {
      return jsonWithCookies(
        { error: "webauthn_challenge_expired" },
        400,
        [clearPasskeyChallengeCookie()],
      );
    }
    const { client, session, error } = await clientForSession(fresh);
    if (error || !session) return jsonWithCookies({ error: "auth session missing" }, 401);
    const { data, error: verifyError } =
      await client.auth.passkey.verifyRegistration(
        { challengeId, credential } as unknown as Parameters<
          typeof client.auth.passkey.verifyRegistration
        >[0],
      );
    const cookies = [
      ...sessionCookies(payloadFromSession(session, fresh)),
      clearPasskeyChallengeCookie(),
    ];
    if (verifyError || !data) {
      return passkeyErro(verifyError, "passkey_failed", cookies);
    }
    return jsonWithCookies({ passkey: cleanPasskeyInfo(data) }, 200, cookies);
  }

  if (action === "passkey-delete") {
    const passkeyId = body.passkeyId;
    if (!validPasskeyId(passkeyId)) {
      return jsonWithCookies({ error: "passkey_failed" }, 400);
    }
    const currentPassword = str(body, "currentPassword", 256) ?? "";
    if (!(await confirmarSenha(fresh, currentPassword, captchaToken))) {
      return jsonWithCookies({ error: "invalid login credentials" }, 401);
    }
    const { client, session, error } = await clientForSession(fresh);
    if (error || !session) return jsonWithCookies({ error: "auth session missing" }, 401);
    const { error: deleteError } = await client.auth.passkey.delete({ passkeyId });
    const cookies = sessionCookies(payloadFromSession(session, fresh));
    if (deleteError) return passkeyErro(deleteError, "passkey_failed", cookies);
    return jsonWithCookies({ ok: true }, 200, cookies);
  }

  if (action === "update-name") {
    const name = str(body, "name", 40)?.trim() ?? "";
    if (validateUsername(name)) return jsonWithCookies({ error: "nome inválido" }, 400);
    const { client, session, error } = await clientForSession(fresh);
    if (error || !session) return jsonWithCookies({ error: "auth session missing" }, 401);
    const { data, error: updateError } = await client.auth.updateUser({
      data: { username: name, display_name: name },
    });
    if (updateError || !data.user) {
      return jsonWithCookies({ error: updateError?.message ?? "update failed" }, updateError?.status ?? 400);
    }
    const payload = { ...payloadFromSession(session, fresh), user: profile(data.user) };
    return jsonWithCookies({ user: payload.user }, 200, sessionCookies(payload));
  }

  if (action === "update-password" || action === "change-email") {
    const currentPassword = str(body, "currentPassword", 256) ?? "";
    const recovering =
      action === "update-password" && fresh.recovery && !currentPassword &&
      typeof fresh.recoveryAt === "number" &&
      Date.now() - fresh.recoveryAt < 15 * 60_000;
    if (!recovering) {
      if (!fresh.user.email || !currentPassword) {
        return jsonWithCookies({ error: "invalid login credentials" }, 400);
      }
      const reauthClient = authClient();
      const { data, error } = await reauthClient.auth.signInWithPassword({
        email: fresh.user.email,
        password: currentPassword,
        options: { captchaToken },
      });
      if (error || !data.session || data.session.user.id !== fresh.user.id) {
        registrarSeguranca({
          evento: "reauth", resultado: "falhou", status: 401,
          acao: action, request, email: fresh.user.email,
        });
        return jsonWithCookies({ error: "invalid login credentials" }, 401);
      }
      registrarSeguranca({
        evento: "reauth", resultado: "ok", status: 200,
        acao: action, request, email: fresh.user.email,
      });
      avaliarAcessoPadrao({
        userId: fresh.user.id, tipo: "reauth", request,
      });
      Object.assign(fresh, payloadFromSession(data.session, fresh, { authAt: Date.now() }));
    }
    const { client, session, error } = await clientForSession(fresh);
    if (error || !session) return jsonWithCookies({ error: "auth session missing" }, 401);

    if (action === "update-password") {
      const next = str(body, "password", 256) ?? "";
      const invalid = validateNewPassword(next);
      if (invalid) return jsonWithCookies({ error: invalid }, 400);
      const name = str(body, "name", 40)?.trim();
      const { data, error: updateError } = await client.auth.updateUser({
        password: next,
        ...(name ? { data: { username: name, display_name: name } } : {}),
      });
      if (updateError || !data.user) {
        return jsonWithCookies({ error: updateError?.message ?? "update failed" }, updateError?.status ?? 400);
      }
      const payload = {
        ...payloadFromSession(session, fresh, { recovery: false }),
        user: profile(data.user),
      };
      registrarSeguranca({
        evento: "senha_alterada", resultado: "ok", status: 200,
        acao: action, request, email: fresh.user.email,
        detalhe: recovering ? "recuperacao" : undefined,
      });
      avisarMudancaPadrao({
        userId: fresh.user.id,
        tipo: recovering ? "recuperacao_concluida" : "senha_alterada",
      });
      if (recovering) {
        avaliarAcessoPadrao({
          userId: fresh.user.id, tipo: "cadastro", request,
        });
      }
      return jsonWithCookies({ user: payload.user }, 200, sessionCookies(payload));
    }

    const nextEmail = str(body, "email", 254)?.trim() ?? "";
    if (validateEmail(nextEmail)) return jsonWithCookies({ error: "invalid email" }, 400);
    const { data, error: updateError } = await client.auth.updateUser(
      { email: nextEmail },
      { emailRedirectTo: origin(request) },
    );
    if (updateError || !data.user) {
      return jsonWithCookies({ error: updateError?.message ?? "update failed" }, updateError?.status ?? 400);
    }
    const payload = { ...payloadFromSession(session, fresh), user: profile(data.user) };
    registrarSeguranca({
      evento: "email_alterado", resultado: "ok", status: 200,
      acao: action, request, email: fresh.user.email,
    });
    avisarMudancaPadrao({ userId: fresh.user.id, tipo: "email_alterado" });
    return jsonWithCookies({ user: payload.user }, 200, sessionCookies(payload));
  }

  return jsonWithCookies({ error: "not found" }, 404);
}
