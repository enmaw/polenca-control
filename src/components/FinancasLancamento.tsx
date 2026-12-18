"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { applyCapture } from "@/lib/actions";
import { addMonths, brl, daysInMonth, monthOf, parseMoneyToCents, shortDate, todayStr } from "@/lib/dates";
import {
  applyManualEntry, blankPreview, canConfirmPreviews, isPreviewReady,
  previewFromParsed, recentCategories, recentDescriptions,
  type FinancePreview, type PreviewRepetition,
} from "@/lib/financas-lancamento";
import { parseCapture } from "@/lib/parser";
import {
  displayFinanceTerm, financeLearnTerms, learnFinanceCorrection,
  parseFinanceList, type ParsedFinance,
} from "@/lib/finance-parser";
import { subcategoriesForCategory } from "@/lib/finance-categories";
import { isCardInvoicePayment } from "@/lib/fatura-cartao";
import { uid } from "@/lib/types";
import { categoriesForKind, defaultCategoryForKind, type TxKind } from "@/lib/types";
import { useData } from "./DataContext";
import { ChoiceChips } from "./Sheet";
import {
  CategoryIcon,
  Coins,
} from "./icons";
import { DateField, Field, NotebookSelect, SectionTitle } from "./ui";

function MoneyField({ label, value, onChange, placeholder }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <Field label={label}>
      <span className="relative block">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-[var(--muted)]" aria-hidden>R$</span>
        <input className="input" style={{ paddingLeft: "2.7rem" }}
          inputMode="decimal" autoComplete="off" placeholder={placeholder ?? "Ex.: 45,90"}
          value={value} onChange={(e) => onChange(e.target.value)} />
      </span>
    </Field>
  );
}

const centsToInput = (cents: number) =>
  (cents / 100).toFixed(2).replace(".", ",");

export function FinanceAmbiguousPreview({ kind, description, amountCents, category, date }: {
  kind: TxKind;
  description: string;
  amountCents: number;
  category: string;
  date: string;
}) {
  return (
    <span className="block space-y-1.5 text-left">
      <span className="font-hand text-lg leading-none">
        Confira antes de confirmar
      </span>
      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm font-semibold">
        <span className="font-bold">{kind === "entrada" ? "Entrada" : "Saída"}</span>
        <span className="text-[var(--muted)]">·</span>
        <span className="inline-flex items-center gap-1">
          <CategoryIcon category={category} description={description} size={14} /> {category}
        </span>
        <span className="text-[var(--muted)]">·</span>
        <span className="min-w-0 break-words font-bold">
          {description} · <span className="whitespace-nowrap num tabular-nums">{brl(amountCents)}</span>
        </span>
        <span className="text-[var(--muted)]">{shortDate(date)}</span>
      </span>
    </span>
  );
}

