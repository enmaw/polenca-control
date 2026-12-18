// token é de uso único: ou valida aqui (com a secret) ou no
// Supabase, nunca nos dois — validar duas vezes queima o token
import { captchaObrigatorio, ACOES_CAPTCHA_PUBLICO } from "./publico";

export type ResultadoCaptcha =
  | { ok: true; tokenParaSupabase?: string }
  | { ok: false; status: 400 | 503; error: string };

export async function validarCaptcha(
  action: string,
  token: string | undefined,
  ip: string,
  fetchFn: typeof fetch = fetch,
  env: Record<string, string | undefined> = process.env,
): Promise<ResultadoCaptcha> {
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  const obrigatorio = captchaObrigatorio(env) && ACOES_CAPTCHA_PUBLICO.has(action);
  if (!secret) {
    // sem secret aqui, valida o Supabase; no modo público sem site
    // key ninguém gera token, então fecha em vez de abrir
    if (obrigatorio && !env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()) {
      return { ok: false, status: 503, error: "cadastro temporariamente indisponível" };
    }
    if (obrigatorio && !token) {
      return { ok: false, status: 400, error: "captcha verification failed" };
    }
    return { ok: true, tokenParaSupabase: token };
  }
  if (!token) {
    if (obrigatorio) return { ok: false, status: 400, error: "captcha verification failed" };
    return { ok: true };
  }
  try {
    const form = new URLSearchParams({ secret, response: token });
    if (ip && ip !== "sem-ip" && !ip.includes("/")) form.set("remoteip", ip);
    const resposta = await fetchFn(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: form,
        signal: AbortSignal.timeout(5_000),
      },
    );
    if (!resposta.ok) {
      return { ok: false, status: 503, error: "verificação anti-robô indisponível" };
    }
    const dados = (await resposta.json()) as {
      success?: boolean;
      hostname?: string;
    };
    const hostEsperado = env.TURNSTILE_HOSTNAME?.trim();
    if (!dados.success || (hostEsperado && dados.hostname !== hostEsperado)) {
      return { ok: false, status: 400, error: "captcha verification failed" };
    }
    return { ok: true };
  } catch {
    // Cloudflare fora do ar não vira porta aberta no modo público
    return obrigatorio
      ? { ok: false, status: 503, error: "verificação anti-robô indisponível" }
      : { ok: true };
  }
}
