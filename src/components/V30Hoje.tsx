"use client";

import { useState } from "react";
import { addDays, brl, hourNow, shortDate, writtenDate } from "@/lib/dates";
import {
  confirmRecurring,
  pendingRecurring,
  snoozeRecurring,
  weeklyReview,
  yesterdaySummaryLine,
  type PendingRecurring,
} from "@/lib/v30";
import { useData } from "./DataContext";
import { Sparkle, Wallet } from "./icons";
import { Sheet } from "./Sheet";
import type { Navigate } from "./ui";

const inkIcon = "shrink-0 text-[var(--ink)] opacity-75";

export function OntemResumo({ today }: { today: string }) {
  const { data } = useData();
  const line = yesterdaySummaryLine(data, today, hourNow());
  if (!line) return null;
  return (
    <p className="mt-2 break-words border-t border-dashed border-[var(--line)] pt-2 text-sm font-semibold leading-relaxed text-[var(--muted)]">
      {line}
    </p>
  );
}

function RecorrenteLinha({ item, today }: { item: PendingRecurring; today: string }) {
  const { update } = useData();
  const entrada = item.direction === "entrada";
  const vencimento = item.dueDate === today
    ? "vence hoje"
    : `venceu ${shortDate(item.dueDate)}`;
  const parcela = item.installment != null && item.installmentsTotal != null
    ? ` · parcela ${item.installment}/${item.installmentsTotal}`
    : "";

  return (
    <li className="flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-1 py-1.5">
      <span className="min-w-0 flex-1 basis-40">
        <span className="block break-words font-semibold leading-snug">{item.name}</span>
        <span className="block text-xs font-semibold text-[var(--muted)]">
          {entrada ? "a receber · " : ""}{vencimento}{parcela}
        </span>
      </span>
      <span className="shrink-0">{brl(item.amountCents)}</span>
      <span className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5">
        <button type="button" className="btn min-h-11 px-3 text-sm"
          aria-label={`Confirmar ${item.name}, ${brl(item.amountCents)}, ${vencimento}`}
          onClick={() =>
            update(
              (d) => {
                /* id por ocorrência: confirmar de novo nunca duplica */
                confirmRecurring(d, {
                  key: item.key,
                  txId: `rec-${item.key}`,
                  paymentId: `pay-${item.key}`,
                  createdAt: new Date().toISOString(),
                });
              },
              entrada
                ? `${item.name} recebido: ${brl(item.amountCents)}`
                : `${item.name} confirmado: ${brl(item.amountCents)}`,
            )}>
          Confirmar
        </button>
        <button type="button" className="btn-ghost min-h-11 px-3 text-sm"
          aria-label={`Adiar ${item.name} por 3 dias`}
          onClick={() =>
            update(
              (d) => { snoozeRecurring(d, item.key, addDays(today, 3)); },
              `${item.name} adiado por 3 dias`,
            )}>
          Adiar
        </button>
      </span>
    </li>
  );
}

export function RecorrentesPendentes({ today, onNavigate }: {
  today: string;
  onNavigate?: Navigate;
}) {
  const { data } = useData();
  if (!data.settings.modules.financas) return null;
  const pending = pendingRecurring(data, today);
  if (pending.length === 0) return null;

  return (
    <section className="card" aria-label="Contas recorrentes pendentes">
      <div className="mb-1 flex items-center gap-2">
        <h2 className="section-hand flex min-w-0 items-center gap-1.5">
          <Wallet size={19} className={inkIcon} aria-hidden />
          <span className="marker truncate">Recorrentes pendentes</span>
        </h2>
        <span className="ml-auto shrink-0 text-right text-[13px] font-semibold leading-tight text-[var(--muted)]">
          {pending.length} {pending.length === 1 ? "pendente" : "pendentes"}
          <span className="block">confirmar ou adiar</span>
        </span>
      </div>
      <ul className="divide-y divide-dashed divide-[var(--line)]">
        {pending.slice(0, 3).map((item) => (
          <RecorrenteLinha key={item.key} item={item} today={today} />
        ))}
      </ul>
      {pending.length > 3 && onNavigate && (
        <button type="button" onClick={() => onNavigate("financas")}
          className="pressable font-hand mt-1 flex min-h-11 items-center break-words px-1 text-left text-lg leading-tight text-[var(--muted)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4 hover:text-[var(--ink)]">
          ver todas (<span className="num">{pending.length}</span>) em Finanças…
        </button>
      )}
    </section>
  );
}

export function RevisaoSemanaFaixa({ today, onNavigate }: {
  today: string;
  onNavigate?: Navigate;
}) {
  const { data } = useData();
  const [open, setOpen] = useState(false);
  const review = weeklyReview(data, today, hourNow());
  if (!data.settings.modules.calendario || !review.show || review.lines.length === 0) return null;

  const periodo = `${writtenDate(review.start, today)} a ${writtenDate(review.end, today)}`;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        aria-label={`Revisão da semana, ${periodo}. Abrir o resumo.`}
        className="sticky-note pressable animate-rise w-full -rotate-[0.3deg] text-left"
        style={{ background: "var(--lavender-soft)" }}>
        <span className="section-hand flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <Sparkle size={19} className={inkIcon} aria-hidden />
          <span className="marker">Revisão da semana</span>
          <span className="w-full pl-[1.65rem] text-sm font-semibold text-[var(--muted)] sm:ml-auto sm:w-auto sm:pl-0">
            {periodo}
          </span>
        </span>
        <span className="mt-1.5 block space-y-0.5 text-sm font-semibold">
          {review.lines.slice(0, 2).map((linha, i) => (
            <span key={`${i}-${linha}`} className="block break-words leading-snug">{linha}</span>
          ))}
        </span>
        <span className="font-hand mt-1 block text-lg leading-none text-[var(--muted)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4">
          tocar pra ver
        </span>
      </button>
      {open && (
        <Sheet title="Revisão da semana" subtitle={periodo} onClose={() => setOpen(false)}>
          <ul className="space-y-1.5 text-[15px] font-semibold">
            {review.lines.map((linha, i) => (
              <li key={`${i}-${linha}`} className="break-words border-b border-dashed border-[var(--line)] pb-1.5 leading-snug last:border-b-0">
                {linha}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm font-semibold leading-relaxed text-[var(--muted)]">
            Só leitura. Nada pra preencher.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {onNavigate && (
              <button type="button" className="btn min-h-11 text-sm"
                onClick={() => { setOpen(false); onNavigate("calendario", `semana-${review.start}`); }}>
                Ver no Calendário
              </button>
            )}
            <button type="button" className="btn-ghost min-h-11 text-sm"
              onClick={() => setOpen(false)}>
              Fechar
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
