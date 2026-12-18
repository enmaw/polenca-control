"use client";

export default function Erro({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="card w-full max-w-sm px-6 py-8 text-center" role="alert">
        <h1 className="font-display text-2xl leading-tight">
          <span className="marker">Algo tropeçou aqui</span>
        </h1>
        <p className="mt-3 text-sm font-semibold leading-relaxed text-[var(--muted)]">
          Suas coisas continuam guardadas. Tenta de novo — se repetir,
          volta pra Hoje e segue de lá.
        </p>
        <button type="button" onClick={reset} className="btn mt-6 min-h-12 w-full justify-center text-base">
          Tentar de novo
        </button>
        <a href="/hoje" className="btn-ghost mt-2 flex min-h-11 w-full items-center justify-center px-3 text-sm">
          Voltar pra Hoje
        </a>
      </div>
    </main>
  );
}
