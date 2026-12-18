"use client";

import { useEffect, useRef, useState } from "react";
import {
  passwordStrength, translateAuthError,
  validateEmail, validateLogin, validateNewPassword, validateSignup,
} from "@/lib/auth";
import { authApi } from "@/lib/auth-client";
import { entrarComPasskey, passkeySupported } from "@/lib/passkey-client";
import { supabaseConfigured } from "@/lib/supabaseClient";
import { ouvirConviteInstalacao } from "@/lib/install-pwa";
import {
  authBlockedForMs, authBlockedMessage, clearAuthFailures, recordAuthFailure,
} from "@/lib/auth-guard";
import { auditSecurity } from "@/lib/auditoria-seguranca";
import { linkReportarProblema } from "@/lib/reportar";
import { captchaEnabled, Turnstile } from "./Turnstile";
import {
  CheckCircle,
  DoodleBoil,
  LogoMark,
  Warning,
} from "./icons";

export const PASTEL_BG = {
  backgroundColor: "var(--bg)",
  backgroundImage:
    "radial-gradient(var(--dot) 1.35px, transparent 1.5px)",
  backgroundSize: "30px 30px",
} as const;

export function PastelDecor() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <DoodleBoil />
    </div>
  );
}

export function CenterMessage({ text, isError = false, actionLabel, onAction }: {
  text: string;
  isError?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <main className="relative flex min-h-dvh overflow-y-auto py-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:py-6 sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]" style={PASTEL_BG}>
      <PastelDecor />
      <div
        className="card animate-rise relative m-auto w-full max-w-xs px-5 py-6 text-center"
        role={isError ? undefined : "status"}
        aria-busy={isError ? undefined : true}
        aria-label={isError ? undefined : text}
      >
        <div className="flex justify-center">
          <span className={isError ? undefined : "animate-pop"}>
            <LogoMark size={48} />
          </span>
        </div>
        <p className="mt-2 font-display text-2xl leading-tight"><span className="marker">Polenca Control</span></p>
        {isError ? (
          <p className="item mt-4 flex items-start justify-center gap-2 px-3.5 py-3 text-sm font-semibold" style={{ background: "var(--rose-soft)", color: "var(--rose)" }} role="alert">
            <Warning size={20} aria-hidden className="mt-0.5 shrink-0" />
            <span>{text}</span>
          </p>
        ) : (
          <>
            <p className="font-hand mt-1.5 text-xl leading-snug">{text}</p>
            <div className="mx-auto mt-4 h-2.5 w-36 overflow-hidden border-[1.5px] border-[var(--pencil)] bg-[var(--surface)]" style={{ borderRadius: "225px 10px 255px 10px / 10px 255px 10px 225px" }} aria-hidden>
              <div className="h-full w-2/3 animate-pulse bg-[var(--butter-soft)]" />
            </div>
          </>
        )}
        {actionLabel && onAction && (
          <button type="button" className="btn mt-4 min-h-11 w-full justify-center px-5 sm:w-auto" onClick={onAction}>
            {actionLabel}
          </button>
        )}
      </div>
    </main>
  );
}

function AuthShell({ subtitle, children }: { subtitle: string; children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-dvh overflow-y-auto py-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:py-6 sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]" style={PASTEL_BG}>
      <PastelDecor />
      <div className="card animate-rise relative m-auto w-full max-w-md sm:p-8">
        <div className="text-center">
          <div className="flex justify-center">
            <LogoMark size={64} />
          </div>
          <h1 className="mt-3 font-display text-[28px] leading-tight"><span className="marker">Polenca Control</span></h1>
          <p className="mx-auto mt-2 max-w-[38ch] text-balance text-sm font-semibold leading-relaxed text-[var(--muted)]">
            {subtitle}
          </p>
        </div>
        {children}
        <p className="mt-6 text-center text-[13px] font-semibold text-[var(--muted)]">
          <a className="underline decoration-dotted underline-offset-4" href="/privacidade">Privacidade</a>
          {" · "}
          <a className="underline decoration-dotted underline-offset-4" href="/termos">Termos</a>
          {linkReportarProblema() && (
            <>
              {" · "}
              <a className="underline decoration-dotted underline-offset-4" href="/reportar">Reportar problema</a>
            </>
          )}
        </p>
      </div>
    </main>
  );
}