export function FinancasLancamento() {
  const { data, update } = useData();
  const today = todayStr();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onShortcut = (e: Event) => {
      if ((e as CustomEvent).detail?.action === "finance-entry") inputRef.current?.focus();
    };
    window.addEventListener("polenca-shortcut", onShortcut);
    return () => window.removeEventListener("polenca-shortcut", onShortcut);
  }, []);

  const [quick, setQuick] = useState("");
  const [edits, setEdits] = useState<Record<number, FinancePreview>>({});
  const [blank, setBlank] = useState<FinancePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openDetails, setOpenDetails] = useState<Record<number, boolean>>({});
  const [showAllCats, setShowAllCats] = useState<Record<number, boolean>>({});

  const financeItems: ParsedFinance[] = quick.trim()
    ? parseFinanceList(quick.trim(), {
        today,
        rules: data.settings.financeRules ?? [],
        cardNames: data.cards.map((c) => c.name),
      })
    : [];
  const fallback = quick.trim() && financeItems.length === 0
    ? parseCapture(quick.trim(), today, { rules: data.settings.financeRules ?? [] })
    : null;

  const previews: FinancePreview[] = blank
    ? [blank]
    : financeItems.map((item, i) => edits[i] ?? previewFromParsed(item, data.cards));
  const setPreview = (i: number, patch: Partial<FinancePreview>) => {
    if (blank) {
      setBlank({ ...blank, ...patch });
    } else {
      setEdits((prev) => ({ ...prev, [i]: { ...previews[i], ...patch } }));
    }
    if (error) setError(null);
  };

  const repeats = useMemo(
    () => [
      ...recentDescriptions(data.transactions, "gasto", 2).map((r) => ({ ...r, kind: "gasto" as TxKind })),
      ...recentDescriptions(data.transactions, "entrada", 1).map((r) => ({ ...r, kind: "entrada" as TxKind })),
    ],
    [data.transactions],
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!blank && financeItems.length === 0) {
      if (fallback && (fallback.kind === "conta-fixa" || fallback.kind === "pagar-conta")) {
        update((d) => applyCapture(d, fallback, today), fallback.summary);
        setQuick(""); setEdits({}); setOpenDetails({}); setShowAllCats({}); setError(null);
      }
      return;
    }
    if (!canConfirmPreviews(previews)) {
      setError("Escolha entrada ou saída.");
      return;
    }
    if (!previews.every(isPreviewReady)) {
      setError("O valor precisa ser maior que zero.");
      return;
    }
    for (const preview of previews) {
      if (preview.repetition !== "once" || preview.kind === null) continue;
      const probe = applyManualEntry(structuredClone(data), {
        kind: preview.kind, amount: preview.amount,
        description: preview.description, category: preview.category,
        date: preview.date,
        cardId: preview.kind === "gasto" && preview.cardId ? preview.cardId : null,
        subcategory: preview.subcategory,
      });
      if (!probe.ok) { setError(probe.error); return; }
    }
    const summaries: string[] = [];
    update((d) => {
      previews.forEach((preview, i) => {
        const kind = preview.kind;
        if (kind === null) return;
        const item = blank ? null : financeItems[i];
        const description = preview.description.trim() || preview.category;
        const cardId = kind === "gasto" && preview.cardId ? preview.cardId : null;
        if (preview.repetition === "monthly") {
          const cents = parseMoneyToCents(preview.amount) ?? 0;
          const existing = d.bills.find((b) => b.direction === kind
            && b.name.toLowerCase() === description.toLowerCase());
          if (existing) {
            summaries.push(
              existing.active
                ? `${kind === "entrada" ? "Entrada fixa" : "Conta fixa"} já existe: ${description} (não dupliquei)`
                : `${kind === "entrada" ? "Entrada fixa" : "Conta fixa"} já existe pausada: ${description} (reative em Contas e cartões)`,
            );
          } else {
            d.bills.push({
              id: uid(), name: description, category: preview.category,
              amountCents: cents,
              dueDay: Number(preview.date.slice(8, 10)),
              active: true, createdAt: new Date().toISOString(), kind: "fixa",
              direction: kind, startMonth: preview.date.slice(0, 7),
              installmentsTotal: null, cardId,
            });
            summaries.push(
              `${kind === "entrada" ? "Entrada fixa" : "Conta fixa"}: ${description} · ${brl(cents)} todo mês`,
            );
          }
        } else if (preview.repetition === "installments") {
          const each = parseMoneyToCents(preview.installmentsEach) ?? 0;
          const count = Math.max(2, Math.min(48, preview.installmentsCount));
          // resto dos centavos na última; dia 31 volta quando o mês permite.
          const total = parseMoneyToCents(preview.amount) ?? each * count;
          const lastCents = total - each * (count - 1);
          const day = Number(preview.date.slice(8, 10));
          for (let n = 0; n < count; n++) {
            const month = addMonths(monthOf(preview.date), n);
            const date = `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, "0")}`;
            d.transactions.push({
              id: uid(), kind,
              description: `${description} (${n + 1}/${count})`,
              category: preview.category,
              amountCents: n === count - 1 ? lastCents : each,
              date,
              createdAt: new Date().toISOString(), cardId,
              subcategory: preview.subcategory,
            });
          }
          summaries.push(
            `${kind === "entrada" ? "Entrada" : "Saída"}: ${description} · ${count}x de ${brl(each)}${lastCents !== each ? `, última de ${brl(lastCents)}` : ""} (${preview.category})`,
          );
        } else {
          const result = applyManualEntry(d, {
            kind, amount: preview.amount, description: preview.description,
            category: preview.category, date: preview.date, cardId,
            subcategory: preview.subcategory,
          });
          if (result.ok) summaries.push(result.summary);
        }
        if (item && (preview.category !== item.category
          || (!item.ambiguousKind && kind !== item.kind))) {
          d.settings.financeRules = learnFinanceCorrection(
            d.settings.financeRules ?? [], description,
            { category: preview.category, kind },
          );
        } else if (!item && description.length >= 3
          && preview.category !== defaultCategoryForKind(kind)) {
          d.settings.financeRules = learnFinanceCorrection(
            d.settings.financeRules ?? [], description,
            { category: preview.category, kind },
          );
        }
      });
    }, summaries.join(" · ") || "Lançamento salvo");
    setQuick("");
    setEdits({});
    setOpenDetails({}); setShowAllCats({});
    setBlank(null);
    setError(null);
    inputRef.current?.focus();
  }

  const ready = previews.length > 0 && previews.every(isPreviewReady)
    && canConfirmPreviews(previews);
  const fallbackReady = !blank && financeItems.length === 0
    && (fallback?.kind === "conta-fixa" || fallback?.kind === "pagar-conta");

  return (
    <section className="card" id="financas-lancar" aria-label="Lançar em finanças">
      <SectionTitle icon={Coins} accent="butter">Lançar</SectionTitle>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Novo lançamento">
          <input id="financas-valor" ref={inputRef} className="input" value={quick}
            placeholder="O que foi e quanto custou" autoComplete="off"
            onChange={(e) => {
              setQuick(e.target.value);
              setEdits({});
              setOpenDetails({}); setShowAllCats({});
              setBlank(null);
              setError(null);
            }} />
        </Field>

        {!quick.trim() && !blank && repeats.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Repetir lançamento recente">
            <span className="font-hand text-base leading-none text-[var(--muted)]" aria-hidden>repetir</span>
            {repeats.map((r) => (
              <button key={`${r.kind}-${r.description}-${r.amountCents}`} type="button"
                className="btn-ghost min-h-11 max-w-full whitespace-normal break-words text-left text-xs"
                aria-label={`Repetir ${r.description}, ${brl(r.amountCents)}`}
                onClick={() => {
                  const cardId = r.kind === "gasto" && r.cardId
                    && data.cards.some((c) => c.id === r.cardId) ? r.cardId : null;
                  update((d) => {
                    applyManualEntry(d, {
                      kind: r.kind,
                      amount: centsToInput(r.amountCents),
                      description: r.description,
                      category: r.category,
                      date: today,
                      cardId,
                      subcategory: r.subcategory,
                    });
                  }, `${r.kind === "entrada" ? "Entrada" : "Saída"}: ${brl(r.amountCents)} · ${r.description} (${r.category})`);
                  setError(null);
                }}>
                {r.description} · {brl(r.amountCents)}
              </button>
            ))}
          </div>
        )}

        {quick.trim() && financeItems.length === 0 && (
          <p className="flex items-center gap-2 text-sm font-semibold text-[var(--muted)]" role="status">
            <span className="shrink-0 font-bold"
              style={{ color: fallbackReady ? "var(--mint)" : "var(--butter)" }}>
              {fallbackReady ? "vai lançar" : "não entendi"}
            </span>
            <span className="min-w-0 break-words">
              {fallbackReady
                ? fallback!.summary
                : "Não achei o valor. Escreva o que foi e quanto custou, ou use “montar do zero”."}
            </span>
          </p>
        )}

        {previews.map((preview, i) => {
          const item = blank ? null : financeItems[i];
          const uncertain = (field: string) => {
            if (item == null || !item.uncertain.includes(field)) return false;
            if (field === "tipo") return preview.kind === null;
            if (field === "categoria") return preview.category === item.category;
            if (field === "valor") {
              return parseMoneyToCents(preview.amount) === item.amountCents;
            }
            if (field === "data") return preview.date === item.date;
            return !edits[i];
          };
          const kind = preview.kind ?? item?.kind ?? "gasto";
          const categories = recentCategories(data.transactions, kind);
          const visibleCategories = showAllCats[i] || categories.length <= 6
            ? categories
            : [...new Set([...categories.slice(0, 6), preview.category])];
          const subcategories = subcategoriesForCategory(preview.category);
          const eachCents = parseMoneyToCents(preview.installmentsEach);
          const detailsOpen = openDetails[i]
            ?? (uncertain("data") || preview.repetition !== "once");
          const detailsSummary = [
            preview.date === today ? "hoje" : shortDate(preview.date),
            preview.repetition === "monthly"
              ? "todo mês"
              : preview.repetition === "installments"
                ? `${preview.installmentsCount}x`
                : "só desta vez",
            preview.cardId
              ? `cartão ${data.cards.find((c) => c.id === preview.cardId)?.name ?? ""}`.trim()
              : null,
            preview.subcategory ? displayFinanceTerm(preview.subcategory).toLowerCase() : null,
          ].filter(Boolean).join(" · ");
          return (
            <div key={i} className="space-y-4 border-t border-dashed border-[var(--line)] pt-4"
              aria-label={blank
                ? "Prévia editável em branco, monte do zero"
                : `Prévia editável do lançamento ${i + 1}`}>
              <p className="font-hand text-lg leading-none">
                {blank
                  ? "Novo lançamento"
                  : previews.length > 1
                    ? <>Lançamento <span className="num">{i + 1}</span> de <span className="num">{previews.length}</span></>
                    : "Confira os dados"}
              </p>
              {(item?.learned || preview.subcategory
                || (preview.repetition === "installments" && eachCents != null)
                || item?.paymentMethod) && (
                <p className="-mt-2 text-[13px] tabular-nums text-[var(--muted)]">
                  {[
                    item?.learned
                      ? `regra sua${item.matchedTerm ? `: “${item.matchedTerm}”` : ""}`
                      : null,
                    preview.subcategory
                      ? displayFinanceTerm(preview.subcategory).toLowerCase()
                      : null,
                    isCardInvoicePayment({ kind: preview.kind ?? "gasto", description: preview.description, subcategory: preview.subcategory })
                      ? "pagamento de fatura não conta como gasto, as compras já contam"
                      : null,
                    preview.repetition === "installments" && eachCents != null
                      ? `${preview.installmentsCount}x de ${brl(eachCents)}`
                      : null,
                    item?.paymentMethod
                      ? (item.cardName ?? {
                          pix: "pix", cartao: "cartão", debito: "débito",
                          dinheiro: "dinheiro", boleto: "boleto",
                        }[item.paymentMethod])
                      : null,
                  ].filter(Boolean).join(" · ")}
                </p>
              )}
              {preview.kind === null && (
                <p className="text-sm font-bold" role="status" style={{ color: "var(--butter)" }}>
                  É entrada ou saída?
                </p>
              )}
              <div className={uncertain("tipo") ? "rounded-[1.15rem_0.8rem_1.25rem_0.8rem/0.8rem_1.25rem_0.8rem_1.15rem] outline outline-2 outline-dashed outline-[var(--butter)] outline-offset-4" : undefined}>
                <span className="field-label">Tipo{uncertain("tipo") ? " (incerto)" : ""}</span>
                <ChoiceChips label={`Tipo na prévia ${i + 1}`}
                  options={[
                    { id: "gasto", label: "Saída" },
                    { id: "entrada", label: "Entrada" },
                  ]}
                  value={preview.kind}
                  onChange={(k: TxKind) => {
                    const valid = (categoriesForKind(k) as readonly string[])
                      .includes(preview.category);
                    setPreview(i, {
                      kind: k,
                      category: valid ? preview.category : defaultCategoryForKind(k),
                      subcategory: valid ? preview.subcategory : null,
                      cardId: k === "gasto" ? preview.cardId : "",
                    });
                  }} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {preview.repetition === "installments" ? (
                  <MoneyField label="Valor de cada parcela" value={preview.installmentsEach}
                    onChange={(v) => {
                      const each = parseMoneyToCents(v);
                      setPreview(i, {
                        installmentsEach: v,
                        amount: each ? centsToInput(each * preview.installmentsCount) : preview.amount,
                      });
                    }} />
                ) : (
                  <MoneyField label={`Valor${uncertain("valor") ? " (incerto)" : ""}`}
                    value={preview.amount}
                    onChange={(v) => setPreview(i, { amount: v })} />
                )}
                <div>
                  <Field label="Descrição">
                    <input className="input" value={preview.description} maxLength={80}
                      placeholder={kind === "gasto" ? "Ex.: mercado" : "Ex.: salário"}
                      autoComplete="off"
                      onChange={(e) => setPreview(i, { description: e.target.value })} />
                  </Field>
                  {item?.correction
                    && preview.description === item.correction.suggestedDescription && (
                    <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-[var(--muted)]">
                      Entendi “{item.correction.from}” como {item.correction.to}.
                      <button type="button" className="btn-ghost min-h-11 text-xs"
                        aria-label={`Usar a descrição como escrevi: ${item.correction.originalDescription}`}
                        onClick={() => setPreview(i, {
                          description: item.correction!.originalDescription,
                        })}>
                        usar como escrevi
                      </button>
                    </p>
                  )}
                </div>
              </div>
              <div className={uncertain("categoria") ? "rounded-[1.15rem_0.8rem_1.25rem_0.8rem/0.8rem_1.25rem_0.8rem_1.15rem] outline outline-2 outline-dashed outline-[var(--butter)] outline-offset-4" : undefined}>
                <span className="field-label">
                  Categoria{uncertain("categoria") ? " (confira)" : ""}
                </span>
                <ChoiceChips label={`Categoria na prévia ${i + 1}`}
                  options={visibleCategories.map((c) => ({
                    id: c, label: c,
                    icon: <CategoryIcon category={c}
                      subcategory={c === preview.category ? preview.subcategory : null} size={16} />,
                  }))}
                  value={preview.category}
                  onChange={(c) => setPreview(i, { category: c, subcategory: null })} />
                {categories.length > 6 && (
                  <button type="button" className="btn-ghost mt-1 min-h-11 px-3 text-xs"
                    aria-expanded={!!showAllCats[i]}
                    aria-label={showAllCats[i] ? "Mostrar só as categorias recentes" : "Ver todas as categorias"}
                    onClick={() => setShowAllCats((prev) => ({ ...prev, [i]: !prev[i] }))}>
                    {showAllCats[i] ? "ver menos categorias" : "ver todas as categorias"}
                  </button>
                )}
                {item && preview.category !== item.category && (
                  <p className="mt-1.5 text-[13px] font-semibold text-[var(--muted)]" role="status">
                    Ao confirmar,{" "}
                    {financeLearnTerms(preview.description, preview.category)
                      .map((t) => `“${t}”`).join(" e ") || "isso"}{" "}
                    passa a cair em {preview.category}. Dá pra apagar em
                    Mais do mês.
                  </p>
                )}
                {item && item.alternatives.length > 0 && preview.category === item.category && (
                  <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-[var(--muted)]">
                    Também pode ser:
                    {item.alternatives.map((alt) => (
                      <button key={alt.category} type="button" className="btn-ghost min-h-11 text-xs"
                        aria-label={`Usar categoria ${alt.category}`}
                        onClick={() => setPreview(i, { category: alt.category, subcategory: null })}>
                        <CategoryIcon category={alt.category} size={14} /> {alt.category}
                      </button>
                    ))}
                  </p>
                )}
              </div>
              <button type="button"
                className="btn-ghost min-h-11 w-full justify-between gap-2 text-sm"
                aria-expanded={detailsOpen}
                aria-label={`Ajustar data, repetição e mais do lançamento ${i + 1}: ${detailsSummary}`}
                onClick={() => setOpenDetails((prev) => ({ ...prev, [i]: !detailsOpen }))}>
                <span className="min-w-0 break-words text-left font-semibold">{detailsSummary}</span>
                <span className="ver-mais shrink-0" aria-hidden>{detailsOpen ? "ver menos" : "ajustar"}</span>
              </button>
              {detailsOpen && (
              <>
              <div className="grid gap-3 sm:grid-cols-2">
                <DateField label={`Data${uncertain("data") ? " (incerta)" : ""}`}
                  value={preview.date} required
                  max={preview.repetition === "once" ? todayStr() : undefined}
                  onChange={(d) => setPreview(i, { date: d })} />
                {subcategories.length > 0 && (
                  <div>
                    <span className="field-label">Subcategoria (opcional)</span>
                    <NotebookSelect label={`Subcategoria na prévia ${i + 1}`}
                      value={preview.subcategory ?? ""}
                      onChange={(v) => setPreview(i, { subcategory: v || null })}
                      options={[
                        { value: "", label: "Sem subcategoria" },
                        ...subcategories.map((sub) => ({
                          value: sub, label: displayFinanceTerm(sub),
                        })),
                      ]} />
                  </div>
                )}
                {kind === "gasto" && data.cards.length > 0 && (
                  <div>
                    <span className="field-label">Conta / cartão (opcional)</span>
                    <NotebookSelect label={`Conta ou cartão na prévia ${i + 1}`}
                      value={preview.cardId}
                      onChange={(v) => setPreview(i, { cardId: v })}
                      options={[
                        { value: "", label: "Conta / dinheiro" },
                        ...data.cards.map((c) => ({
                          value: c.id, label: `Cartão ${c.name}`,
                        })),
                      ]} />
                  </div>
                )}
                <div>
                  <span className="field-label">Repetição</span>
                  <ChoiceChips label={`Repetição na prévia ${i + 1}`}
                    options={[
                      { id: "once", label: "Só desta vez" },
                      { id: "monthly", label: "Todo mês" },
                      { id: "installments", label: "Parcelado" },
                    ]}
                    value={preview.repetition}
                    onChange={(r: PreviewRepetition) => {
                      if (r === "installments" && !preview.installmentsEach) {
                        const total = parseMoneyToCents(preview.amount);
                        setPreview(i, {
                          repetition: r,
                          installmentsEach: total
                            ? centsToInput(Math.floor(total / preview.installmentsCount))
                            : "",
                        });
                      } else {
                        setPreview(i, { repetition: r });
                      }
                    }} />
                </div>
                {preview.repetition === "installments" && (
                  <Field label="Número de parcelas">
                    <input className="input" type="text" min={2} max={48}
                      inputMode="numeric"
                      value={preview.installmentsCount > 0 ? preview.installmentsCount : ""}
                      aria-label={`Número de parcelas na prévia ${i + 1}`}
                      onChange={(e) => {
                        // sem clamp a cada tecla: digitar "12" virava 22.
                        const digits = e.target.value.replace(/\D/g, "").slice(0, 2);
                        const count = digits ? Math.min(48, Number(digits)) : 0;
                        const each = parseMoneyToCents(preview.installmentsEach);
                        setPreview(i, {
                          installmentsCount: count,
                          amount: each && count >= 2
                            ? centsToInput(each * count)
                            : preview.amount,
                        });
                      }} />
                  </Field>
                )}
              </div>
              {preview.repetition === "installments" && eachCents != null && (() => {
                const total = parseMoneyToCents(preview.amount)
                  ?? eachCents * preview.installmentsCount;
                const lastCents = total - eachCents * (preview.installmentsCount - 1);
                return (
                  <p className="text-[13px] tabular-nums text-[var(--muted)]" role="status">
                    Total: {brl(total)} em{" "}
                    {preview.installmentsCount} parcelas, a partir da data acima
                    {lastCents !== eachCents ? `, última de ${brl(lastCents)}` : ""}.
                  </p>
                );
              })()}
              {preview.repetition === "monthly" && (
                <p className="text-[13px] font-semibold text-[var(--muted)]" role="status">
                  Vira {kind === "entrada" ? "entrada fixa" : "conta fixa"} todo mês,
                  no dia {Number(preview.date.slice(8, 10))}.
                </p>
              )}
              </>
              )}
            </div>
          );
        })}

        {error && (
          <p className="text-sm font-bold text-[var(--rose)]" role="alert">{error}</p>
        )}
        {!error && previews.length > 0 && !ready
          && previews.every((p) => p.kind !== null) && (
          <p className="text-sm font-semibold text-[var(--muted)]" role="status">
            Informe um valor maior que zero.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className="btn min-h-11 shrink-0 justify-center whitespace-nowrap"
            disabled={!ready && !fallbackReady}>
            Confirmar {previews.length > 1 ? `${previews.length} lançamentos` : "lançamento"}
          </button>
          {!blank && (
            <button type="button" className="btn-ghost min-h-11"
              aria-label="Montar lançamento do zero, editando a prévia em branco"
              onClick={() => {
                setBlank(blankPreview(today));
                setQuick("");
                setEdits({});
                setError(null);
              }}>
              montar do zero
            </button>
          )}
          {blank && (
            <button type="button" className="btn-ghost min-h-11"
              aria-label="Cancelar montar do zero e voltar a escrever"
              onClick={() => { setBlank(null); setError(null); inputRef.current?.focus(); }}>
              voltar a escrever
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
