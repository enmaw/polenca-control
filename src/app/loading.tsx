export default function Loading() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10" aria-busy="true">
      <div className="card w-full max-w-xs px-5 py-6 text-center" role="status" aria-label="Carregando">
        <p className="font-display text-2xl leading-tight">
          <span className="marker">Polenca Control</span>
        </p>
        <p className="font-hand mt-1.5 text-xl leading-snug">abrindo seu caderno…</p>
        <div className="mx-auto mt-4 h-2.5 w-36 overflow-hidden border-[1.5px] border-[var(--pencil)] bg-[var(--surface)]" style={{ borderRadius: "225px 10px 255px 10px / 10px 255px 10px 225px" }} aria-hidden>
          <div className="h-full w-2/3 animate-pulse bg-[var(--butter-soft)]" />
        </div>
      </div>
    </main>
  );
}
