import Link from "next/link";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { LogoMark } from "./icons";
import { linkReportarProblema } from "@/lib/reportar";

function links() {
  return [
    { href: "/", label: "Entrar" },
    ...(linkReportarProblema()
      ? [{ href: "/reportar", label: "Reportar problema" }]
      : []),
    { href: "/privacidade", label: "Privacidade" },
    { href: "/termos", label: "Termos" },
  ];
}

/* analytics só com NEXT_PUBLIC_POLENCA_ANALYTICS=1; só página pública */
async function AnalyticsPublico() {
  if (process.env.NEXT_PUBLIC_POLENCA_ANALYTICS !== "1") return null;
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <script nonce={nonce} defer src="/_vercel/insights/script.js" />;
}

export function PaginaPublica({
  titulo, children, ctaFixo,
}: {
  titulo: string;
  children: ReactNode;
  ctaFixo?: { href: string; label: string };
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-4 py-8 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:py-12 sm:pb-12">
      <AnalyticsPublico />
      <header className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <Link href="/" className="flex min-h-11 items-center gap-2.5" aria-label="Polenca Control — entrar">
          <LogoMark size={36} />
          <span className="font-hand text-[22px] leading-none">Polenca Control</span>
        </Link>
        <nav aria-label="Páginas públicas" className="flex flex-wrap gap-x-1">
          {links().map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="flex min-h-11 items-center px-2.5 text-sm font-bold text-[var(--muted)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4 hover:text-[var(--ink)]"
            >
              {l.label}
            </Link>
          ))}
        </nav>
      </header>
      <article className="card w-full px-6 py-8 sm:px-8">
        <h1 className="font-display text-3xl leading-tight"><span className="marker">{titulo}</span></h1>
        {children}
      </article>
      {ctaFixo && (
        <div className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:hidden">
          <Link href={ctaFixo.href} className="btn min-h-12 w-full justify-center text-base shadow-[2px_2.5px_0_rgb(61_47_40/0.14)]">
            {ctaFixo.label}
          </Link>
        </div>
      )}
    </main>
  );
}
