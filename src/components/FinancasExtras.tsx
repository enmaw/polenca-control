"use client";

import { useState } from "react";
import {
  ChartPie,
  Warning,
  CategoryIcon,
} from "./icons";
import { brl, monthOf, parseMoneyToCents, todayStr } from "@/lib/dates";
import { categoryBudgetStatuses } from "@/lib/v4";
import { EXPENSE_CATEGORIES, uid } from "@/lib/types";
import { useData } from "./DataContext";
import { Empty, Field, NotebookSelect, ProgressBar, SectionTitle } from "./ui";

function MoneyInput({ label, value, onChange, placeholder, required = false, className = "" }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; required?: boolean; className?: string;
}) {
  return (
    <Field label={label} className={className}>
      <span className="relative block">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-[var(--muted)]" aria-hidden>R$</span>
        <input className="input" style={{ paddingLeft: "2.7rem" }} inputMode="decimal" autoComplete="off"
          placeholder={placeholder} value={value} required={required}
          onChange={(e) => onChange(e.target.value)} />
      </span>
    </Field>
  );
}

export function FinancasExtras({ section, month: viewMonth }: { section?: "orcamento"; month?: string } = {}) {
  const { data, update } = useData();
  const today = todayStr();
  const month = viewMonth ?? monthOf(today);
  const [budgetCategory, setBudgetCategory] = useState<string>("Mercado");
  const [budgetAmount, setBudgetAmount] = useState(() => {
    const existing = data.categoryBudgets.find((x) => x.category === "Mercado");
    return existing
      ? (existing.limitCents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : "";
  });
  const statuses = categoryBudgetStatuses(data, month);
  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);
  const [editingBudgetAmount, setEditingBudgetAmount] = useState("");
  const [showNewLimit, setShowNewLimit] = useState(false);

  return (
    <>
      {(!section || section === "orcamento") && (
      <section className="card">
        <SectionTitle icon={ChartPie} accent="butter">Orçamento por categoria</SectionTitle>
        {statuses.length === 0 ? <Empty icon={ChartPie} accent="butter" text="Nenhum limite por categoria." /> : (
          <ul className="divide-y divide-dashed divide-[var(--line)]">
            {statuses.map((b) => {
              return (
              <li key={b.id} className="py-3 first:pt-0">
                <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <span className="inline-flex items-center gap-1.5 font-bold"><CategoryIcon category={b.category} size={15} /> {b.category}</span>
                  <span className=" num tabular-nums text-[var(--muted)]">{brl(b.spentCents)} de {brl(b.limitCents)}</span>
                  {b.over && <span className="inline-flex items-center gap-1 font-bold text-[var(--rose)]"><Warning size={13} aria-hidden />passou do limite</span>}
                  {b.near && <span className="inline-flex items-center gap-1 font-bold" style={{ color: "var(--butter)" }}><Warning size={13} aria-hidden />perto do limite</span>}
                  <button className="btn-ghost ml-auto min-h-11 px-3 text-xs" aria-label={`Editar limite de ${b.category}`} aria-expanded={editingBudgetId === b.id} onClick={() => {
                    if (editingBudgetId === b.id) { setEditingBudgetId(null); return; }
                    setEditingBudgetId(b.id);
                    setEditingBudgetAmount((b.limitCents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
                  }}>Editar</button>
                </div>
                <ProgressBar label={`Limite de ${b.category}`} ratio={b.ratio} color={b.over ? "var(--viz-7)" : b.near ? "var(--viz-4)" : "var(--viz-3)"} />
                {editingBudgetId === b.id && (
                  <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => {
                    e.preventDefault();
                    const cents = parseMoneyToCents(editingBudgetAmount);
                    if (!cents) return;
                    update((d) => {
                      const x = d.categoryBudgets.find((y) => y.id === b.id);
                      if (x) x.limitCents = cents;
                    }, `Limite de ${b.category} salvo`);
                    setEditingBudgetId(null);
                  }}>
                    <MoneyInput label={`Novo limite de ${b.category}`} className="min-w-0 basis-full sm:flex-1 sm:basis-auto" placeholder="Ex.: 800,00" value={editingBudgetAmount} onChange={setEditingBudgetAmount} required />
                    <button className="btn min-h-11 shrink-0" type="submit">Salvar limite</button>
                    <button className="btn-ghost min-h-11 shrink-0" type="button" onClick={() => setEditingBudgetId(null)}>Cancelar</button>
                    <button className="btn-danger min-h-11 shrink-0 px-3 text-xs" type="button" aria-label={`Remover limite de ${b.category}`} onClick={() => { setEditingBudgetId(null); update((d) => { d.categoryBudgets = d.categoryBudgets.filter((x) => x.id !== b.id); }, `Limite de ${b.category} removido`); }}>Remover limite</button>
                  </form>
                )}
              </li>
              );
            })}
          </ul>
        )}
        {statuses.length > 0 && !showNewLimit ? (
          <button type="button" className="btn-ghost mt-3 min-h-11 w-full justify-center text-sm"
            aria-expanded={false} onClick={() => setShowNewLimit(true)}>
            Adicionar limite de outra categoria
          </button>
        ) : (
        <form className="mt-4 grid items-end gap-3 border-t border-dashed border-[var(--line)] pt-4 sm:grid-cols-3" onSubmit={(e) => {
          e.preventDefault();
          const cents = parseMoneyToCents(budgetAmount);
          if (!cents) return;
          update((d) => {
            const existing = d.categoryBudgets.find((x) => x.category === budgetCategory);
            if (existing) existing.limitCents = cents;
            else d.categoryBudgets.push({ id: uid(), category: budgetCategory, limitCents: cents, createdAt: new Date().toISOString() });
          }, "Limite salvo");
          setShowNewLimit(false);
        }}>
          <div>
            <span className="field-label">Categoria</span>
            <NotebookSelect label="Categoria" value={budgetCategory} onChange={(v) => {
              setBudgetCategory(v);
              const existing = data.categoryBudgets.find((x) => x.category === v);
              setBudgetAmount(existing ? (existing.limitCents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");
            }} options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c }))} />
          </div>
          <MoneyInput label="Limite mensal" placeholder="Ex.: 800,00" value={budgetAmount} onChange={setBudgetAmount} required />
          <button className="btn min-h-11 justify-center" type="submit">Salvar limite</button>
          {statuses.length > 0 && (
            <button type="button" className="btn-ghost min-h-11 justify-center text-sm"
              aria-expanded={true} onClick={() => setShowNewLimit(false)}>
              Fechar
            </button>
          )}
        </form>
        )}
      </section>
      )}

    </>
  );
}
