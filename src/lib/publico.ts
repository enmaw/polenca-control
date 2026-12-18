// cadastro aberto só com as travas juntas; sem envs segue fechado
export function cadastroPublico(env: Record<string, string | undefined> = process.env) {
  return env.POLENCA_CADASTRO_PUBLICO === "1";
}

export function captchaObrigatorio(env: Record<string, string | undefined> = process.env) {
  return cadastroPublico(env) || env.POLENCA_CAPTCHA_OBRIGATORIO === "1";
}

export const ACOES_CAPTCHA_PUBLICO = new Set([
  "login", "signup", "reset", "otp", "resend", "passkey-login-options",
]);
