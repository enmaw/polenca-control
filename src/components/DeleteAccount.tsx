"use client";

import { useState } from "react";
import { DELETE_ACCOUNT_CONFIRMATION } from "@/lib/delete-account";
import { csrfToken } from "@/lib/auth-client";
import { clearCache } from "@/lib/store";
import { useFocoDeVolta } from "./ui";
import { captchaEnabled, Turnstile } from "./Turnstile";

export function DeleteAccount({
  mode,
  demo,
  signOut,
  embedded = false,
}: {
  mode: "demo" | "supabase";
  demo: boolean;
  signOut: (options?: { force?: boolean }) => Promise<boolean>;
  embedded?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const foco = useFocoDeVolta(open);

  if (mode !== "supabase") {
    return (
      <section className={embedded ? undefined : "card !p-0"} aria-label="Excluir conta">
        <div className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold leading-snug text-[var(--rose)]">Excluir conta</p>
            <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[var(--muted)]">
              {demo
                ? "Na demo não há conta pra excluir."
                : "Sem conta neste aparelho."}
            </p>
          </div>
          <button type="button" className="btn-danger min-h-11 shrink-0 whitespace-nowrap px-3 text-sm max-sm:basis-full" disabled>
            Excluir conta
          </button>
        </div>
      </section>
    );
  }

  // "excluir" minúsculo também é a palavra; o servidor segue exigindo a forma exata
  const ready =
    password.length > 0 &&
    confirmation.trim().toUpperCase() === DELETE_ACCOUNT_CONFIRMATION &&
    (!captchaEnabled || Boolean(captchaToken)) &&
    !busy;

  function close() {
    foco.marcarVolta();
    setOpen(false);
    setPassword("");
    setConfirmation("");
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "content-type": "application/json",
          "x-polenca-csrf": csrfToken(),
        },
        body: JSON.stringify({ password, confirmation: DELETE_ACCOUNT_CONFIRMATION, captchaToken: captchaToken ?? undefined }),
      });
      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || payload?.ok !== true) {
        setError(
          payload?.error ??
            "Não deu pra confirmar a exclusão. Tente de novo.",
        );
        return;
      }
      setPassword("");
      setConfirmation("");
      clearCache();
      await signOut({ force: true });
    } catch {
      setError(
        "Sem resposta do servidor. Não dá pra confirmar a exclusão. Confira a conexão e tente de novo.",
      );
    } finally {
      setBusy(false);
      if (captchaEnabled) setCaptchaReset((n) => n + 1);
    }
  }

  return (
    <section className={embedded ? "divide-y divide-dashed divide-[var(--pencil)]" : "card divide-y divide-dashed divide-[var(--pencil)] !p-0"} aria-label="Excluir conta">
      <div className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold leading-snug text-[var(--rose)]">Excluir conta</p>
          <p className="mt-0.5 max-w-prose text-[13px] font-semibold leading-snug text-[var(--muted)]">
            Apaga a conta e todos os dados: tarefas, hábitos, finanças e notas.{" "}
            <span className="marker font-bold text-[var(--ink)]">Não tem como desfazer.</span>
          </p>
        </div>
        {!open && (
          <button
            ref={foco.botaoRef}
            type="button"
            className="btn-danger min-h-11 shrink-0 whitespace-nowrap px-3 text-sm max-sm:basis-full"
            aria-expanded={false}
            onClick={() => setOpen(true)}
          >
            Excluir minha conta
          </button>
        )}
      </div>

      {open && (
        <form className="space-y-3 px-4 py-4 sm:px-5" noValidate onSubmit={submit}>
          <p className="text-sm font-semibold leading-relaxed text-[var(--muted)]">
            Digite sua senha e a palavra {DELETE_ACCOUNT_CONFIRMATION}.
            Se ainda não tem senha, defina uma em Senha, acima.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold">
              Senha atual
              <input
                type="password"
                required
                autoComplete="current-password"
                enterKeyHint="next"
                disabled={busy}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "excluir-conta-erro" : undefined}
                className="input mt-1 min-h-12"
                placeholder="Sua senha atual"
                autoFocus
                value={password}
                onChange={(e) => { setPassword(e.target.value); if (error) setError(null); }}
              />
            </label>
            <label className="block text-sm font-semibold">
              Digite {DELETE_ACCOUNT_CONFIRMATION} para confirmar
              <input
                type="text"
                required
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                disabled={busy}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "excluir-conta-erro" : undefined}
                className="input mt-1 min-h-12"
                placeholder={DELETE_ACCOUNT_CONFIRMATION}
                value={confirmation}
                onChange={(e) => { setConfirmation(e.target.value); if (error) setError(null); }}
              />
            </label>
          </div>
          <Turnstile resetSignal={captchaReset} onToken={setCaptchaToken} />
          {error && (
            <p id="excluir-conta-erro" className="text-sm font-bold text-[var(--rose)]" role="alert">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className="btn-danger min-h-12 flex-1 basis-44 justify-center text-base sm:flex-none sm:px-6" disabled={!ready}>
              {busy ? "Excluindo…" : "Excluir pra sempre"}
            </button>
            <button
              type="button"
              disabled={busy}
              className="min-h-11 px-3 text-sm font-bold text-[var(--muted)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4 disabled:opacity-60"
              onClick={close}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
