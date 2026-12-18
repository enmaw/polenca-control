"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDots,
  ChartBar,
  ChartPie,
  Clock,
  CreditCard,
  PiggyBank,
  Receipt,
  Repeat,
  Sparkle,
  Target,
  Warning,
  CategoryIcon,
} from "./icons";
import type { Accent, AppIcon } from "./icons";
import { addDays, addMonths, brl, daysInMonth, monthName, monthTitle, monthOf, parseDate, parseMoneyToCents, shortDate, todayStr } from "@/lib/dates";
import {
  billsForMonth,
  categoryAlerts,
  dailySpendAllowance,
  monthClosing,
  monthIncomeCents,
  monthOverMonthDelta,
  monthSpentCents,
  monthTransactions,
  groupSpendingByCategory,
  spendingByCategory,
} from "@/lib/stats";
import { categoriesForKind, defaultCategoryForKind, uid, type AppData, type BillKind, type Transaction, type TxKind } from "@/lib/types";
import { inferCategoryFromDescription, subcategoriesForCategory } from "@/lib/finance-categories";
import { cardInvoiceSummary, countsAsExpense, isCardInvoicePayment } from "@/lib/fatura-cartao";
import { displayFinanceTerm, learnFinanceCorrection } from "@/lib/finance-parser";
import { clampMonth, earliestDataMonth } from "@/lib/month-floor";
import {
  billExistsInMonth,
  confirmRecurring,
  keptBillCategory,
  pauseBill,
  pendingRecurring,
  recurringKey,
  recurringPaymentId as recPaymentId,
  recurringTxId as recTxId,
  snoozeRecurring,
  type PendingRecurring,
} from "@/lib/v30";
import { forecastBalance } from "@/lib/v30-plus";
import { useData } from "./DataContext";
import { Collapsible, DateField, Empty, Field, NotebookSelect, NumeroGirando, PageHeader, ProgressBar, SectionTitle, SubTabs } from "./ui";
import { ChoiceChips, Sheet } from "./Sheet";
import { FinancasExtras } from "./FinancasExtras";
import { FinancasLancamento } from "./FinancasLancamento";

const CHART_COLORS = [
  "var(--viz-1)", "var(--viz-2)", "var(--viz-3)", "var(--viz-4)",
  "var(--viz-5)", "var(--viz-6)", "var(--viz-7)", "var(--viz-8)",
];

function MoneyInput({ label, value, onChange, placeholder, required = false, className = "", hint }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; required?: boolean; className?: string; hint?: string;
}) {
  return (
    <Field label={label} className={className} hint={hint}>
      <span className="relative block">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-[var(--muted)]" aria-hidden>R$</span>
        <input className="input" style={{ paddingLeft: "2.7rem" }} inputMode="decimal" autoComplete="off"
          placeholder={placeholder} value={value} required={required}
          onChange={(e) => onChange(e.target.value)} />
      </span>
    </Field>
  );
}

type MonthBill = ReturnType<typeof billsForMonth>[number];
type FinTab = "geral" | "contas-cartoes" | "graficos";

const FIN_TABS: { id: FinTab; label: string }[] = [
  { id: "geral", label: "Visão geral" },
  { id: "contas-cartoes", label: "Contas e cartões" },
  { id: "graficos", label: "Gráficos" },
];

interface Obligation {
  id: string;
  dueDate: string;
  amountCents: number;
  direction: TxKind;
  title: string;
  detail: string;
  accent: Accent;
  Icon: AppIcon;
  actionLabel: string;
  onAction: () => void;
}

function diffDays(from: string, to: string): number {
  return Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / 86_400_000);
}

function relativeDue(today: string, dueDate: string, direction: TxKind): string {
  const diff = diffDays(today, dueDate);
  const verb = direction === "entrada" ? "cai" : "vence";
  if (diff < -1) return `${direction === "entrada" ? "era pra cair" : "venceu"} há ${-diff} dias · ${shortDate(dueDate)}`;
  if (diff === -1) return `${direction === "entrada" ? "era pra cair" : "venceu"} ontem · ${shortDate(dueDate)}`;
  if (diff === 0) return `${verb} hoje · ${shortDate(dueDate)}`;
  if (diff === 1) return `${verb} amanhã · ${shortDate(dueDate)}`;
  return `${verb} em ${diff} dias · ${shortDate(dueDate)}`;
}

function pctText(ratio: number): string {
  const pct = ratio * 100;
  return `${pct.toLocaleString("pt-BR", { maximumFractionDigits: Math.abs(pct) < 10 && !Number.isInteger(pct) ? 1 : 0 })}%`;
}

function magnitudeWord(ratio: number): string {
  const abs = Math.abs(ratio);
  return abs >= 0.3 ? "bastante" : abs >= 0.05 ? "um pouco" : "quase nada";
}

function DeltaNote({
  label,
  currentCents,
  previousCents,
  goodWhenDown,
}: {
  label?: string;
  currentCents: number;
  previousCents: number | null;
  goodWhenDown: boolean;
}) {
  const delta = monthOverMonthDelta(currentCents, previousCents);
  const phrase =
    delta.ratio != null
      ? delta.direction === "flat"
        ? "igual ao mês passado"
        : `${delta.direction === "up" ? "subiu" : "caiu"} ${magnitudeWord(delta.ratio)} desde o mês passado`
      : previousCents == null
        ? "sem mês passado para comparar"
        : previousCents === 0 && currentCents > 0
          ? "começou neste mês"
          : "sem movimento";
  const good =
    delta.direction === "flat" || delta.ratio == null
      ? null
      : (delta.direction === "down") === goodWhenDown;
  return (
    <span
      className="font-hand text-lg leading-snug"
      style={{ color: good == null ? "var(--muted)" : good ? "var(--mint)" : "var(--rose)" }}
    >
      {label ? `${label.toLowerCase()}: ` : ""}{phrase}
    </span>
  );
}

// id fixo por ocorrência: reconfirmar nunca duplica.

function billIcon(b: Pick<MonthBill, "direction" | "kind">): AppIcon {
  return b.direction === "entrada" ? PiggyBank : b.kind === "parcela" ? CreditCard : b.kind === "assinatura" ? Repeat : Receipt;
}