function ErrorNote({ id, children }: { id?: string; children: string }) {
  return (
    <p id={id} className="item flex items-start gap-2 px-3.5 py-3 text-sm font-semibold"
      style={{ background: "var(--rose-soft)", color: "var(--rose)" }} role="alert">
      <Warning size={18} aria-hidden className="mt-0.5 shrink-0" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </p>
  );
}

function OkNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="item flex items-start gap-2.5 px-3.5 py-3.5 text-sm font-semibold"
      style={{ background: "var(--mint-soft)", color: "var(--mint)" }} role="status">
      <CheckCircle size={22} aria-hidden className="mt-0.5 shrink-0" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </p>
  );
}

function EmailField({ value, onChange, inputRef, describedBy, enterKeyHint = "next" }: {
  value: string;
  onChange: (v: string) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  describedBy?: string;
  enterKeyHint?: "next" | "send";
}) {
  return (
    <div>
      <label className="field-label" htmlFor="auth-email">
        E-mail
      </label>
      <div className="relative">
        <input ref={inputRef} id="auth-email" name="email" type="email" required autoComplete="email"
          inputMode="email" enterKeyHint={enterKeyHint} aria-describedby={describedBy}
          className="input min-h-12" placeholder="voce@exemplo.com"
          value={value} onChange={(e) => onChange(e.target.value)} />
      </div>
    </div>
  );
}

function PasswordField({ id, label, value, onChange, autoComplete, showStrength = false, describedBy, enterKeyHint = "go" }: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  showStrength?: boolean;
  describedBy?: string;
  enterKeyHint?: "next" | "go";
}) {
  const [visible, setVisible] = useState(false);
  // apagou tudo, volta a esconder: digitar de novo não nasce em texto puro
  const showing = visible && value.length > 0;
  const strength = passwordStrength(value);
  return (
    <div>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <input id={id} name={id} type={showing ? "text" : "password"} required
          autoComplete={autoComplete} enterKeyHint={enterKeyHint} className="input min-h-12 !pr-24"
          placeholder={autoComplete === "current-password" ? "Sua senha" : "Crie uma senha"} value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={[showStrength ? `${id}-forca` : null, describedBy].filter(Boolean).join(" ") || undefined} />
        {value && <button type="button" aria-pressed={showing}
          aria-label={showing ? "Ocultar senha" : "Mostrar senha"}
          onClick={() => setVisible(!showing)}
          className="font-hand absolute right-2 top-1/2 flex min-h-11 -translate-y-1/2 items-center px-2 text-lg leading-none text-[var(--muted)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4 hover:text-[var(--ink)]">
          {showing ? "ocultar" : "mostrar"}
        </button>}
      </div>
      {showStrength && (
        <div id={`${id}-forca`} className="mt-1.5" aria-live="polite">
          <div className="flex gap-1" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="h-2 flex-1 border border-[var(--pencil)]"
                style={{
                  background: i < strength.score ? "var(--marker)" : "var(--surface)",
                  borderRadius: "225px 6px 255px 6px / 6px 255px 6px 225px",
                }} />
            ))}
          </div>
          <p className="mt-1 text-[13px] font-semibold text-[var(--muted)]">
            {value ? `Força: ${strength.label}. ` : ""}{strength.hint}
          </p>
        </div>
      )}
    </div>
  );
}

const cadastroAberto = process.env.NEXT_PUBLIC_POLENCA_CADASTRO_PUBLICO === "1";

type AuthMode = "entrar" | "criar" | "esqueci" | "link" | "confirmar" | "reset-enviado";

