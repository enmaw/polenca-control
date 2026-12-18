import Link from "next/link";
import { linkReportarProblema } from "@/lib/reportar";

export const metadata = { title: "Página não encontrada" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="card w-full max-w-sm px-6 py-8 text-center">
        <p className="font-hand text-5xl leading-none">404</p>
        <h1 className="mt-3 font-display text-2xl leading-tight">
          <span className="marker">Essa página não existe</span>
        </h1>
        <p className="mt-3 text-sm font-semibold leading-relaxed text-[var(--muted)]">
          O endereço pode ter mudado ou foi digitado errado.
        </p>
        <Link href="/hoje" className="btn mt-6 min-h-12 w-full justify-center text-base">
          Voltar pra Hoje
        </Link>
        <p className="mt-4 text-sm font-semibold text-[var(--muted)]">
          <Link href="/" className="underline decoration-dotted decoration-[var(--pencil)] underline-offset-4">Entrar</Link>
          {linkReportarProblema() && (
            <>
              {" · "}
              <Link href="/reportar" className="underline decoration-dotted decoration-[var(--pencil)] underline-offset-4">Reportar problema</Link>
            </>
          )}
        </p>
      </div>
    </main>
  );
}
