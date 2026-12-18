import Link from "next/link";
import { PaginaPublica } from "@/components/PaginaPublica";
import { emailSuporte, linkReportarProblema } from "@/lib/reportar";

export function generateMetadata() {
  const configurado = linkReportarProblema() !== null;
  return {
    title: "Reportar problema",
    description: "Achou um bug no Polenca Control? Conta o que aconteceu pelo GitHub.",
    alternates: { canonical: "/reportar" },
    robots: { index: configurado, follow: configurado },
  };
}

export default function Reportar() {
  const link = linkReportarProblema();
  const suporte = emailSuporte();
  return (
    <PaginaPublica titulo="Reportar problema">
      <div className="mt-5 space-y-4 text-[15px] font-semibold leading-relaxed text-[var(--muted)]">
        <p>
          Achou um bug ou algo estranho no Polenca? O relato vai pro GitHub,
          numa issue do projeto — é lá que ele fica anotado e dá pra acompanhar.
        </p>
        <p>Pra ajudar a entender de primeira, conta:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>o que você tentou fazer, passo a passo;</li>
          <li>o que você esperava que acontecesse e o que aconteceu de verdade;</li>
          <li>em qual aparelho e navegador foi;</li>
          <li>se der, um print da tela — tirando qualquer dado seu antes.</li>
        </ul>
        <p>
          A issue é pública, então não coloca senha, código de acesso nem
          dado pessoal ou financeiro nela.
        </p>
        <p>
          Se o problema é entrar na sua conta, tenta primeiro pela{" "}
          <Link href="/" className="font-bold text-[var(--ink)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4">
            tela de login
          </Link>{" "}
          — o link de recuperação resolve a maioria dos casos.
        </p>
      </div>
      {suporte && (
        <p className="mt-5">
          Pra conta, privacidade (LGPD) ou segurança, escreve pra{" "}
          <a href={`mailto:${suporte}`} className="font-bold text-[var(--ink)] underline decoration-dotted underline-offset-4">
            {suporte}
          </a>
          . Não manda senha nem código de acesso.
        </p>
      )}
      {link ? (
        <>
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            className="btn mt-7 min-h-12 w-full justify-center text-base sm:w-auto"
          >
            Reportar no GitHub
          </a>
          <p className="mt-3 text-sm font-semibold text-[var(--muted)]">
            Abre numa aba nova e pede sua conta do GitHub pra publicar a issue.
          </p>
        </>
      ) : (
        <p className="mt-7 text-[15px] font-semibold leading-relaxed text-[var(--muted)]">
          O canal de relatos ainda não foi configurado por aqui, então por
          enquanto não tem botão pra abrir. Guarda o passo a passo do que
          aconteceu que ele serve igual quando abrir.
        </p>
      )}
    </PaginaPublica>
  );
}