export function LoginScreen() {
  const [mode, setMode] = useState<AuthMode>("entrar");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [linkExpired, setLinkExpired] = useState(false);
  const [linkSent, setLinkSent] = useState(false);
  const [confirmOrigin, setConfirmOrigin] = useState<"criar" | "entrar">("criar");
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [temPasskey, setTemPasskey] = useState(false);
  const [website, setWebsite] = useState("");
  const emailRef = useRef<HTMLInputElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);

  useEffect(() => { ouvirConviteInstalacao(); }, []);
  useEffect(() => { setTemPasskey(passkeySupported()); }, []);

  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    // hash de rota antiga (#/tarefas) não é parâmetro de auth
    const hash = new URLSearchParams(
      window.location.hash.startsWith("#/") ? "" : window.location.hash.replace(/^#/, ""),
    );
    const hasAuthError = [search, hash].some(
      (p) => p.has("error") || p.has("error_code"),
    );
    if (!hasAuthError) return;
    setLinkExpired(true);
    for (const p of [search, hash]) {
      p.delete("error");
      p.delete("error_code");
      p.delete("error_description");
    }
    const qs = search.toString();
    const hs = hash.toString();
    window.history.replaceState(
      null, "",
      `${window.location.pathname}${qs ? `?${qs}` : ""}${hs ? `#${hs}` : ""}`,
    );
  }, []);

  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    (mode === "criar" ? usernameRef : emailRef).current?.focus();
  }, [mode]);

  function go(next: AuthMode) {
    setMode(next);
    setError(null);
    setLinkSent(false);
  }

  async function entrarPasskey() {
    if (!supabaseConfigured || busy) return;
    if (captchaEnabled && !captchaToken) {
      setError("Complete a verificação anti-robô pra continuar.");
      return;
    }
    setBusy(true); setError(null);
    try {
      const result = await entrarComPasskey({
        captchaToken: captchaToken ?? undefined,
      });
      if (result.ok) auditSecurity("login_ok");
      else {
        auditSecurity("login_falhou");
        setError(result.error);
      }
    } finally {
      setBusy(false);
      if (captchaEnabled) setCaptchaReset((n) => n + 1);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabaseConfigured || busy) return;
    const value = email.trim();
    const action = mode === "entrar" ? "entrar" : mode === "criar" ? "criar" : mode === "esqueci" ? "recuperar" : "link";
    const blockedMs = authBlockedForMs(action, value);
    if (blockedMs > 0) {
      auditSecurity("login_bloqueado_local");
      setError(authBlockedMessage(blockedMs));
      return;
    }
    if (captchaEnabled && !captchaToken) {
      setError("Complete a verificação anti-robô pra continuar.");
      return;
    }
    const captcha = captchaToken ?? undefined;
    try {

    if (mode === "entrar") {
      const invalid = validateLogin(value, password);
      if (invalid) { setError(invalid); return; }
      setBusy(true); setError(null);
      const { error: err } = await authApi("login", {
        email: value, password, captchaToken: captcha,
        website,
      });
      setBusy(false);
      if (err) {
        recordAuthFailure(action, value);
        auditSecurity("login_falhou");
        setError(translateAuthError(err, "entrar"));
        if (/email not confirmed/i.test(err)) {
          setConfirmOrigin("entrar");
          setError(null);
          setMode("confirmar");
        }
      } else {
        clearAuthFailures(action, value);
        auditSecurity("login_ok");
      }
            return;
    }

    if (mode === "criar") {
      const invalid = validateSignup({ username, email: value, password });
      if (invalid) { setError(invalid); return; }
      setBusy(true); setError(null);
      const data = await authApi("signup", {
        username: username.trim(), email: value, password,
        website,
        captchaToken: captcha,
      });
      const err = data.error ?? null;
      setBusy(false);
      auditSecurity("cadastro_pedido");
      if (err) {
        recordAuthFailure(action, value);
        setError(translateAuthError(err, "criar"));
      } else if (data.needsConfirmation) {
        setConfirmOrigin("criar");
        setMode("confirmar");
      }
            return;
    }

    if (mode === "esqueci") {
      const invalid = validateEmail(value);
      if (invalid) { setError(invalid); return; }
      setBusy(true); setError(null);
      const { error: err } = await authApi("reset", {
        email: value, captchaToken: captcha,
        website,
      });
      setBusy(false);
      auditSecurity("recuperacao_pedida");
      if (err) { recordAuthFailure(action, value); setError(translateAuthError(err, "reset")); }
      else { setLinkExpired(false); setMode("reset-enviado"); }
      return;
    }

    if (mode === "link") {
      const invalid = validateEmail(value);
      if (invalid) { setError(invalid); return; }
      setBusy(true); setError(null);
      const { error: err } = await authApi("otp", {
        email: value, captchaToken: captcha,
        website,
      });
      setBusy(false);
      auditSecurity("link_pedido");
      if (err) { recordAuthFailure(action, value); setError(translateAuthError(err, "link")); }
      else { setLinkExpired(false); setLinkSent(true); }
    }
    } catch (err) {
      setError(translateAuthError(
        err instanceof Error ? err.message : "",
        mode === "esqueci" ? "reset" : mode === "link" ? "link" : mode === "criar" ? "criar" : "entrar",
      ));
    } finally {
      setBusy(false);
      if (captchaEnabled) setCaptchaReset((n) => n + 1);
    }
  }

  async function resendConfirmation() {
    if (!supabaseConfigured || busy) return;
    const invalid = validateEmail(email.trim());
    if (invalid) { setError(invalid); return; }
    if (captchaEnabled && !captchaToken) {
      setError("Complete a verificação anti-robô pra continuar.");
      return;
    }
    setBusy(true); setError(null);
    try {
      const { error: err } = await authApi("resend", {
        email: email.trim(), captchaToken: captchaToken ?? undefined,
      });
      if (err) setError(translateAuthError(err, "confirmar"));
      else setLinkSent(true);
    } catch (err) {
      setError(translateAuthError(err instanceof Error ? err.message : "", "confirmar"));
    } finally {
      setBusy(false);
      if (captchaEnabled) setCaptchaReset((n) => n + 1);
    }
  }

  const subtitles: Record<AuthMode, string> = {
    entrar: "Entre com e-mail e senha.",
    criar: "Seu nome, e-mail e senha.",
    esqueci: "Mandamos um link pra criar uma senha nova.",
    link: "Mandamos um link de acesso pro seu e-mail.",
    confirmar: "Confirme seu e-mail pra entrar.",
    "reset-enviado": "Confira seu e-mail pra criar a senha nova.",
  };

  return (
    <AuthShell subtitle={subtitles[mode]}>
      {cadastroAberto && (mode === "entrar" || mode === "criar") && (
        <div className="mt-6 grid grid-cols-2 gap-2" role="group" aria-label="Entrar ou criar conta">
          {([["entrar", "Entrar"], ["criar", "Criar conta"]] as [AuthMode, string][]).map(([m, label]) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => go(m)}
              className="choice-chip min-h-12 w-full justify-center text-center">
              {label}
            </button>
          ))}
        </div>
      )}
      {linkExpired && mode !== "criar" && (mode !== "confirmar" || confirmOrigin === "entrar") && (
        <div className="mt-5"><ErrorNote>Esse link expirou ou já foi usado. Peça um novo abaixo.</ErrorNote></div>
      )}

      {mode === "confirmar" ? (
        <div className="mt-5 space-y-3">
          <OkNote>
            {confirmOrigin === "criar" ? (
              <>
                Conta criada{username.trim() ? `, ${username.trim()}` : ""}. Mandamos a confirmação
                pra <strong>{email.trim()}</strong>. Confira o spam e abra o link aqui mesmo, neste navegador.
              </>
            ) : (
              <>
                E-mail ainda não confirmado. Abra o link enviado pra{" "}
                <strong>{email.trim()}</strong> ou reenvie abaixo.
              </>
            )}
          </OkNote>
          {linkSent && <OkNote>Link de confirmação reenviado.</OkNote>}
          {error && <ErrorNote>{error}</ErrorNote>}
          <Turnstile resetSignal={captchaReset} onToken={setCaptchaToken} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost min-h-11 flex-1 basis-44 justify-center text-sm"
              disabled={busy} onClick={() => void resendConfirmation()}>
              {busy ? "Enviando…" : "Reenviar confirmação"}
            </button>
            <button type="button" className="btn-ghost min-h-11 flex-1 basis-44 justify-center text-sm"
              onClick={() => go("entrar")}>
              Já confirmei, entrar
            </button>
          </div>
        </div>
      ) : mode === "reset-enviado" ? (
        <div className="mt-5 space-y-3">
          <OkNote>
            Se tiver conta com <strong>{email.trim()}</strong>, o link chega em até 1 minuto.
            Confira o spam e abra aqui mesmo, neste navegador.
          </OkNote>
          <button type="button" className="btn min-h-12 w-full justify-center text-base"
            onClick={() => go("entrar")}>
            Voltar para entrar
          </button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="mt-5 space-y-4">
          {/* campo-isca: fora da tela e do teclado; só robô preenche */}
          <div aria-hidden="true" className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden">
            <label>
              Website
              <input type="text" name="website" tabIndex={-1} autoComplete="off"
                value={website} onChange={(e) => setWebsite(e.target.value)} />
            </label>
          </div>
          {mode === "criar" && (
            <div>
              <label className="field-label" htmlFor="auth-username">
                Seu nome
              </label>
              <input ref={usernameRef} id="auth-username" name="username" type="text" required autoComplete="username"
                autoCapitalize="words" autoCorrect="off" spellCheck={false} enterKeyHint="next"
                maxLength={30} className="input min-h-12" placeholder="Como quer ser chamado"
                value={username} onChange={(e) => { setUsername(e.target.value); if (error) setError(null); }} />
            </div>
          )}
          <EmailField value={email} inputRef={emailRef}
            enterKeyHint={mode === "entrar" || mode === "criar" ? "next" : "send"}
            describedBy={error ? "auth-error" : undefined}
            onChange={(v) => { setEmail(v); if (error) setError(null); }} />
          {(mode === "entrar" || mode === "criar") && (
            <PasswordField id="auth-password" label="Senha" value={password}
              autoComplete={mode === "criar" ? "new-password" : "current-password"}
              enterKeyHint="go"
              showStrength={mode === "criar"}
              describedBy={error ? "auth-error" : undefined}
              onChange={(v) => { setPassword(v); if (error) setError(null); }} />
          )}
          {mode === "criar" && (
            <p className="text-center text-[13px] font-semibold leading-relaxed text-[var(--muted)]">
              Criando a conta, você aceita os{" "}
              <a href="/termos" target="_blank" rel="noreferrer" className="font-bold text-[var(--ink)] underline decoration-dotted underline-offset-4">Termos</a>
              {" "}e a{" "}
              <a href="/privacidade" target="_blank" rel="noreferrer" className="font-bold text-[var(--ink)] underline decoration-dotted underline-offset-4">Privacidade</a>.
            </p>
          )}
          {error && <ErrorNote id="auth-error">{error}</ErrorNote>}
          <Turnstile resetSignal={captchaReset} onToken={setCaptchaToken} />
          {mode === "link" && linkSent && (
            <OkNote>
              Link enviado pra <strong>{email.trim()}</strong>. Chega em até 1 minuto.
              Confira o spam e abra aqui mesmo, neste navegador.
            </OkNote>
          )}
          <button type="submit" className="btn min-h-12 w-full justify-center text-base" disabled={busy} aria-busy={busy}>
            {busy
              ? "Aguarde…"
              : mode === "entrar" ? "Entrar"
              : mode === "criar" ? "Criar conta"
              : mode === "esqueci" ? "Enviar link de recuperação"
              : linkSent ? "Reenviar link" : "Receber link de acesso"}
          </button>
          {mode === "entrar" && temPasskey && (
            <div>
              <button type="button" className="btn-ghost min-h-12 w-full justify-center text-base"
                disabled={busy} onClick={() => void entrarPasskey()}>
                Entrar com passkey
              </button>
            </div>
          )}

          <nav className="space-y-0.5 border-t border-dashed border-[var(--pencil)] pt-3 text-center text-sm font-semibold text-[var(--muted)]" aria-label="Outras formas de entrar">
            {mode === "entrar" && (
              <>
                <p className="flex flex-wrap items-center justify-center gap-x-4 text-[var(--muted)]">
                  <button type="button" onClick={() => go("esqueci")}
                    className="min-h-11 px-2 underline decoration-dotted decoration-[var(--pencil)] underline-offset-4 hover:text-[var(--ink)]">
                    Esqueci a senha
                  </button>
                  <button type="button" onClick={() => go("link")}
                    className="min-h-11 px-2 underline decoration-dotted decoration-[var(--pencil)] underline-offset-4 hover:text-[var(--ink)]">
                    Entrar com link por e-mail
                  </button>
                </p>
              </>
            )}
            {(mode === "esqueci" || mode === "link") && (
              <p>
                <button type="button" onClick={() => go("entrar")}
                  className="min-h-11 px-2 font-bold text-[var(--ink)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4">
                  Voltar para entrar com senha
                </button>
              </p>
            )}
          </nav>
        </form>
      )}
    </AuthShell>
  );
}

