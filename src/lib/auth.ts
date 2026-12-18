export function validateUsername(raw: string): string | null {
  const name = raw.trim();
  if (!name) return "Informe seu nome.";
  if (name.length > 30) return "Nome muito longo. No máximo 30 caracteres.";
  return null;
}

export function validateEmail(raw: string): string | null {
  const email = raw.trim();
  if (!email) return "Informe seu e-mail.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "E-mail incompleto. Confira o @ e o domínio.";
  }
  return null;
}

export interface PasswordStrength {
  score: number;
  label: string;
  ok: boolean;
  hint: string;
}

export function passwordStrength(password: string): PasswordStrength {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-zà-ÿ]/i.test(password) && /\d/.test(password)) score += 1;
  if (/[^a-zà-ÿ0-9]/i.test(password) || (/[a-zà-ÿ]/.test(password) && /[A-ZÀ-Þ]/.test(password))) {
    score += 1;
  }
  const ok = password.length >= 12 && /[a-zà-ÿ]/i.test(password) && /\d/.test(password);
  const label = !password
    ? ""
    : score <= 1 ? "fraca" : score === 2 ? "ok" : score === 3 ? "boa" : "forte";
  const hint = ok
    ? "Essa senha serve."
    : "Pelo menos 12 caracteres, com letra e número.";
  return { score, label, ok, hint };
}

export interface SignupInput {
  username: string;
  email: string;
  password: string;
  confirm?: string;
}

  // bcrypt trunca em 72 bytes: senha maior aceitaria sufixo depois do corte
export function passwordTooLong(password: string): boolean {
  return new TextEncoder().encode(password).length > 72;
}

export function validateSignup(input: SignupInput): string | null {
  return (
    validateUsername(input.username) ??
    validateEmail(input.email) ??
    (passwordTooLong(input.password)
      ? "Senha longa demais: no máximo 72 caracteres."
      : null) ??
    (!passwordStrength(input.password).ok
      ? "Senha fraca demais: pelo menos 12 caracteres, com letra e número."
      : null) ??
    (input.confirm !== undefined && input.password !== input.confirm
      ? "As senhas não batem. Confira e tente de novo."
      : null)
  );
}

export function validateLogin(email: string, password: string): string | null {
  return validateEmail(email) ?? (!password ? "Informe sua senha." : null);
}

export function validateNewPassword(password: string, confirm?: string): string | null {
  if (passwordTooLong(password)) {
    return "Senha longa demais: no máximo 72 caracteres.";
  }
  if (!passwordStrength(password).ok) {
    return "Senha fraca demais: pelo menos 12 caracteres, com letra e número.";
  }
  if (confirm !== undefined && password !== confirm) return "As senhas não batem.";
  return null;
}

// erro do Supabase em pt-BR, sem vazar se o e-mail existe
export function translateAuthError(
  message: string,
  context: "entrar" | "criar" | "reset" | "link" | "confirmar" | "email" | "senha",
): string {
  const m = message.toLowerCase();
  if (/rate limit|too many|over_email_send_rate_limit/.test(m)) {
    return "Muitos pedidos seguidos. Espere um pouco e tente de novo.";
  }
  if (/invalid login credentials/.test(m)) {
    return "E-mail ou senha incorretos. Confira ou use “Esqueci a senha”.";
  }
  if (/email not confirmed/.test(m)) {
    return "E-mail não confirmado. Abra o link enviado ou peça outro abaixo.";
  }
  if (context === "email" && /email_exists|already.*(registered|in use)|user already/.test(m)) {
    return "Não deu pra trocar pra esse e-mail. Confira e tente de novo.";
  }
  if (/user already registered|already been registered|email address is already/.test(m)) {
    return "Não deu pra criar a conta com esse e-mail. Se já tem conta, tente entrar.";
  }
  if (/different from the old password|same password/.test(m)) {
    return "Essa já é a senha atual. Escolha uma diferente.";
  }
  if (/reauthentication|reauthenticate/.test(m)) {
    return "Por segurança, saia e entre de novo antes de trocar a senha.";
  }
  if (/auth session missing|session.*(expired|not found)|invalid.*(jwt|token)/.test(m)) {
    return "Sua sessão venceu. Saia e entre de novo pra continuar.";
  }
  if (/password.*(weak|short|least|characters)/.test(m)) {
    return "Senha fraca demais: pelo menos 12 caracteres, com letra e número.";
  }
  if (/invalid email|unable to validate email/.test(m)) {
    return "Esse e-mail parece inválido. Confira e tente de novo.";
  }
  if (/network|fetch|failed to fetch/.test(m)) {
    return "Sem conexão agora. Confira a internet e tente de novo.";
  }
  if (/expired|otp_expired/.test(m)) {
    return "Esse link expirou ou já foi usado. Peça um novo abaixo.";
  }
  switch (context) {
    case "entrar":
      return "Não deu pra entrar agora. Confira e-mail e senha.";
    case "criar":
      return "Não deu pra criar a conta agora. Confira os dados e tente de novo.";
    case "reset":
      return "Não deu pra enviar o e-mail de recuperação. Tente de novo daqui a pouco.";
    case "email":
      return "Não deu pra pedir a troca de e-mail. Confira os dados e tente de novo.";
    case "senha":
      return "Não deu pra salvar a senha agora. Confira e tente de novo.";
    case "confirmar":
      return "Não deu pra reenviar a confirmação. Tente de novo daqui a pouco.";
    default:
      return "Não deu pra enviar o link. Confira o e-mail e tente de novo.";
  }
}

export function usernameFromMetadata(
  metadata: Record<string, unknown> | null | undefined,
): string | null {
  const raw = metadata?.username ?? metadata?.display_name ?? metadata?.name;
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
}

export function validateEmailChange(current: string | null, next: string, password: string): string | null {
  const invalid = validateEmail(next);
  if (invalid) return invalid;
  if (current && next.trim().toLowerCase() === current.trim().toLowerCase()) {
    return "Esse já é o e-mail da conta.";
  }
  if (!password) return "Digite sua senha atual.";
  return null;
}