export function Financas({
  openItemId = null,
  onConsumeItem,
  vista,
  onVista,
}: {
  openItemId?: string | null;
  onConsumeItem?: (id: string) => void;
  vista?: string | null;
  onVista?: (vista: string) => void;
} = {}) {
  const { data, update, accountCreatedMonth } = useData();
  const today = todayStr();
  const currentMonth = monthOf(today);
  const [viewMonth, setViewMonth] = useState(currentMonth);
  const monthFloor = earliestDataMonth(data, accountCreatedMonth, currentMonth);
  const month = clampMonth(viewMonth, monthFloor, currentMonth);
  const isCurrentMonth = month === currentMonth;
  const spent = monthSpentCents(data, month);
  const income = monthIncomeCents(data, month);
  const budget = data.settings.monthlyBudgetCents;
  const billsInMonth = (m: string) =>
    billsForMonth(data, m).filter((b) => {
      const bill = data.bills.find((x) => x.id === b.billId);
      return bill ? billExistsInMonth(bill, m) : false;
    });
  const bills = billsInMonth(month);
  const gastoBills = bills.filter((b) => b.direction === "gasto");
  const billsTotal = gastoBills.reduce((a, b) => a + b.amountCents, 0);
  const billsUnpaid = gastoBills.filter((b) => !b.paid).reduce((a, b) => a + b.amountCents, 0);
  const allowance = dailySpendAllowance(data, today);
  const sobra = isCurrentMonth ? allowance.remainingCents : income - spent;
  const sobraLabel = isCurrentMonth && budget > 0 ? "Restante do orçamento" : "Sobra do mês";
  const sobraExplain = !isCurrentMonth
    ? "Sobra do mês fechado = entradas − gastos."
    : budget > 0
      ? "Restante = orçamento − gastos − contas a vencer."
      : "Sobra = entradas (com as previstas) − gastos − contas a vencer.";

  const committed = spent + billsUnpaid;
  const thermometer: { label: string; color: string; strong: string; icon: AppIcon } | null =
    budget <= 0
      ? null
      : committed > budget
        ? { label: "Acima do limite", color: "var(--viz-7)", strong: "var(--rose)", icon: Warning }
        : committed > budget * 0.8
          ? { label: "Perto do limite", color: "var(--viz-4)", strong: "var(--butter)", icon: Warning }
          : { label: "Dentro do limite", color: "var(--viz-3)", strong: "var(--mint)", icon: Sparkle };

  const dailyBalance = useMemo(() => {
    const dim = daysInMonth(month);
    const txs = monthTransactions(data, month);
    // paga legada conta pela conta; confirmada, pelo lançamento.
    const launchedIds = new Set(data.transactions.map((t) => t.id));
    const launched = (billId: string) => {
      const key = recurringKey(billId, month);
      return launchedIds.has(recTxId(key)) || launchedIds.has(`rec-${key}`);
    };
    let balance = 0;
    const points: { day: number; balance: number }[] = [];
    for (let day = 1; day <= dim; day++) {
      const date = `${month}-${String(day).padStart(2, "0")}`;
      for (const t of txs.filter((x) => x.date === date)) {
        if (t.kind === "entrada") balance += t.amountCents;
        else if (countsAsExpense(t)) balance -= t.amountCents;
      }
      for (const b of bills.filter(
        (x) => x.dueDate === date && (!x.paid || !launched(x.billId)),
      )) {
        balance += b.direction === "entrada" ? b.amountCents : -b.amountCents;
      }
      points.push({ day, balance });
    }
    return points;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, month]);
  const maxAbs = Math.max(1, ...dailyBalance.map((p) => Math.abs(p.balance)));

  const vistaInicial = vista === "contas-cartoes" || vista === "graficos" || vista === "geral" ? vista : null;
  const [tab, setTab] = useState<FinTab>(vistaInicial ?? "geral");
  const goTab = (next: FinTab) => {
    if (next === "contas-cartoes") setViewMonth(currentMonth);
    setTab(next);
  };
  useEffect(() => { onVista?.(tab); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if ((vista === "geral" || vista === "contas-cartoes" || vista === "graficos") && vista !== tab) goTab(vista);
  }, [vista]); // eslint-disable-line react-hooks/exhaustive-deps
  const [txLimit, setTxLimit] = useState(10);
  const [txQuery, setTxQuery] = useState("");
  const [showTxSearch, setShowTxSearch] = useState(false);
  const [showBudgetForm, setShowBudgetForm] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [billName, setBillName] = useState("");
  const [billAmount, setBillAmount] = useState("");
  const [billDay, setBillDay] = useState("10");
  const [billKind, setBillKind] = useState<BillKind>("fixa");
  const [billDirection, setBillDirection] = useState<TxKind>("gasto");
  const [billInstallments, setBillInstallments] = useState("12");
  const [budgetInput, setBudgetInput] = useState<string | null>(null);
  const [billCardId, setBillCardId] = useState("");
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [cardName, setCardName] = useState("");
  const [cardClosing, setCardClosing] = useState("1");
  const [cardDue, setCardDue] = useState("10");
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [showBillForm, setShowBillForm] = useState(false);
  const [showCardForm, setShowCardForm] = useState(false);
  const [editingPending, setEditingPending] = useState<PendingRecurring | null>(null);
  const [snoozeKey, setSnoozeKey] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [manageSeed, setManageSeed] = useState(0);
  const handledOpenRef = useRef<string | null>(null);
  const openTx = openItemId ? data.transactions.find((t) => t.id === openItemId) : undefined;
  const openTargetKind = !openItemId
    ? null
    : data.bills.some((b) => b.id === openItemId)
      ? "bill"
      : data.cards.some((c) => c.id === openItemId)
        ? "card"
        : openTx
          ? "tx"
          : data.categoryBudgets.some((b) => b.id === openItemId)
            ? "budget"
            : null;
  const [maisMesSeed, setMaisMesSeed] = useState(0);
  useEffect(() => {
    if (!openItemId || !openTargetKind) {
      handledOpenRef.current = null;
      setHighlightId(null);
      return;
    }
    if (handledOpenRef.current === openItemId) return;
    handledOpenRef.current = openItemId;
    onConsumeItem?.(openItemId);
    if (openTargetKind === "tx" && openTx) {
      setTab("geral");
      setViewMonth(monthOf(openTx.date));
      setEditingTx(openTx);
      return;
    }
    if (openTargetKind === "budget") {
      setTab("geral");
      setMaisMesSeed((n) => n + 1);
      setTimeout(() => {
        document.getElementById("fin-mais-mes")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
      return;
    }
    setViewMonth(currentMonth);
    setTab("contas-cartoes");
    setHighlightId(openItemId);
    setManageSeed((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openItemId, openTargetKind]);
  useEffect(() => {
    if (!highlightId || tab !== "contas-cartoes") return;
    const timer = setTimeout(() => {
      const el = document.getElementById(`fin-item-${highlightId}`);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus({ preventScroll: true });
    }, 80);
    return () => clearTimeout(timer);
  }, [highlightId, tab, manageSeed]);
  const closing = monthClosing(data, month);
  const alerts = categoryAlerts(data, month);
  const categoryParts = spendingByCategory(data, month);
  const pending = pendingRecurring(data, today);
  const forecast = forecastBalance(data, today);
  const showForecast =
    isCurrentMonth &&
    (data.bills.some((b) => b.active) || budget > 0 || income > 0 || spent > 0);
  const pausedBills = data.bills.filter((b) => !b.active);
  const highlightedBill = highlightId
    ? data.bills.find((b) => b.id === highlightId)
    : undefined;
  const highlightedBillListed =
    highlightedBill != null &&
    (bills.some((b) => b.billId === highlightedBill.id) ||
      pausedBills.some((b) => b.id === highlightedBill.id));
  // confirmada já é lançamento: fora do fechamento pra não contar 2x.
  const txIds = new Set(data.transactions.map((t) => t.id));
  const alreadyLaunched = (billId: string, billMonth: string) => {
    const key = recurringKey(billId, billMonth);
    return txIds.has(recTxId(key)) || txIds.has(`rec-${key}`);
  };
  const launchedPaidCents = (list: MonthBill[], billMonth: string, direction: TxKind) =>
    list
      .filter((b) => b.paid && b.direction === direction && alreadyLaunched(b.billId, billMonth))
      .reduce((a, b) => a + b.amountCents, 0);
  // fatura: contas/parcelas + compras soltas no cartão.
  const invoiceOf = (cardId: string, invoiceMonth: string, monthBills: MonthBill[]) => {
    const launchedTxIds = new Set<string>();
    for (const b of monthBills) {
      const key = recurringKey(b.billId, invoiceMonth);
      launchedTxIds.add(recTxId(key));
      launchedTxIds.add(`rec-${key}`);
    }
    return cardInvoiceSummary({
      cardId,
      month: invoiceMonth,
      bills: monthBills.filter((b) => b.cardId === cardId && b.direction === "gasto"),
      transactions: data.transactions,
      launchedTxIds,
    });
  };
  const cardDueDate = (cardId: string, invoiceMonth: string) => {
    const card = data.cards.find((c) => c.id === cardId);
    if (!card) return null;
    const day = Math.min(card.dueDay, daysInMonth(invoiceMonth));
    return `${invoiceMonth}-${String(day).padStart(2, "0")}`;
  };
  const closingSpentCents = closing.spentCents - launchedPaidCents(bills, month, "gasto");

  const normTx = (v: string) => v.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const txsAll = [...monthTransactions(data, month)].sort(
    (a, b) => `${b.date}${b.createdAt}`.localeCompare(`${a.date}${a.createdAt}`),
  );
  const txs = txQuery.trim()
    ? txsAll.filter((t) => normTx(`${t.description} ${t.category} ${t.subcategory ?? ""}`).includes(normTx(txQuery.trim())))
    : txsAll;
  const yesterday = addDays(today, -1);
  const visibleTxs = txs.slice(0, txLimit);
  const txGroups: { date: string; items: typeof visibleTxs }[] = [];
  for (const t of visibleTxs) {
    const group = txGroups.find((g) => g.date === t.date);
    if (group) group.items.push(t);
    else txGroups.push({ date: t.date, items: [t] });
  }
  const dateLabel = (date: string) =>
    date === today ? "Hoje" : date === yesterday ? "Ontem" : shortDate(date);

  const unpaidGasto = gastoBills
    .filter((b) => !b.paid)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const nextDue = unpaidGasto[0];

  const confirmOccurrence = (
    key: string,
    dueDate: string,
    overrides?: {
      amountCents?: number;
      date?: string;
      description?: string;
      category?: string;
    },
  ) => (d: AppData) => {
    confirmRecurring(d, {
      key,
      txId: recTxId(key),
      paymentId: recPaymentId(key),
      createdAt: new Date().toISOString(),
      date: overrides?.date ?? (dueDate > today ? today : undefined),
      amountCents: overrides?.amountCents,
      description: overrides?.description,
      category: overrides?.category,
    });
  };

  const toggleBill = (b: MonthBill) => {
    const billMonth = monthOf(b.dueDate);
    const key = recurringKey(b.billId, billMonth);
    if (b.paid) {
      update((d) => {
        d.billPayments = d.billPayments.filter(
          (p) => !(p.billId === b.billId && p.month === billMonth),
        );
        d.transactions = d.transactions.filter(
          (t) => t.id !== recTxId(key) && t.id !== `rec-${key}`,
        );
      }, b.direction === "entrada" ? `Recebimento desfeito: ${b.name}` : `Pagamento desfeito: ${b.name}`);
      return;
    }
    update(
      confirmOccurrence(key, b.dueDate),
      b.direction === "entrada" ? `Recebido: ${b.name}` : `Pago: ${b.name}`,
    );
  };

  const confirmPending = (
    p: PendingRecurring,
    overrides?: {
      amountCents?: number;
      date?: string;
      description?: string;
      category?: string;
    },
  ) => {
    if (data.billPayments.some((x) => x.billId === p.billId && x.month === p.month)) return;
    update(
      confirmOccurrence(p.key, p.dueDate, overrides),
      p.direction === "entrada"
        ? `Recebido: ${p.name}`
        : `Pago: ${p.name}`,
    );
    setSnoozeKey(null);
  };

  const snoozePending = (p: PendingRecurring, days: number) => {
    const until = addDays(today, days);
    update(
      (d) => {
        snoozeRecurring(d, p.key, until);
      },
      days === 1
        ? `${p.name} adiado até amanhã`
        : `${p.name} adiado por ${days} dias`,
    );
    setSnoozeKey(null);
  };

  const setBillPaused = (billId: string, name: string, paused: boolean) =>
    update(
      (d) => {
        pauseBill(d, billId, paused);
      },
      paused ? `Conta pausada: ${name}` : `Conta reativada: ${name}`,
    );

  const deleteBill = (billId: string) =>
    update((d) => {
      d.bills = d.bills.filter((x) => x.id !== billId);
      d.billPayments = d.billPayments.filter((x) => x.billId !== billId);
    }, "Conta excluída");

  const focusForm = (id: string) => {
    setTimeout(() => {
      const form = document.getElementById(id);
      if (!form) return;
      form.scrollIntoView({ behavior: "smooth", block: "center" });
      form.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
    }, 60);
  };

  const startEditBill = (billId: string) => {
    const original = data.bills.find((x) => x.id === billId);
    if (!original) return;
    setEditingBillId(original.id);
    setBillName(original.name);
    setBillAmount((original.amountCents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    setBillDay(String(original.dueDay));
    setBillKind(original.kind ?? "fixa");
    setBillDirection(original.direction ?? "gasto");
    setBillInstallments(String(original.installmentsTotal ?? 12));
    setBillCardId(original.cardId ?? "");
    focusForm("fin-bill-form");
  };

  // compra solta já contou: quitar é só o pagamento da fatura.
  const payInvoice = (
    card: { id: string; name: string },
    invoiceMonth: string,
    items: MonthBill[],
    openPurchasesCents = 0,
  ) =>
    update((d) => {
      for (const item of items) {
        const key = recurringKey(item.billId, invoiceMonth);
        confirmRecurring(d, {
          key,
          txId: recTxId(key),
          paymentId: recPaymentId(key),
          createdAt: new Date().toISOString(),
          date: item.dueDate > today ? today : undefined,
        });
      }
      if (openPurchasesCents > 0) {
        d.transactions.push({
          id: uid(),
          kind: "gasto",
          description: `Pagamento de fatura ${card.name}`,
          category: "Outros",
          subcategory: "pagamento de fatura",
          amountCents: openPurchasesCents,
          date: today,
          createdAt: new Date().toISOString(),
          cardId: card.id,
        });
      }
    }, `Fatura paga: ${card.name}`);

  const horizon = addDays(today, 30);
  const obligations: Obligation[] = [];
  for (const scanMonth of [currentMonth, addMonths(currentMonth, 1), addMonths(currentMonth, 2)]) {
    const monthBills = billsInMonth(scanMonth).filter((b) => !b.paid);
    const cardItems = new Map<string, MonthBill[]>();
    for (const b of monthBills) {
      const card = b.cardId ? data.cards.find((c) => c.id === b.cardId) : undefined;
      if (card && b.direction === "gasto") {
        cardItems.set(card.id, [...(cardItems.get(card.id) ?? []), b]);
        continue;
      }
      if (b.dueDate > horizon) continue;
      const Icon = billIcon(b);
      obligations.push({
        id: `conta-${b.billId}-${scanMonth}`,
        dueDate: b.dueDate,
        amountCents: b.amountCents,
        direction: b.direction,
        title: b.name,
        detail:
          b.direction === "entrada"
            ? "entrada prevista"
            : b.kind === "parcela" && b.installment
              ? `parcela ${b.installment}/${b.installmentsTotal}`
              : b.kind === "assinatura"
                ? "assinatura"
                : "conta fixa",
        accent: b.direction === "entrada" ? "mint" : b.kind === "parcela" ? "peach" : b.kind === "assinatura" ? "lavender" : "butter",
        Icon,
        actionLabel: b.direction === "entrada" ? "Recebi" : "Paguei",
        onAction: () => toggleBill(b),
      });
    }
    for (const card of data.cards) {
      if (!cardItems.has(card.id)) cardItems.set(card.id, []);
    }
    for (const [cardId, items] of cardItems) {
      const card = data.cards.find((c) => c.id === cardId);
      if (!card) continue;
      const invoice = invoiceOf(cardId, scanMonth, billsInMonth(scanMonth));
      if (items.length === 0 && invoice.openPurchasesCents <= 0) continue;
      const dueDay = Math.min(card.dueDay, daysInMonth(scanMonth));
      const dueDate = `${scanMonth}-${String(dueDay).padStart(2, "0")}`;
      if (dueDate > horizon) continue;
      obligations.push({
        id: `fatura-${cardId}-${scanMonth}`,
        dueDate,
        amountCents:
          items.reduce((a, b) => a + b.amountCents, 0) + invoice.openPurchasesCents,
        direction: "gasto",
        title: `Fatura ${card.name}`,
        detail:
          items.length === 1 && invoice.openPurchasesCents <= 0
            ? items[0].name
            : invoice.openPurchasesCents > 0 && items.length === 0
              ? "compras já lançadas no cartão"
              : `${items.length} ${items.length === 1 ? "item" : "itens"} do cartão${invoice.openPurchasesCents > 0 ? " + compras lançadas" : ""}`,
        accent: "lavender",
        Icon: CreditCard,
        actionLabel: "Paguei",
        onAction: () => payInvoice(card, scanMonth, items, invoice.openPurchasesCents),
      });
    }
  }
  obligations.sort(
    (a, b) =>
      a.dueDate.localeCompare(b.dueDate) ||
      (a.direction === b.direction ? b.amountCents - a.amountCents : a.direction === "gasto" ? -1 : 1),
  );

  const obligationGroups: { id: string; label: string; items: Obligation[] }[] = [
    { id: "atrasados", label: "Atrasados", items: obligations.filter((o) => diffDays(today, o.dueDate) < 0) },
    { id: "hoje", label: "Hoje", items: obligations.filter((o) => diffDays(today, o.dueDate) === 0) },
    { id: "semana", label: "Próximos 7 dias", items: obligations.filter((o) => { const d = diffDays(today, o.dueDate); return d >= 1 && d <= 7; }) },
    { id: "depois", label: "Depois de 7 dias", items: obligations.filter((o) => diffDays(today, o.dueDate) > 7) },
  ].filter((g) => g.items.length > 0);

  const renderObligation = (o: Obligation) => {
    const overdue = o.dueDate < today;
    const ObligationIcon = o.Icon;
    return (
      <li key={o.id} className="flex min-h-11 flex-wrap items-center gap-2.5 py-2 text-sm">
        <span className="icon-chip text-[var(--ink)] opacity-75" aria-hidden>
          <ObligationIcon size={18} />
        </span>
        <span className="min-w-0 flex-1 basis-44">
          <span className="block break-words font-semibold">{o.title}</span>
          <span
            className="block break-words text-[13px] font-semibold"
            style={{ color: overdue ? "var(--rose)" : "var(--muted)" }}
          >
            {o.detail} · {relativeDue(today, o.dueDate, o.direction)}
          </span>
        </span>
        <span className={`shrink-0 whitespace-nowrap text-[17px] tracking-[0.015em] num tabular-nums ${o.direction === "entrada" ? "text-[var(--mint)]" : ""}`}>
          {o.direction === "entrada" ? "+" : ""}{brl(o.amountCents)}
        </span>
        <button className="btn min-h-11 shrink-0 px-3 text-xs" onClick={o.onAction} aria-label={`${o.actionLabel}: ${o.title}, ${brl(o.amountCents)}`}>
          {o.actionLabel}
        </button>
      </li>
    );
  };

  /* mês parcial compara até o mesmo dia do mês passado */
  const prevMonth = addMonths(month, -1);
  const topCategory = categoryParts[0];
  const prevBills = billsInMonth(prevMonth);
  const compareCutoffDay = isCurrentMonth
    ? Number(today.slice(8))
    : daysInMonth(month);
  const totalsUntil = (m: string, monthBills: MonthBill[]) => {
    const cutoff = `${m}-${String(Math.min(compareCutoffDay, daysInMonth(m))).padStart(2, "0")}`;
    const txs = monthTransactions(data, m).filter((t) => t.date <= cutoff);
    const legacy = (direction: TxKind) =>
      monthBills
        .filter(
          (b) =>
            b.paid &&
            b.direction === direction &&
            b.dueDate <= cutoff &&
            !alreadyLaunched(b.billId, m),
        )
        .reduce((a, b) => a + b.amountCents, 0);
    return {
      spentCents:
        txs.filter(countsAsExpense).reduce((a, t) => a + t.amountCents, 0) +
        legacy("gasto"),
      incomeCents:
        txs
          .filter((t) => t.kind === "entrada")
          .reduce((a, t) => a + t.amountCents, 0) + legacy("entrada"),
      byCategory: (() => {
        const map = new Map<string, number>();
        for (const t of txs) {
          if (!countsAsExpense(t)) continue;
          map.set(t.category, (map.get(t.category) ?? 0) + t.amountCents);
        }
        return [...map.entries()].map(([category, cents]) => ({ category, cents }));
      })(),
    };
  };
  const compareCurrent = totalsUntil(month, bills);
  const comparePrev = totalsUntil(prevMonth, prevBills);
  const prevHasData =
    monthTransactions(data, prevMonth).length > 0 ||
    prevBills.some((b) => b.paid);
  const prevSpentCents = prevHasData ? comparePrev.spentCents : null;
  const prevIncomeCents = prevHasData ? comparePrev.incomeCents : null;
  const trendRatio =
    prevSpentCents != null && prevSpentCents > 0
      ? (compareCurrent.spentCents - prevSpentCents) / prevSpentCents
      : null;
  const categoryMovers = [
    ...new Set([
      ...compareCurrent.byCategory.map((c) => c.category),
      ...comparePrev.byCategory.map((c) => c.category),
    ]),
  ]
    .map((category) => ({
      category,
      cents: compareCurrent.byCategory.find((c) => c.category === category)?.cents ?? 0,
      before: comparePrev.byCategory.find((c) => c.category === category)?.cents ?? 0,
    }))
    .map((c) => ({ ...c, diff: c.cents - c.before }))
    .filter((c) => c.diff !== 0)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  const biggestExpenses = [
    ...txsAll
      .filter(countsAsExpense)
      .map((t) => ({ id: `tx-${t.id}`, title: t.description, detail: t.category, date: t.date, cents: t.amountCents })),
    ...bills
      .filter(
        (b) =>
          b.paid && b.direction === "gasto" && !alreadyLaunched(b.billId, month),
      )
      .map((b) => ({
        id: `conta-${b.billId}`,
        title: b.name,
        detail: b.cardId ? `fatura ${data.cards.find((c) => c.id === b.cardId)?.name ?? "cartão"}` : "conta paga",
        date: b.dueDate,
        cents: b.amountCents,
      })),
  ].sort((a, b) => b.cents - a.cents);
  const biggestExpense = biggestExpenses[0];

  const alertsList = alerts.length > 0 && (
    <ul className="space-y-1.5" aria-label="Alertas de categoria">
      {alerts.map((a) => (
        <li key={a.category} className="flex items-start gap-2.5 py-1 text-sm font-semibold text-[var(--ink)]">
          <Warning size={20} aria-hidden className="mt-0.5 shrink-0 text-[var(--ink)] opacity-75" />
          <span>{a.text}</span>
        </li>
      ))}
    </ul>
  );

  const pendingSection = pending.length > 0 && (
    <section className="card" aria-label="Contas recorrentes pra confirmar">
      <SectionTitle icon={Repeat} accent="peach">Pra confirmar</SectionTitle>
      <p className="-mt-1 mb-1 text-sm font-semibold text-[var(--muted)]">
        Confirmar lança com o valor e a data daqui.
      </p>
      <ul className="divide-y divide-dashed divide-[var(--line)]">
        {pending.map((p) => {
          const PendingIcon = billIcon(p);
          const cardName = p.cardId
            ? data.cards.find((c) => c.id === p.cardId)?.name
            : null;
          return (
            <li key={p.key} className="py-2.5 text-sm">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="icon-chip text-[var(--ink)] opacity-75" aria-hidden>
                  <PendingIcon size={18} />
                </span>
                <span className="min-w-0 flex-1 basis-44">
                  <span className="block break-words font-semibold">{p.name}</span>
                  <span className="block text-[13px] font-semibold" style={{ color: p.dueDate < today ? "var(--rose)" : "var(--muted)" }}>
                    {[
                      p.installment != null
                        ? `parcela ${p.installment}${p.installmentsTotal != null ? `/${p.installmentsTotal}` : ""}`
                        : null,
                      p.direction === "entrada" ? "a receber" : null,
                      cardName ? `cartão ${cardName}` : null,
                      relativeDue(today, p.dueDate, p.direction),
                      p.category,
                    ].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className={`shrink-0 whitespace-nowrap text-base tracking-[0.015em] num tabular-nums ${p.direction === "entrada" ? "text-[var(--mint)]" : ""}`}>
                  {p.direction === "entrada" ? "+" : ""}{brl(p.amountCents)}
                </span>
                <button
                  type="button"
                  className="btn min-h-11 shrink-0 px-3 text-xs"
                  aria-label={`Confirmar ${p.name}, ${brl(p.amountCents)}`}
                  onClick={() => confirmPending(p)}
                >
                  Confirmar
                </button>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1 pl-0 sm:pl-10">
                <button
                  type="button"
                  className="btn-ghost min-h-11 px-3 text-xs"
                  aria-label={`Editar ${p.name} antes de confirmar`}
                  onClick={() => setEditingPending(p)}
                >
                  Editar
                </button>
                <button
                  type="button"
                  className="btn-ghost min-h-11 px-3 text-xs"
                  aria-label={`Adiar ${p.name}`}
                  aria-expanded={snoozeKey === p.key}
                  onClick={() => setSnoozeKey(snoozeKey === p.key ? null : p.key)}
                >
                  Adiar
                </button>
                <button
                  type="button"
                  className="btn-ghost min-h-11 px-3 text-xs"
                  aria-label={`Pausar conta ${p.name}`}
                  onClick={() => setBillPaused(p.billId, p.name, true)}
                >
                  Pausar conta
                </button>
                {snoozeKey === p.key && (
                  <span className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`Adiar ${p.name} até quando`}>
                    <span className="text-xs font-bold text-[var(--muted)]">até</span>
                    <button type="button" className="choice-chip min-h-11 px-3 text-sm" onClick={() => snoozePending(p, 1)}>
                      amanhã
                    </button>
                    <button type="button" className="choice-chip min-h-11 px-3 text-sm" onClick={() => snoozePending(p, 3)}>
                      em 3 dias
                    </button>
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );

  const forecastDaily =
    forecast.dailyAllowanceCents != null &&
    forecast.dailyAllowanceCents > 0 &&
    (!allowance.hasBasis || forecast.dailyAllowanceCents !== allowance.perDayCents)
      ? forecast.dailyAllowanceCents
      : null;
  const forecastOverdueCents = forecast.overdueBillsCents + forecast.overdueIncomeCents;
  const forecastCard = showForecast && (
    <section className="card" aria-label="Previsão do fim do mês">
      <p className="font-hand text-lg leading-snug">
        previsão de fechamento:{" "}
        <span
          className={`whitespace-nowrap text-lg leading-tight tracking-[0.015em] num tabular-nums ${forecast.projectedCents < 0 ? "text-[var(--rose)]" : ""}`}
        >
          <NumeroGirando valor={forecast.projectedCents} formatar={(n) => brl(Math.round(n))} />
        </span>
      </p>
      <p className="mt-1 text-[13px] tabular-nums text-[var(--muted)]">
        {forecast.incomePendingCents === 0 && forecast.billsPendingCents === 0 ? (
          <>nada pendente até o fim do mês</>
        ) : (
          <>
            {forecast.incomePendingCents > 0 && <>ainda entra {brl(forecast.incomePendingCents)}</>}
            {forecast.incomePendingCents > 0 && forecast.billsPendingCents > 0 && " · "}
            {forecast.billsPendingCents > 0 && <>ainda sai {brl(forecast.billsPendingCents)}</>}
            {forecastOverdueCents > 0 && (
              <> (com {brl(forecastOverdueCents)} vencido pra confirmar)</>
            )}
          </>
        )}
        {forecastDaily != null && (
          <>
            {" "}·{" "}
            <span className="whitespace-nowrap">pode gastar{" "}
              <span className="num text-[15px] tracking-[0.015em] text-[var(--ink)]">{brl(forecastDaily)}/dia</span>
            </span>{" "}
            nos {forecast.daysRemaining}{" "}
            {forecast.daysRemaining === 1 ? "dia que falta" : "dias que faltam"}
          </>
        )}
      </p>
    </section>
  );

  const highlightStyle = (id: string) =>
    id === highlightId
      ? { background: "var(--butter-soft)", boxShadow: "3px 3px 0 var(--butter)" }
      : undefined;

  const renderManagedBill = (bill: AppData["bills"][number]) => {
    const BillIcon = billIcon(bill);
    const cardName = bill.cardId
      ? data.cards.find((c) => c.id === bill.cardId)?.name
      : null;
    const meta = [
      !bill.active ? "pausada" : null,
      bill.kind === "assinatura" ? "assinatura" : null,
      bill.kind === "parcela" && bill.installmentsTotal != null
        ? `parcela · ${bill.installmentsTotal}x`
        : null,
      bill.direction === "entrada" ? "entrada" : null,
      cardName ? `cartão ${cardName}` : null,
      bill.id === highlightId ? "da busca" : null,
      `${bill.direction === "entrada" ? "cai" : "vence"} dia ${bill.dueDay}`,
    ].filter(Boolean).join(" · ");
    return (
      <li
        key={bill.id}
        id={`fin-item-${bill.id}`}
        tabIndex={-1}
        className="px-1 py-2.5"
        style={highlightStyle(bill.id)}
      >
        <div className="flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="icon-chip text-[var(--ink)] opacity-75" aria-hidden>
            <BillIcon size={20} />
          </span>
          <span className="min-w-0 flex-1 basis-48">
            <span className="block break-words font-semibold">{bill.name}</span>
            <span className="block text-[13px] font-semibold text-[var(--muted)]">{meta}</span>
          </span>
          <span className="whitespace-nowrap text-base tracking-[0.015em] num tabular-nums">{brl(bill.amountCents)}</span>
          {!bill.active && (
            <button
              type="button"
              className="btn min-h-11 shrink-0 px-3 text-xs"
              aria-label={`Reativar conta ${bill.name}`}
              onClick={() => setBillPaused(bill.id, bill.name, false)}
            >
              Reativar
            </button>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1 sm:pl-10">
          {bill.active && (
            <button
              type="button"
              className="btn-ghost min-h-11 px-3 text-xs"
              aria-label={`Pausar conta ${bill.name}`}
              onClick={() => setBillPaused(bill.id, bill.name, true)}
            >
              Pausar
            </button>
          )}
          <button
            type="button"
            className="btn-ghost min-h-11 px-3 text-xs"
            aria-label={`Editar ${bill.name}`}
            onClick={() => startEditBill(bill.id)}
          >
            Editar
          </button>
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-5 [&_.section-hand]:text-lg">
      <PageHeader
        title="Finanças"
        subtitle="Entradas, gastos e vencimentos do mês."
      />

      <div className="[&_[role=tablist]]:flex-nowrap [&_[role=tablist]]:overflow-x-auto [&_[role=tablist]]:px-0.5 [&_.subtab]:shrink-0 [&_.subtab]:whitespace-nowrap max-sm:[&_[role=tablist]]:gap-1 max-sm:[&_.subtab]:!px-2.5 max-sm:[&_.subtab]:!text-[15px]">
        <SubTabs
          tabs={FIN_TABS}
          value={tab}
          onChange={(id) => goTab(id as FinTab)}
          label="Seções de finanças"
        />
      </div>

      {tab === "geral" && (
      <section className="card" aria-label={`Resumo de ${monthName(month)}`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex max-w-full flex-wrap items-center gap-1">
            <button type="button"
              className="btn-ghost !h-10 !w-10 !min-h-11 !min-w-11 shrink-0 !p-0 !text-lg sm:!h-11 sm:!w-11 sm:!min-h-11 sm:!min-w-11"
              style={{ borderRadius: "12px 9px 13px 9px / 9px 13px 9px 12px" }}
              aria-label="Mês anterior"
              disabled={month <= monthFloor}
              onClick={() => { setViewMonth(addMonths(month, -1)); setTxLimit(10); }}>‹</button>
            <p className="num whitespace-nowrap text-[19px]">{monthTitle(month)}</p>
            <button type="button"
              className="btn-ghost !h-10 !w-10 !min-h-11 !min-w-11 shrink-0 !p-0 !text-lg sm:!h-11 sm:!w-11 sm:!min-h-11 sm:!min-w-11"
              style={{ borderRadius: "9px 12px 9px 13px / 12px 9px 13px 9px" }}
              aria-label="Mês seguinte"
              disabled={isCurrentMonth}
              onClick={() => { setViewMonth(addMonths(month, 1)); setTxLimit(10); }}>›</button>
            {!isCurrentMonth && (
              <button type="button" className="btn-ghost !min-h-11 shrink-0 whitespace-nowrap !px-2.5 !text-[13px] sm:!min-h-11" onClick={() => setViewMonth(currentMonth)}>voltar a este mês</button>
            )}
          </div>
          {thermometer && (() => {
            const ThermoIcon = thermometer.icon;
            return (
              <span
                className="animate-pop inline-flex items-center gap-1 text-[13px] font-bold"
                style={{ color: thermometer.strong }}
              >
                <ThermoIcon size={14} aria-hidden />
                orçamento {thermometer.label.toLowerCase()}
              </span>
            );
          })()}
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <p className="text-[13px] font-bold text-[var(--muted)]">{sobraLabel}</p>
            <p className={`whitespace-nowrap text-[clamp(28px,8vw,34px)] leading-tight tracking-[0.015em] num tabular-nums sm:text-[34px] ${sobra < 0 ? "text-[var(--rose)]" : ""}`}>
              <NumeroGirando valor={sobra} formatar={(n) => brl(Math.round(n))} />
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-bold text-[var(--muted)]">Gasto do mês</p>
            <p className={`whitespace-nowrap leading-tight tracking-[0.015em] num tabular-nums ${brl(spent).length > 13 ? "text-[clamp(20px,6vw,24px)] lg:text-[34px]" : "text-[clamp(24px,7vw,34px)] sm:text-[34px]"}`}><NumeroGirando valor={spent} formatar={(n) => brl(Math.round(n))} /></p>
            {budget > 0 && (
              <p className="mt-1 text-[13px] font-semibold text-[var(--muted)]">
                de {brl(budget)} de orçamento
              </p>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-bold text-[var(--muted)]">Contas vencendo</p>
            <p className={`whitespace-nowrap leading-tight tracking-[0.015em] num tabular-nums ${brl(billsUnpaid).length > 13 ? "text-[clamp(20px,6vw,24px)] lg:text-[34px]" : "text-[clamp(24px,7vw,34px)] sm:text-[34px]"}`}><NumeroGirando valor={billsUnpaid} formatar={(n) => brl(Math.round(n))} /></p>
            <p
              className="mt-1 text-[13px] font-semibold"
              style={{ color: nextDue && nextDue.dueDate < today ? "var(--rose)" : "var(--muted)" }}
            >
              {(() => {
                const openInvoice = data.cards
                  .map((card) => ({
                    card,
                    dueDate: cardDueDate(card.id, month),
                    openCents: invoiceOf(card.id, month, bills).openCents,
                  }))
                  .filter((x) => x.openCents > 0 && x.dueDate)
                  .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))[0];
                if (unpaidGasto.length === 0) {
                  return openInvoice
                    ? `fatura ${openInvoice.card.name} ${openInvoice.dueDate! < today ? "venceu" : "vence"} ${shortDate(openInvoice.dueDate!)}`
                    : "tudo pago";
                }
                const nextDate =
                  (nextDue.cardId ? cardDueDate(nextDue.cardId, month) : null) ??
                  nextDue.dueDate;
                return `${unpaidGasto.length} ${unpaidGasto.length === 1 ? "conta" : "contas"} · ${
                  nextDate < today ? "venceu" : "próxima"
                } ${shortDate(nextDate)}`;
              })()}
            </p>
          </div>
        </div>

        <div
          className="mt-4 h-3.5 w-full overflow-hidden border-[1.5px] border-[var(--pencil)] bg-[var(--surface)]"
          style={{ borderRadius: "225px 10px 255px 10px / 10px 255px 10px 225px" }}
          role="img"
          aria-label={categoryParts.length > 0
            ? `Gastos por categoria: ${categoryParts.map((c) => `${c.category} ${brl(c.cents)}`).join(", ")}`
            : "Nenhum gasto lançado neste mês"}
        >
          {spent > 0 && (
            <div
              className="flex h-full gap-0.5"
              style={{ width: `${budget > 0 ? Math.min(100, (spent / budget) * 100) : 100}%` }}
            >
              {categoryParts.map((c, i) => (
                <div
                  key={c.category}
                  style={{
                    width: `${(c.cents / spent) * 100}%`,
                    background: CHART_COLORS[i % CHART_COLORS.length],
                    opacity: 1,
                    borderRadius: "255px 5px 225px 5px / 5px 225px 5px 255px",
                  }}
                  title={`${c.category}: ${brl(c.cents)}`}
                />
              ))}
            </div>
          )}
        </div>

        {isCurrentMonth && (
        <p className="mt-4 border-t border-dashed border-[var(--pencil)] pt-4" role="status">
          {!allowance.hasBasis ? (
            <span className="font-hand text-xl leading-snug">
              Sem orçamento nem entrada, não dá pra calcular o gasto por dia.
            </span>
          ) : sobra > 0 ? (
            <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="marker shrink-0 whitespace-nowrap text-[32px] leading-tight tracking-[0.015em] num tabular-nums sm:text-[38px]">
                <NumeroGirando valor={allowance.perDayCents} formatar={(n) => brl(Math.round(n))} /><span className="text-lg">/dia</span>
              </span>
              <span className="font-hand text-xl leading-snug">
                <span className="whitespace-nowrap">pode gastar por dia</span>{" "}
                <span className="whitespace-nowrap">até o fim do mês</span>
              </span>
              <span className="basis-full text-[13px] font-semibold text-[var(--muted)] sm:basis-auto">
                ({allowance.daysRemaining}{" "}
                {allowance.daysRemaining === 1 ? "dia, contando hoje" : "dias, contando hoje"}. Contas a vencer já descontadas)
              </span>
            </span>
          ) : (
            <>
              <span className="text-[24px] font-bold leading-tight text-[var(--rose)] sm:text-[32px]">
                sem sobra pra gastar por dia
              </span>{" "}
              <span className="text-[13px] font-semibold text-[var(--muted)]">
                ({sobra < 0
                  ? `estourou em ${brl(-sobra)}`
                  : "zerou"}
                {" "}· {allowance.daysRemaining} dias contando hoje)
              </span>
            </>
          )}
        </p>)}
      </section>
      )}

      {tab === "geral" && (
        <div className="animate-rise space-y-5">
          <FinancasLancamento />
          {isCurrentMonth && pendingSection}

          <section className="card">
            <SectionTitle icon={Receipt} accent="butter" action={!showTxSearch && !txQuery ? (
              <button type="button" className="btn-ghost min-h-11 px-3 text-xs"
                aria-expanded={false} onClick={() => setShowTxSearch(true)}>
                Buscar
              </button>
            ) : undefined}>{isCurrentMonth ? "Lançamentos recentes" : `Lançamentos de ${monthName(month)}`}</SectionTitle>
            {(showTxSearch || txQuery) && (
            <div className="flex items-end gap-2">
              <label className="min-w-0 flex-1 text-sm font-bold">Buscar nos lançamentos
                <input className="input mt-1" type="text" inputMode="search" enterKeyHint="search"
                  autoComplete="off" placeholder="mercado, salário"
                  autoFocus={showTxSearch}
                  value={txQuery} onChange={(e) => { setTxQuery(e.target.value); setTxLimit(10); }} />
              </label>
              <button type="button" className="btn-ghost min-h-11 shrink-0 px-3 text-xs"
                aria-expanded={true}
                onClick={() => { setTxQuery(""); setTxLimit(10); setShowTxSearch(false); }}>
                Fechar busca
              </button>
            </div>
            )}
            {txQuery.trim() && (
              <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px] tabular-nums text-[var(--muted)]" role="status">
                {txs.length === 1 ? "1 lançamento" : `${txs.length} lançamentos`} com “{txQuery.trim()}” neste mês
                <button type="button" className="btn-ghost min-h-11 px-3 text-xs"
                  onClick={() => { setTxQuery(""); setTxLimit(10); setShowTxSearch(false); }}>
                  Limpar busca
                </button>
              </p>
            )}
            {txs.length === 0 ? (
              <Empty icon={Receipt} accent="butter" text={txQuery ? "Nada encontrado neste mês." : "Nenhum lançamento neste mês."} actionLabel={txQuery ? "Limpar busca" : "Lançar"} onAction={() => { if (txQuery) { setTxQuery(""); setTxLimit(10); setShowTxSearch(false); return; } document.getElementById("financas-lancar")?.scrollIntoView({ behavior: "smooth", block: "center" }); document.getElementById("financas-valor")?.focus(); }} />
            ) : (
              <>
                {txGroups.map((group) => (
                  <div key={group.date} className="mt-4 first:mt-2">
                    <h3 className="num mb-1 text-base">{dateLabel(group.date)}</h3>
                    <ul className="divide-y divide-dashed divide-[var(--line)]">
                      {group.items.map((t) => (
                        <li key={t.id}>
                          <button onClick={() => setEditingTx(t)} aria-label={`Editar lançamento ${t.description}`} className="flex min-h-11 w-full items-center gap-2.5 py-2 text-left text-sm">
                          <span className="icon-chip text-[var(--ink)] opacity-75" aria-hidden>
                            <CategoryIcon category={t.category} subcategory={t.subcategory} description={t.description} size={18} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block break-words font-semibold">{t.description}</span>
                            <span className="block text-[13px] font-semibold text-[var(--muted)]">
                              {t.category}
                              {t.subcategory ? ` · ${displayFinanceTerm(t.subcategory).toLowerCase()}` : ""}
                              {isCardInvoicePayment(t) ? " · não conta como gasto" : ""}
                              {t.cardId && data.cards.find((c) => c.id === t.cardId)
                                ? ` · cartão ${data.cards.find((c) => c.id === t.cardId)!.name}`
                                : ""}
                            </span>
                          </span>
                          <span className={`shrink-0 whitespace-nowrap text-[17px] tracking-[0.015em] num tabular-nums ${t.kind === "entrada" ? "text-[var(--mint)]" : "text-[var(--rose)]"}`}>
                            {t.kind === "entrada" ? "+" : "−"}{brl(t.amountCents)}
                          </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                {txs.length > visibleTxs.length && (
                  <button className="btn-ghost mt-3 min-h-11 w-full justify-center text-sm"
                    onClick={() => setTxLimit((n) => n + 20)}>
                    Mostrar mais ({visibleTxs.length} de {txs.length})
                  </button>
                )}
              </>
            )}
          </section>

          <div id="fin-mais-mes">
          <Collapsible key={`mais-mes-${maisMesSeed}`} defaultOpen={maisMesSeed > 0} title="Mais do mês" hint="previsão, vencimentos, categorias e orçamento">
          {forecastCard}
          {obligations.length > 0 && (
            <section className="card">
              <SectionTitle icon={Clock} accent="peach">Próximos vencimentos</SectionTitle>
              <ul className="divide-y divide-dashed divide-[var(--line)]">
                {obligations.slice(0, 6).map(renderObligation)}
              </ul>
              <button
                className="btn-ghost mt-3 min-h-11 w-full justify-center text-sm"
                onClick={() => goTab("contas-cartoes")}
              >
                Ver tudo em Contas e cartões ({obligations.length} nos próximos 30 dias)
              </button>
            </section>
          )}

          <section className="card">
            <SectionTitle icon={ChartPie} accent="pink">Gastos por categoria</SectionTitle>
            <CategoryDonut data={data} month={month} heading={false} legendLimit={5} />
          </section>

          <section className="card">
            <SectionTitle icon={Target} accent="butter">Orçamento do mês</SectionTitle>
            {budget > 0 ? (
              <div>
                <div className="mb-1 flex flex-wrap justify-between gap-2 text-sm tabular-nums">
                  <span>
                    {brl(committed)} comprometidos de {brl(budget)}
                  </span>
                  <span className="font-semibold text-[var(--muted)]">
                    {Math.round((committed / budget) * 100)}% do teto
                  </span>
                </div>
                <ProgressBar label="Orçamento do mês comprometido" ratio={committed / budget} color={thermometer?.color} />
              </div>
            ) : (
              <p className="text-sm font-semibold text-[var(--muted)]">
                Sem orçamento definido. Sobra do mês: {brl(sobra)}.
              </p>
            )}
            {budget > 0 && !showBudgetForm ? (
              <button type="button" className="btn-ghost mt-3 min-h-11 w-full justify-center text-sm"
                aria-expanded={false} onClick={() => setShowBudgetForm(true)}>
                Alterar orçamento
              </button>
            ) : (
            <form
              className="mt-4 flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const cents = parseMoneyToCents(budgetInput ?? "");
                if (cents != null) {
                  update((d) => (d.settings.monthlyBudgetCents = cents),
                    cents > 0 ? "Orçamento do mês salvo" : "Orçamento removido");
                  setBudgetInput(null);
                  setShowBudgetForm(false);
                }
              }}
            >
              <MoneyInput
                label="Orçamento mensal"
                className="min-w-0 flex-1 basis-40"
                placeholder="3.000,00"
                value={budgetInput ?? (budget > 0 ? (budget / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "")}
                onChange={setBudgetInput}
              />
              <button className="btn min-h-11 shrink-0" type="submit">
                {budget > 0 ? "Alterar" : "Definir"}
              </button>
              {budget > 0 && (
                <button type="button" className="btn-ghost min-h-11 shrink-0 px-3 text-xs"
                  aria-expanded={true}
                  onClick={() => { setBudgetInput(null); setShowBudgetForm(false); }}>
                  Fechar
                </button>
              )}
            </form>
            )}
            <p className="mt-2 text-xs font-semibold text-[var(--muted)]">{sobraExplain}</p>
            {alertsList && <div className="mt-4">{alertsList}</div>}
          </section>

          <FinancasExtras section="orcamento" month={month} />

          {(data.settings.financeRules ?? []).length > 0 && (
            <section className="card" aria-label="Regras aprendidas">
              <SectionTitle icon={Sparkle} accent="butter">Regras de categoria</SectionTitle>
              <p className="mb-1 text-sm font-semibold text-[var(--muted)]">
                Suas correções viram regra nos próximos lançamentos.
              </p>
              <ul className="divide-y divide-dashed divide-[var(--pencil)]">
                {(data.settings.financeRules ?? []).map((rule) => (
                  <li key={rule.term} className="flex min-h-11 items-center gap-2 py-1 text-sm font-semibold">
                    <span className="min-w-0 flex-1 break-words">
                      “{rule.term}” → {rule.category ?? "sem categoria"}{rule.kind ? ` · ${rule.kind === "entrada" ? "entrada" : "saída"}` : ""}
                    </span>
                    <button type="button" className="btn-ghost min-h-11 shrink-0 px-3 text-sm"
                      aria-label={`Apagar regra aprendida ${rule.term}`}
                      onClick={() => update((d) => {
                        d.settings.financeRules = (d.settings.financeRules ?? []).filter((r) => r.term !== rule.term);
                      }, "Regra apagada")}>
                      Apagar
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          </Collapsible>
          </div>
        </div>
      )}

      {tab === "contas-cartoes" && (
        <div className="animate-rise space-y-5">
          {pendingSection}
          <section className="card">
            <SectionTitle icon={Clock} accent="peach">Próximos 30 dias</SectionTitle>
            <p className="-mt-1 mb-3 text-sm font-semibold text-[var(--muted)]">
              Contas e faturas por vencimento.
            </p>
            {obligations.length === 0 ? (
              <Empty
                icon={Clock}
                accent="peach"
                text="Nada vencendo nos próximos 30 dias."
                actionLabel="Gerenciar contas e cartões"
                onAction={() => {
                  setManageSeed((n) => n + 1);
                  setTimeout(() => {
                    document.getElementById("fin-gerenciar")
                      ?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }, 80);
                }}
              />
            ) : (
              obligationGroups.map((group) => {
                const aPagar = group.items.filter((o) => o.direction === "gasto").reduce((a, o) => a + o.amountCents, 0);
                const aReceber = group.items.filter((o) => o.direction === "entrada").reduce((a, o) => a + o.amountCents, 0);
                return (
                  <div key={group.id} className="mt-4 first:mt-0">
                    <h3 className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                      <span
                        className="section-hand !text-base"
                        style={{ color: group.id === "atrasados" ? "var(--rose)" : "var(--ink)" }}
                      >
                        {group.label}
                      </span>
                      <span className="text-[13px] tabular-nums text-[var(--muted)]">
                        {aPagar > 0 && <>a pagar {brl(aPagar)}</>}
                        {aPagar > 0 && aReceber > 0 && " · "}
                        {aReceber > 0 && <>a receber {brl(aReceber)}</>}
                      </span>
                    </h3>
                    <ul className="divide-y divide-dashed divide-[var(--line)]">
                      {group.items.map(renderObligation)}
                    </ul>
                  </div>
                );
              })
            )}
            <p className="mt-2 text-xs font-semibold text-[var(--muted)]">
              “Paguei” na fatura quita todos os itens do cartão. Pagar ou
              receber também lança. Desfazer remove pagamento e lançamento.
            </p>
          </section>

          <div id="fin-gerenciar">
          <Collapsible
            key={`gerenciar-${manageSeed}`}
            defaultOpen={manageSeed > 0}
            title="Gerenciar contas e cartões"
            hint="criar e editar contas fixas, assinaturas, parcelas e cartões"
          >
          <section className="card">
            <SectionTitle icon={Receipt} accent="butter">Contas, assinaturas e parcelas</SectionTitle>
            {bills.length === 0 && pausedBills.length === 0 && !highlightedBill ? (
              <Empty icon={Receipt} accent="butter" text="Nenhuma conta fixa cadastrada." />
            ) : (
              <>
              {highlightedBill && !highlightedBillListed && (
                <ul className="divide-y divide-dashed divide-[var(--line)]">{renderManagedBill(highlightedBill)}</ul>
              )}
              {bills.length > 0 && (
              <ul className="divide-y divide-dashed divide-[var(--line)]">
                {bills.map((b) => {
                  const BillIcon = billIcon(b);
                  const overdue = !b.paid && b.dueDate < today;
                  return (
                  <li
                    key={b.billId}
                    id={`fin-item-${b.billId}`}
                    tabIndex={-1}
                    className="px-1 py-2.5"
                    style={highlightStyle(b.billId)}
                  >
                    <div className="flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="icon-chip text-[var(--ink)] opacity-75" aria-hidden>
                      <BillIcon size={20} />
                    </span>
                    <span className="min-w-0 flex-1 basis-48">
                      <span className={`block break-words font-semibold ${b.paid ? "line-through text-[var(--muted)]" : ""}`}>{b.name}</span>
                      <span
                        className="block text-[13px] font-semibold"
                        style={{ color: overdue ? "var(--rose)" : "var(--muted)" }}
                      >
                        {[
                          b.kind === "parcela" && b.installment
                            ? `parcela ${b.installment}/${b.installmentsTotal}`
                            : null,
                          b.kind === "assinatura" ? "assinatura" : null,
                          b.direction === "entrada" ? "entrada" : null,
                          b.cardId
                            ? `cartão ${data.cards.find((c) => c.id === b.cardId)?.name ?? "cartão"}`
                            : null,
                          b.billId === highlightId ? "da busca" : null,
                          `${b.direction === "entrada" ? "cai" : "vence"} ${shortDate(b.dueDate)}`,
                        ].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="whitespace-nowrap text-base tracking-[0.015em] num tabular-nums">{brl(b.amountCents)}</span>
                    <button
                      className={b.paid ? "btn-ghost min-h-11 shrink-0 px-3 text-xs" : "btn min-h-11 shrink-0 px-3 text-xs"}
                      aria-label={`${b.paid ? "Desfazer" : b.direction === "entrada" ? "Recebi" : "Paguei"}: ${b.name}, ${brl(b.amountCents)}`}
                      onClick={() => toggleBill(b)}
                    >
                      {b.paid ? "Desfazer" : b.direction === "entrada" ? "Recebi" : "Paguei"}
                    </button>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1 sm:pl-10">
                      <button
                        type="button"
                        className="btn-ghost min-h-11 px-3 text-xs"
                        aria-label={`Pausar conta ${b.name}`}
                        onClick={() => setBillPaused(b.billId, b.name, true)}
                      >
                        Pausar
                      </button>
                      <button
                        type="button"
                        className="btn-ghost min-h-11 px-3 text-xs"
                        aria-label={`Editar ${b.name}`}
                        onClick={() => startEditBill(b.billId)}
                      >
                        Editar
                      </button>
                    </div>
                  </li>
                  );
                })}
              </ul>
              )}
              {pausedBills.length > 0 && (
                <div className="mt-4">
                  <h3 className="section-hand mb-1 !text-base">Pausadas</h3>
                  <p className="mb-2 text-xs font-semibold text-[var(--muted)]">
                    Conta pausada não vence nem entra na previsão.
                  </p>
                  <ul className="divide-y divide-dashed divide-[var(--line)]">{pausedBills.map(renderManagedBill)}</ul>
                </div>
              )}
              </>
            )}
            <p className="mt-3 text-[13px] tabular-nums text-[var(--muted)]">
              Total do mês em contas/assinaturas/parcelas: {brl(billsTotal)} · ainda a vencer: {brl(billsUnpaid)}
            </p>
            {!showBillForm && !editingBillId ? (
              <button
                type="button"
                className="btn-ghost mt-3 min-h-11 w-full justify-center text-sm"
                aria-expanded={false}
                onClick={() => { setShowBillForm(true); focusForm("fin-bill-form"); }}
              >
                Adicionar conta
              </button>
            ) : (
            <form
              id="fin-bill-form"
              className="mt-4 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4"
              onSubmit={(e) => {
                e.preventDefault();
                const cents = parseMoneyToCents(billAmount);
                const day = Math.max(1, Math.min(31, Number(billDay) || 1));
                if (!billName.trim() || !cents) return;
                if (editingBillId) {
                  update((d) => {
                    const x = d.bills.find((y) => y.id === editingBillId);
                    if (!x) return;
                    x.name = billName.trim();
                    x.category = keptBillCategory(x.category, billDirection)
                      ?? inferCategoryFromDescription(billName, billDirection)?.category
                      ?? defaultCategoryForKind(billDirection);
                    x.amountCents = cents;
                    x.dueDay = day;
                    // virar parcela conta a 1ª neste mês, senão já nasce vencida.
                    if (billKind === "parcela" && x.kind !== "parcela") {
                      x.startMonth = currentMonth;
                    }
                    x.kind = billKind;
                    x.direction = billDirection;
                    x.installmentsTotal =
                      billKind === "parcela"
                        ? Math.max(1, Number(billInstallments) || 1)
                        : null;
                    x.cardId = billDirection === "gasto" ? billCardId || null : null;
                  }, "Conta salva");
                  setEditingBillId(null);
                  setBillName("");
                  setBillAmount("");
                  setShowBillForm(false);
                  return;
                }
                update((d) => {
                  d.bills.push({
                    id: uid(),
                    name: billName.trim(),
                    category: inferCategoryFromDescription(billName, billDirection)?.category ?? defaultCategoryForKind(billDirection),
                    amountCents: cents,
                    dueDay: day,
                    active: true,
                    createdAt: new Date().toISOString(),
                    kind: billKind,
                    direction: billDirection,
                    startMonth: currentMonth,
                    installmentsTotal:
                      billKind === "parcela"
                        ? Math.max(1, Number(billInstallments) || 1)
                        : null,
                    cardId: billDirection === "gasto" ? billCardId || null : null,
                  });
                }, billKind === "parcela" ? "Parcela adicionada" : "Conta adicionada");
                setBillName("");
                setBillAmount("");
                setShowBillForm(false);
              }}
            >
              <Field label="Nome da conta" className="sm:col-span-2">
                <input className="input" placeholder="Aluguel, Netflix" value={billName} onChange={(e) => setBillName(e.target.value)} required />
              </Field>
              <MoneyInput label="Valor mensal" placeholder="0,00" value={billAmount} onChange={setBillAmount} required />
              <Field label="Dia do vencimento (1–31)">
                <input className="input" type="number" inputMode="numeric" min={1} max={31} value={billDay} onChange={(e) => setBillDay(e.target.value)} required />
              </Field>
              <div>
                <span className="field-label">Tipo de conta</span>
                <NotebookSelect label="Tipo de conta" value={billKind}
                  onChange={(v) => setBillKind(v as BillKind)}
                  options={[
                    { value: "fixa", label: "Conta fixa (todo mês)" },
                    { value: "assinatura", label: "Assinatura (todo mês)" },
                    { value: "parcela", label: "Parcela de cartão" },
                  ]} />
              </div>
              <div>
                <span className="field-label">É gasto ou entrada?</span>
                <NotebookSelect label="É gasto ou entrada?" value={billDirection}
                  onChange={(v) => setBillDirection(v as TxKind)}
                  options={[
                    { value: "gasto", label: "Gasto (a pagar)" },
                    { value: "entrada", label: "Entrada (a receber)" },
                  ]} />
              </div>
              {billKind === "parcela" && (
                <Field label="Número de parcelas">
                  <input className="input" type="number" inputMode="numeric" min={1} max={60} value={billInstallments} onChange={(e) => setBillInstallments(e.target.value)} required />
                </Field>
              )}
              {data.cards.length > 0 && (
                <div>
                  <span className="field-label">Cartão de crédito</span>
                  <NotebookSelect label="Cartão de crédito" value={billCardId}
                    onChange={setBillCardId}
                    options={[
                      { value: "", label: "Sem cartão" },
                      ...data.cards.map((c) => ({ value: c.id, label: c.name })),
                    ]} />
                </div>
              )}
              <button className="btn min-h-11 justify-center sm:col-span-2 lg:col-span-4" type="submit">
                {editingBillId ? "Salvar alterações" : "Adicionar conta"}
              </button>
              <button
                className="btn-ghost min-h-11 justify-center lg:col-span-2"
                type="button"
                aria-expanded={true}
                onClick={() => { setEditingBillId(null); setBillName(""); setBillAmount(""); setShowBillForm(false); }}
              >
                {editingBillId ? "Cancelar edição" : "Fechar"}
              </button>
              {editingBillId && (
                <button className="btn-danger min-h-11 justify-center lg:col-span-2" type="button"
                  onClick={() => { const id = editingBillId; setEditingBillId(null); setShowBillForm(false); deleteBill(id); }}>
                  Excluir conta
                </button>
              )}
            </form>
            )}
            {editingBillId && (
              <p className="field-hint">As alterações valem pros próximos vencimentos.</p>
            )}
          </section>

          <section className="card">
            <SectionTitle icon={CreditCard} accent="lavender">Cartões de crédito</SectionTitle>
            {data.cards.length === 0 ? (
              <Empty icon={CreditCard} accent="lavender" text="Nenhum cartão cadastrado." />
            ) : (
              <ul className="divide-y divide-dashed divide-[var(--line)]">
                {data.cards.map((card) => {
                  const invoiceSummary = invoiceOf(card.id, month, bills);
                  const invoice = invoiceSummary.totalCents;
                  const unpaid = invoiceSummary.openCents;
                  return (
                    <li
                      key={card.id}
                      id={`fin-item-${card.id}`}
                      tabIndex={-1}
                      className="px-1 py-3"
                      style={card.id === highlightId
                        ? { background: "var(--butter-soft)", boxShadow: "3px 3px 0 var(--butter)" }
                        : undefined}
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="icon-chip text-[var(--ink)] opacity-75" aria-hidden>
                          <CreditCard size={20} />
                        </span>
                        <span className="min-w-0 flex-1 basis-40">
                          <span className="section-hand block break-words">{card.name}</span>
                          <span className="block text-[13px] font-semibold text-[var(--muted)]">
                            {card.id === highlightId ? "da busca · " : ""}
                            fecha dia {card.closingDay} · vence dia {card.dueDay}
                          </span>
                        </span>
                        <span className="whitespace-nowrap text-base tabular-nums">Fatura do mês: {brl(invoice)}</span>
                        <button
                          className="btn-ghost min-h-11 px-3 text-xs"
                          aria-label={`Editar cartão ${card.name}`}
                          onClick={() => {
                            setEditingCardId(card.id);
                            setCardName(card.name);
                            setCardClosing(String(card.closingDay));
                            setCardDue(String(card.dueDay));
                            focusForm("fin-card-form");
                          }}
                        >
                          Editar
                        </button>
                      </div>
                      <p className="mt-1.5 text-[13px] tabular-nums text-[var(--muted)]">
                        {invoiceSummary.itemCount === 0
                          ? "Nada neste cartão neste mês."
                          : `${invoiceSummary.itemCount} ${invoiceSummary.itemCount === 1 ? "item" : "itens"} neste mês · ${unpaid > 0 ? `ainda a pagar ${brl(unpaid)}` : "tudo pago"}`}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
            {!showCardForm && !editingCardId ? (
              <button
                type="button"
                className="btn-ghost mt-3 min-h-11 w-full justify-center text-sm"
                aria-expanded={false}
                onClick={() => { setShowCardForm(true); focusForm("fin-card-form"); }}
              >
                Adicionar cartão
              </button>
            ) : (
            <form
              id="fin-card-form"
              className="mt-4 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!cardName.trim()) return;
                if (editingCardId) {
                  update((d) => {
                    const x = d.cards.find((y) => y.id === editingCardId);
                    if (!x) return;
                    x.name = cardName.trim();
                    x.closingDay = Math.max(1, Math.min(31, Number(cardClosing) || 1));
                    x.dueDay = Math.max(1, Math.min(31, Number(cardDue) || 10));
                  }, "Cartão salvo");
                  setEditingCardId(null);
                  setCardName("");
                  setShowCardForm(false);
                  return;
                }
                update((d) => {
                  d.cards.push({
                    id: uid(),
                    name: cardName.trim(),
                    closingDay: Math.max(1, Math.min(31, Number(cardClosing) || 1)),
                    dueDay: Math.max(1, Math.min(31, Number(cardDue) || 10)),
                    createdAt: new Date().toISOString(),
                  });
                }, "Cartão adicionado");
                setCardName("");
                setShowCardForm(false);
              }}
            >
              <Field label="Nome do cartão" className="sm:col-span-2">
                <input className="input" placeholder="Nubank" value={cardName} onChange={(e) => setCardName(e.target.value)} required />
              </Field>
              <Field label="Dia de fechamento (1–31)">
                <input className="input" type="number" inputMode="numeric" min={1} max={31} value={cardClosing} onChange={(e) => setCardClosing(e.target.value)} required />
              </Field>
              <Field label="Dia de vencimento (1–31)">
                <input className="input" type="number" inputMode="numeric" min={1} max={31} value={cardDue} onChange={(e) => setCardDue(e.target.value)} required />
              </Field>
              <button className="btn min-h-11 justify-center sm:col-span-2 lg:col-span-4" type="submit">
                {editingCardId ? "Salvar alterações" : "Adicionar cartão"}
              </button>
              <button
                className="btn-ghost min-h-11 justify-center lg:col-span-2"
                type="button"
                aria-expanded={true}
                onClick={() => { setEditingCardId(null); setCardName(""); setShowCardForm(false); }}
              >
                {editingCardId ? "Cancelar edição" : "Fechar"}
              </button>
              {editingCardId && (
                <button className="btn-danger min-h-11 justify-center lg:col-span-2" type="button"
                  onClick={() => { const id = editingCardId; setEditingCardId(null); setShowCardForm(false);
                    update((d) => { d.cards = d.cards.filter((x) => x.id !== id);
                      for (const b of d.bills) if (b.cardId === id) b.cardId = null;
                      for (const t of d.transactions) if (t.cardId === id) t.cardId = null; },
                      "Cartão excluído (parcelas mantidas, sem cartão)"); }}>
                  Excluir cartão
                </button>
              )}
            </form>
            )}
            {editingCardId && (
              <p className="field-hint">Ao salvar, a data da fatura muda junto.</p>
            )}
          </section>

          </Collapsible>
          </div>
        </div>
      )}

      {tab === "graficos" && (
        <div className="animate-rise space-y-5">
          {!isCurrentMonth && (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-hand text-lg leading-snug">
                vendo {monthTitle(month).toLowerCase()}
              </span>
              <button type="button" className="btn-ghost min-h-11 px-3 text-xs"
                onClick={() => setViewMonth(currentMonth)}>
                voltar a este mês
              </button>
            </p>
          )}
          <section className="card">
            <SectionTitle icon={ChartPie} accent="pink">Gastos por categoria</SectionTitle>
            {topCategory && spent > 0 ? (
              <p className="text-sm tabular-nums">
                {topCategory.category}: {brl(topCategory.cents)} ({pctText(topCategory.cents / spent)} dos
                gastos de {monthName(month)}).
              </p>
            ) : (
              <p className="text-sm font-semibold text-[var(--muted)]">
                Nenhum gasto lançado neste mês.
              </p>
            )}
            <CategoryDonut data={data} month={month} heading={false} />
          </section>

          <section className="card">
            <SectionTitle icon={ChartBar} accent="butter">
              Comparado ao mês passado
            </SectionTitle>
            {prevHasData ? (
              <>
                <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1">
                  <DeltaNote label="Gastos" currentCents={compareCurrent.spentCents} previousCents={prevSpentCents} goodWhenDown />
                  <DeltaNote label="Entradas" currentCents={compareCurrent.incomeCents} previousCents={prevIncomeCents} goodWhenDown={false} />
                </div>
                {trendRatio != null && prevSpentCents != null ? (
                  <p className="text-sm tabular-nums text-[var(--muted)]">
                    Gastos{isCurrentMonth ? ` até dia ${compareCutoffDay}` : ""}: {brl(compareCurrent.spentCents)}. Em {monthName(prevMonth)}{isCurrentMonth ? ` até dia ${compareCutoffDay}` : ""}: {brl(prevSpentCents)}.
                  </p>
                ) : (
                  <p className="text-sm font-semibold text-[var(--muted)]">
                    Sem gastos em {monthName(prevMonth)} para comparar o total.
                  </p>
                )}
                {comparePrev.byCategory.length > 0 && categoryMovers.length > 0 && (
                  <>
                    <h3 className="section-hand mb-1 mt-5 !text-base">Maiores mudanças por categoria</h3>
                    <ul className="divide-y divide-dashed divide-[var(--line)] text-sm">
                      {categoryMovers.slice(0, 4).map((c) => (
                        <li key={c.category} className="flex min-h-11 flex-wrap items-center gap-2 py-1.5">
                          <span className="min-w-0 flex-1 basis-32 break-words font-semibold">{c.category}</span>
                          <span className=" tabular-nums text-[var(--muted)]">
                            {c.before > 0 ? `antes ${brl(c.before)} · agora ` : "novo neste mês · "}{c.cents > 0 ? brl(c.cents) : "nada neste mês"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p className="mt-2 text-xs font-semibold text-[var(--muted)]">
                  {isCurrentMonth
                    ? `Mesmo período dos dois meses: até dia ${compareCutoffDay}, pra comparar igual.`
                    : `Lançamentos e contas pagas de ${monthName(month)}, comparados a ${monthName(prevMonth)}.`}
                </p>
              </>
            ) : (
              <p className="text-sm font-semibold text-[var(--muted)]">
                Sem dados em {monthName(prevMonth)} pra comparar.
              </p>
            )}
            <SixMonthsChart data={data} month={month} />
          </section>

          <section className="card">
            <SectionTitle icon={Receipt} accent="butter">Maior gasto</SectionTitle>
            {biggestExpense ? (
              <>
                {closingSpentCents > 0 && (
                  <p className="text-sm tabular-nums text-[var(--muted)]">
                    Isso é {pctText(biggestExpense.cents / closingSpentCents)} dos gastos do mês.
                  </p>
                )}
                {biggestExpenses.length > 1 && (
                  <ul className="mt-3 divide-y divide-dashed divide-[var(--line)] text-sm">
                    {biggestExpenses.slice(0, 3).map((g, i) => (
                      <li key={g.id} className="flex min-h-11 items-center gap-2.5 py-1.5">
                        <span className="w-6 shrink-0 text-base tracking-[0.015em] num tabular-nums text-[var(--muted)]">{i + 1}º</span>
                        <span className="min-w-0 flex-1">
                          <span className="block break-words font-semibold">{g.title}</span>
                          <span className="block text-xs font-semibold text-[var(--muted)]">{g.detail} · {shortDate(g.date)}</span>
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-[17px] tracking-[0.015em] num tabular-nums">{brl(g.cents)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-xs font-semibold text-[var(--muted)]">
                  Contas a vencer não entram nessa lista.
                </p>
              </>
            ) : (
              <p className="text-sm font-semibold text-[var(--muted)]">
                Nenhum gasto neste mês.
              </p>
            )}
          </section>

            <section className="card">
              <h3 className="section-hand mb-2 flex items-center gap-2">
                <span className="icon-chip text-[var(--ink)] opacity-75" aria-hidden>
                  <CalendarDots size={20} />
                </span>
                Acumulado dia a dia
              </h3>
              {txsAll.length === 0 && bills.length === 0 ? (
                <p className="text-sm text-[var(--muted)]">Nenhum lançamento nem conta neste mês.</p>
              ) : (
              <>
              <p className="sr-only">
                {`Acumulado do mês: ${isCurrentMonth ? `hoje ${brl(dailyBalance[Number(today.slice(8)) - 1]?.balance ?? 0)}; os dias depois de hoje são previsão com as contas a vencer, fechando em ${brl(dailyBalance[dailyBalance.length - 1]?.balance ?? 0)} se nada mudar` : `fechou em ${brl(dailyBalance[dailyBalance.length - 1]?.balance ?? 0)}`}.`}
              </p>
              {isCurrentMonth && (
                <p className="mb-2 text-[13px] font-semibold text-[var(--muted)]">
                  Até hoje é o que aconteceu; depois de hoje, previsão com as contas a vencer.
                </p>
              )}
              <div className="item item-dashed flex h-28 items-end gap-[3px] p-3" aria-hidden="true">
                {dailyBalance.map((p) => {
                  const future = isCurrentMonth && p.day > Number(today.slice(8));
                  return (
                  <div
                    key={p.day}
                    title={`Dia ${p.day}${future ? " (previsto)" : ""}: ${brl(p.balance)}`}
                    className="min-w-0 flex-1 border border-[var(--pencil)]"
                    style={{
                      height: `${Math.max(4, (Math.abs(p.balance) / maxAbs) * 100)}%`,
                      background: p.balance < 0 ? "var(--viz-7)" : "var(--viz-3)",
                      backgroundImage: future
                        ? "repeating-linear-gradient(-45deg, rgb(255 255 255 / 0.55) 0 4px, transparent 4px 8px)"
                        : undefined,
                      opacity: future ? 0.35 : isCurrentMonth && p.day === Number(today.slice(8)) ? 0.9 : 0.55,
                      borderRadius: "225px 8px 4px 4px / 10px 255px 4px 4px",
                    }}
                  />
                  );
                })}
              </div>
              <div className="mt-1.5 flex justify-between text-[13px] tabular-nums text-[var(--muted)]" aria-hidden="true">
                <span>dia 1</span>
                <span>{isCurrentMonth
                  ? `hoje: ${brl(dailyBalance[Number(today.slice(8)) - 1]?.balance ?? 0)} · previsto no fim: ${brl(dailyBalance[dailyBalance.length - 1]?.balance ?? 0)}`
                  : `fim do mês: ${brl(dailyBalance[dailyBalance.length - 1]?.balance ?? 0)}`}</span>
                <span>dia {dailyBalance.length}</span>
              </div>
              </>
              )}
            </section>
        </div>
      )}
      {editingTx && (
        <TxEditSheet tx={editingTx} onClose={() => setEditingTx(null)} />
      )}
      {editingPending && (
        <PendingEditSheet
          pending={editingPending}
          onClose={() => setEditingPending(null)}
          onConfirm={(overrides) => {
            confirmPending(editingPending, overrides);
            setEditingPending(null);
          }}
        />
      )}
    </div>
  );
}

function CategoryDonut({
  data,
  month,
  heading = true,
  legendLimit,
}: {
  data: Parameters<typeof spendingByCategory>[0];
  month: string;
  heading?: boolean;
  legendLimit?: number;
}) {
  const parts = groupSpendingByCategory(spendingByCategory(data, month), legendLimit ?? 5);
  const total = parts.reduce((a, p) => a + p.cents, 0);
  const donutHeading = heading && (
    <h3 className="section-hand mb-2 flex items-center gap-2">
      <span className="icon-chip text-[var(--ink)] opacity-75" aria-hidden>
        <ChartPie size={20} />
      </span>
      Gastos por categoria
    </h3>
  );
  if (total <= 0) {
    return (
      <div className={heading ? "mt-5" : ""}>
        {donutHeading}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <svg viewBox="0 0 110 110" className="h-32 w-32 shrink-0" aria-hidden="true">
            <circle cx="55" cy="55" r="42" fill="none" stroke="var(--surface)" strokeWidth="10" />
            <circle
              cx="55" cy="55" r="42" fill="none"
              stroke="var(--pencil)" strokeWidth="2" strokeDasharray="4 7" strokeLinecap="round"
            />
          </svg>
          <p className="min-w-44 flex-1 text-sm font-semibold text-[var(--muted)]">
            Nenhum gasto lançado neste mês.
          </p>
        </div>
      </div>
    );
  }
  const r = 42;
  const circumference = 2 * Math.PI * r;
  let offset = 0;
  const label = parts
    .map((p) => `${p.category}: ${brl(p.cents)} (${Math.round((p.cents / total) * 100)}%)`)
    .join("; ");
  const legendParts = parts;
  return (
    <div className={heading ? "mt-5" : ""}>
      {donutHeading}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 110 110" className="h-32 w-32 -rotate-90" aria-hidden="true">
          <circle cx="55" cy="55" r={r} fill="none" stroke="var(--surface)" strokeWidth="10" />
          {parts.map((p, i) => {
            const frac = p.cents / total;
            const dash = `${frac * circumference} ${circumference}`;
            const el = (
              <circle
                key={p.category}
                cx="55"
                cy="55"
                r={r}
                fill="none"
                stroke={CHART_COLORS[i % CHART_COLORS.length]}
                strokeWidth="10"
                strokeLinecap="round"
                opacity="0.72"
                strokeDasharray={dash}
                strokeDashoffset={-offset * circumference}
              >
                <title>{`${p.category}: ${brl(p.cents)}`}</title>
              </circle>
            );
            offset += frac;
            return el;
          })}
          <circle cx="55" cy="55" r={r + 6} fill="none" stroke="var(--pencil)" strokeWidth="1.5" strokeDasharray="3 6" strokeLinecap="round" />
          <circle cx="55" cy="55" r={r - 6} fill="none" stroke="var(--pencil)" strokeWidth="1.5" strokeDasharray="3 6" strokeLinecap="round" />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-1 text-center" aria-hidden>
          <span className={`whitespace-nowrap tracking-[0.015em] num tabular-nums leading-tight ${brl(total).length > 13 ? "text-[13px]" : "text-base"}`}>{brl(total)}</span>
        </div>
        </div>
        <p className="sr-only">Gastos por categoria: {label}.</p>
        <ul className="min-w-0 flex-1 basis-52 space-y-1 text-sm" aria-hidden="true">
          {legendParts.map((p, i) => (
            <li key={p.category} className="flex min-h-8 items-center gap-2 py-0.5">
              <span className="inline-block h-3 w-3 shrink-0 border border-[var(--pencil)]" style={{ background: CHART_COLORS[i % CHART_COLORS.length], opacity: 1, borderRadius: "225px 6px 255px 6px / 6px 255px 6px 225px" }} aria-hidden />
              <span className="min-w-0 flex-1 break-words font-semibold">{p.category}</span>
              <span className="whitespace-nowrap text-[17px] tracking-[0.015em] num tabular-nums">{brl(p.cents)}</span>
              <span className="w-10 text-right text-[17px] tracking-[0.015em] num tabular-nums text-[var(--muted)]">{Math.round((p.cents / total) * 100)}%</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function SixMonthsChart({ data, month }: { data: Parameters<typeof monthSpentCents>[0]; month: string }) {
  const months = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5));
  const launchedIds = new Set(data.transactions.map((t) => t.id));
  const legacyPaid = (m: string, direction: TxKind) =>
    billsForMonth(data, m)
      .filter((b) => {
        if (!b.paid || b.direction !== direction) return false;
        const bill = data.bills.find((x) => x.id === b.billId);
        if (!bill || !billExistsInMonth(bill, m)) return false;
        const key = recurringKey(b.billId, m);
        return !launchedIds.has(recTxId(key)) && !launchedIds.has(`rec-${key}`);
      })
      .reduce((a, b) => a + b.amountCents, 0);
  const rows = months.map((m) => ({
    month: m,
    income: monthIncomeCents(data, m) + legacyPaid(m, "entrada"),
    spent: monthSpentCents(data, m) + legacyPaid(m, "gasto"),
  }));
  const max = Math.max(1, ...rows.flatMap((r) => [r.income, r.spent]));
  const hasData = rows.some((r) => r.income > 0 || r.spent > 0);
  return (
    <div className="mt-5">
      <h3 className="section-hand mb-2 flex items-center gap-2">
        <span className="icon-chip text-[var(--ink)] opacity-75" aria-hidden>
          <ChartBar size={20} />
        </span>
        Entradas e gastos · últimos 6 meses
      </h3>
      {!hasData ? (
        <p className="text-sm text-[var(--muted)]">Sem entradas nem gastos nos últimos 6 meses.</p>
      ) : (
        <>
          <p className="sr-only">
            {`Evolução de 6 meses: ${rows.map((r) => `${monthName(r.month)}${r.month === monthOf(todayStr()) ? " (em andamento)" : ""}: entradas do mês ${brl(r.income)}, gastos do mês ${brl(r.spent)}`).join("; ")}.`}
          </p>
          <div
            className="item item-dashed flex h-36 items-end gap-2 p-3"
            aria-hidden="true"
          >
            {rows.map((r) => (
              // altura em px: % aninhada não resolvia e nascia vazio.
              <div key={r.month} className="flex h-full flex-1 items-end justify-center gap-1">
                <div
                  className="w-3.5 border-[1.5px] border-[var(--pencil)] sm:w-4"
                  style={{ height: `${Math.max(3, Math.round((r.income / max) * 112))}px`, background: "var(--viz-3)", opacity: 1, borderRadius: "225px 10px 4px 4px / 12px 255px 4px 4px" }}
                  title={`${monthName(r.month)} · entradas ${brl(r.income)}`}
                />
                <div
                  className="w-3.5 border-[1.5px] border-[var(--pencil)] sm:w-4"
                  style={{ height: `${Math.max(3, Math.round((r.spent / max) * 112))}px`, background: "var(--viz-7)", opacity: 1, borderRadius: "255px 10px 4px 4px / 10px 225px 4px 4px" }}
                  title={`${monthName(r.month)} · gastos ${brl(r.spent)}`}
                />
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex gap-2 text-center text-[13px] text-[var(--muted)]" aria-hidden="true">
            {rows.map((r) => (
              <span key={r.month} className="flex-1">
                {monthName(r.month).split(" de ")[0].slice(0, 3)}
              </span>
            ))}
          </div>
          <p className="mt-1 text-xs text-[var(--muted)]">
            <span className="mr-1.5 inline-block h-3 w-3 border border-[var(--pencil)] align-[-2px]" style={{ background: "var(--viz-3)", opacity: 1, borderRadius: "225px 6px 255px 6px / 6px 255px 6px 225px" }} aria-hidden />entradas
            <span className="ml-3 mr-1.5 inline-block h-3 w-3 border border-[var(--pencil)] align-[-2px]" style={{ background: "var(--viz-7)", opacity: 1, borderRadius: "255px 6px 225px 6px / 6px 225px 6px 255px" }} aria-hidden />gastos
            {month === monthOf(todayStr()) && " · mês atual ainda em andamento"}
          </p>
        </>
      )}
    </div>
  );
}

function PendingEditSheet({
  pending,
  onClose,
  onConfirm,
}: {
  pending: PendingRecurring;
  onClose: () => void;
  onConfirm: (overrides: {
    amountCents: number;
    date: string;
    description: string;
    category: string;
  }) => void;
}) {
  const defaultDescription =
    pending.installment != null && pending.installmentsTotal != null
      ? `${pending.name} (${pending.installment}/${pending.installmentsTotal})`
      : pending.name;
  const [description, setDescription] = useState(defaultDescription);
  const [amount, setAmount] = useState(
    (pending.amountCents / 100).toFixed(2).replace(".", ","),
  );
  const [category, setCategory] = useState(pending.category);
  const [date, setDate] = useState(pending.dueDate);
  const categoryOptions = categoriesForKind(pending.direction).map((c) => ({
    id: c as string,
    label: c as string,
    icon: <CategoryIcon category={c} size={16} />,
  }));
  if (!categoryOptions.some((o) => o.id === pending.category)) {
    categoryOptions.unshift({
      id: pending.category,
      label: pending.category,
      icon: <CategoryIcon category={pending.category} size={16} />,
    });
  }
  return (
    <Sheet
      title="Editar antes de confirmar"
      subtitle={`${pending.name} · ${pending.direction === "entrada" ? "caiu" : "venceu"} ${shortDate(pending.dueDate)}`}
      onClose={onClose}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const cents = parseMoneyToCents(amount);
          if (!description.trim() || !cents || !date) return;
          onConfirm({
            amountCents: cents,
            date,
            description: description.trim(),
            category,
          });
        }}
      >
        <Field label="Descrição">
          <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} required />
        </Field>
        <div className="grid items-end gap-2 sm:grid-cols-2">
          <MoneyInput label="Valor" value={amount} onChange={setAmount} required />
          <DateField label="Data" value={date} onChange={setDate} required max={todayStr()} shortcut="ontem" />
        </div>
        <div>
          <span className="field-label">Categoria</span>
          <ChoiceChips
            label="Categoria"
            options={categoryOptions}
            value={category}
            onChange={setCategory}
          />
        </div>
        <p className="text-xs font-semibold text-[var(--muted)]">
          Vale só desta vez. A conta não muda.
        </p>
        <div className="sticky bottom-0 flex gap-2 bg-[var(--card)] pb-1 pt-3">
          <button className="btn-ghost min-h-11 shrink-0 justify-center" type="button" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn min-h-11 min-w-0 flex-1 justify-center" type="submit">
            Confirmar e lançar
          </button>
        </div>
      </form>
    </Sheet>
  );
}

function TxEditSheet({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const { data, update } = useData();
  const [kind, setKind] = useState<TxKind>(tx.kind);
  const [description, setDescription] = useState(tx.description);
  const [amount, setAmount] = useState((tx.amountCents / 100).toFixed(2).replace(".", ","));
  const [category, setCategory] = useState(tx.category);
  const [subcategory, setSubcategory] = useState(tx.subcategory ?? "");
  const [date, setDate] = useState(tx.date);
  const [cardId, setCardId] = useState(
    tx.cardId && data.cards.some((c) => c.id === tx.cardId) ? tx.cardId : "",
  );
  // categoria antiga aparece marcada, não some dos chips.
  const categoryOptions = categoriesForKind(kind).map((c) => ({
    id: c as string, label: c as string,
    icon: <CategoryIcon category={c} size={16} />,
  }));
  if (!categoryOptions.some((o) => o.id === category)) {
    categoryOptions.unshift({
      id: category, label: category,
      icon: <CategoryIcon category={category} size={16} />,
    });
  }
  return (
    <Sheet title="Editar lançamento" subtitle={`Lançamento de ${shortDate(tx.date)}`} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const cents = parseMoneyToCents(amount);
          if (!description.trim() || !cents || !date) return;
          update((d) => {
            const x = d.transactions.find((y) => y.id === tx.id);
            if (x) Object.assign(x, {
              kind, description: description.trim(), category, amountCents: cents, date,
              cardId: kind === "gasto" && cardId ? cardId : null,
              subcategory: subcategory || null,
            });
            if (category !== tx.category || kind !== tx.kind) {
              d.settings.financeRules = learnFinanceCorrection(
                d.settings.financeRules ?? [], description.trim(), { category, kind },
              );
            }
          }, "Lançamento salvo");
          onClose();
        }}
      >
        <div>
          <span className="field-label">Tipo</span>
          <ChoiceChips
            label="Tipo"
            options={[
              { id: "gasto", label: "Gasto" },
              { id: "entrada", label: "Entrada" },
            ]}
            value={kind}
            onChange={(k) => {
              setKind(k);
              if (!(categoriesForKind(k) as readonly string[]).includes(category)) {
                setCategory(defaultCategoryForKind(k));
                // subcategoria era da categoria antiga, não viaja junto
                setSubcategory("");
              }
            }}
          />
        </div>
        <Field label="Descrição">
          <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} required />
        </Field>
        <div className="grid items-end gap-2 sm:grid-cols-2">
          <MoneyInput label="Valor" value={amount} onChange={setAmount} required />
          <DateField label="Data" value={date} onChange={setDate} required max={todayStr()} shortcut="ontem" />
        </div>
        <div>
          <span className="field-label">Categoria</span>
          <ChoiceChips
            label="Categoria"
            options={categoryOptions}
            value={category}
            onChange={(c) => { setCategory(c); setSubcategory(""); }}
          />
        </div>
        {subcategoriesForCategory(category).length > 0 && (
          <div>
            <span className="field-label">Subcategoria</span>
            <NotebookSelect label="Subcategoria" value={subcategory}
              onChange={setSubcategory}
              options={[
                { value: "", label: "Sem subcategoria" },
                ...subcategoriesForCategory(category).map((s) => ({ value: s, label: displayFinanceTerm(s) })),
              ]} />
          </div>
        )}
        {kind === "gasto" && data.cards.length > 0 && (
          <div>
            <span className="field-label">Conta / cartão (opcional)</span>
            <NotebookSelect label="Conta ou cartão usado" value={cardId}
              onChange={setCardId}
              options={[
                { value: "", label: "Conta / dinheiro" },
                ...data.cards.map((c) => ({ value: c.id, label: `Cartão ${c.name}` })),
              ]} />
          </div>
        )}
        <div className="sticky bottom-0 flex gap-2 bg-[var(--card)] pb-1 pt-3">
          <button className="btn-ghost min-h-11 shrink-0 justify-center" type="button" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn min-h-11 min-w-0 flex-1 justify-center" type="submit">
            Salvar alterações
          </button>
        </div>
      </form>
      <div className="mt-4 flex justify-end border-t border-dashed border-[var(--line)] pt-3">
      <button
        type="button"
        className="btn-danger min-h-11 px-3 text-xs"
        onClick={() => {
          update((d) => {
            d.transactions = d.transactions.filter((x) => x.id !== tx.id);
          }, "Lançamento excluído");
          onClose();
        }}
      >
        Excluir
      </button>
      </div>
    </Sheet>
  );
}