export function NewPasswordScreen({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabaseConfigured || busy) return;
    const invalid = validateNewPassword(password);
    if (invalid) { setError(invalid); return; }
    setBusy(true); setError(null);
    try {
      const { error: err } = await authApi("update-password", { password });
      if (err) setError(translateAuthError(err, "senha"));
      else onDone();
    } catch (err) {
      setError(translateAuthError(err instanceof Error ? err.message : "", "senha"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell subtitle="Escolha sua senha nova.">
      <form onSubmit={submit} noValidate className="mt-5 space-y-4">
        <PasswordField id="auth-new-password" label="Senha nova" value={password}
          autoComplete="new-password" enterKeyHint="go" showStrength
          describedBy={error ? "auth-new-error" : undefined}
          onChange={(v) => { setPassword(v); if (error) setError(null); }} />
        {error && <ErrorNote id="auth-new-error">{error}</ErrorNote>}
        <button type="submit" className="btn min-h-12 w-full justify-center text-base" disabled={busy} aria-busy={busy}>
          {busy ? "Salvando…" : "Salvar senha e entrar"}
        </button>
      </form>
    </AuthShell>
  );
}

export function SessionLockScreen({
  email,
  onUnlock,
  onSignOut,
}: {
  email: string | null;
  onUnlock: () => void;
  onSignOut: () => void;
}) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [temPasskey, setTemPasskey] = useState(false);

  useEffect(() => { setTemPasskey(passkeySupported()); }, []);

  async function destravarPasskey() {
    if (!supabaseConfigured || busy) return;
    if (captchaEnabled && !captchaToken) {
      setError("Complete a verificação anti-robô pra continuar.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await entrarComPasskey({
        captchaToken: captchaToken ?? undefined,
        unlock: true,
      });
      if (result.ok) {
        if (email) clearAuthFailures("trava", email);
        auditSecurity("sessao_destravada");
        setPassword("");
        onUnlock();
      } else {
        auditSecurity("login_falhou");
        setError(result.error);
      }
    } finally {
      setBusy(false);
      if (captchaEnabled) setCaptchaReset((n) => n + 1);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabaseConfigured || busy || !email) return;
    const blockedMs = authBlockedForMs("trava", email);
    if (blockedMs > 0) {
      auditSecurity("login_bloqueado_local");
      setError(authBlockedMessage(blockedMs));
      return;
    }
    if (captchaEnabled && !captchaToken) {
      setError("Complete a verificação anti-robô pra continuar.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await authApi("unlock", {
        email, password, captchaToken: captchaToken ?? undefined,
      });
      if (err) {
        recordAuthFailure("trava", email);
        auditSecurity("login_falhou");
        setError(translateAuthError(err, "entrar"));
        return;
      }
      clearAuthFailures("trava", email);
      auditSecurity("sessao_destravada");
      setPassword("");
      onUnlock();
    } catch (err) {
      setError(translateAuthError(err instanceof Error ? err.message : "", "entrar"));
    } finally {
      setBusy(false);
      if (captchaEnabled) setCaptchaReset((n) => n + 1);
    }
  }

  return (
    <AuthShell subtitle="Sessão travada por segurança. Digite sua senha pra voltar.">
      <form onSubmit={submit} noValidate className="mt-5 space-y-4">
        <PasswordField
          id="auth-lock-password"
          label="Senha"
          value={password}
          autoComplete="current-password"
          describedBy={error ? "auth-lock-error" : undefined}
          onChange={(v) => { setPassword(v); if (error) setError(null); }}
        />
        {error && <ErrorNote id="auth-lock-error">{error}</ErrorNote>}
        <Turnstile resetSignal={captchaReset} onToken={setCaptchaToken} />
        <button type="submit" className="btn min-h-12 w-full justify-center text-base" disabled={busy || !password} aria-busy={busy}>
          {busy ? "Conferindo…" : "Destravar"}
        </button>
        {temPasskey && (
          <button type="button" className="btn-ghost min-h-12 w-full justify-center text-base"
            disabled={busy} onClick={() => void destravarPasskey()}>
            Destravar com passkey
          </button>
        )}
        <button
          type="button"
          className="min-h-11 w-full px-3 text-sm font-bold text-[var(--rose)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4"
          onClick={onSignOut}
        >
          Sair deste aparelho
        </button>
      </form>
    </AuthShell>
  );
}
