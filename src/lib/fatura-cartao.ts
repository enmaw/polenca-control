import type { Transaction } from "./types";

// pagar fatura não entra de novo: compra já contou no dia
const UTILIDADE = /\b(celular|vivo|claro|tim|oi|internet|fibra|luz|energia|agua|gas|telefone)\b/;
const BANCO = /\b(nubank|roxinho|itau|bradesco|santander|banco do brasil|bb|caixa|inter|c6|picpay|mercado pago|pagbank|neon|next|original|safra|btg|xp|will bank|pan|bv|porto bank)\b/;

function limpo(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export function isCardInvoicePayment(
  tx: Pick<Transaction, "kind" | "description" | "subcategory">,
): boolean {
  if (tx.kind !== "gasto") return false;
  if (tx.subcategory === "pagamento de fatura") return true;
  const d = limpo(tx.description);
  if (!/\bfatura\b/.test(d) || UTILIDADE.test(d)) return false;
  return (
    /\b(pagamento|paguei|pagar)\b/.test(d) ||
    /\b(cartao|credito)\b/.test(d) ||
    BANCO.test(d) ||
    /^fatura\b/.test(d.trim())
  );
}

export function countsAsExpense(tx: Transaction): boolean {
  return tx.kind === "gasto" && !isCardInvoicePayment(tx);
}

export interface CardInvoiceSummary {
  totalCents: number;
  openCents: number;
  openPurchasesCents: number;
  itemCount: number;
}

/** lançamento da confirmação não entra de novo, senão parcela conta 2x */
export function cardInvoiceSummary(input: {
  cardId: string;
  month: string;
  bills: { amountCents: number; paid: boolean }[];
  transactions: Transaction[];
  launchedTxIds: ReadonlySet<string>;
}): CardInvoiceSummary {
  const { cardId, month, bills, transactions, launchedTxIds } = input;
  const inMonth = (t: Transaction) =>
    t.cardId === cardId && t.date.startsWith(`${month}-`);
  const purchases = transactions.filter(
    (t) => inMonth(t) && countsAsExpense(t) && !launchedTxIds.has(t.id),
  );
  const payments = transactions.filter(
    (t) => inMonth(t) && isCardInvoicePayment(t),
  );
  const purchasesCents = purchases.reduce((a, t) => a + t.amountCents, 0);
  const paymentsCents = payments.reduce((a, t) => a + t.amountCents, 0);
  const openPurchasesCents = Math.max(0, purchasesCents - paymentsCents);
  const billsCents = bills.reduce((a, b) => a + b.amountCents, 0);
  const unpaidBillsCents = bills
    .filter((b) => !b.paid)
    .reduce((a, b) => a + b.amountCents, 0);
  return {
    totalCents: billsCents + purchasesCents,
    openCents: unpaidBillsCents + openPurchasesCents,
    openPurchasesCents,
    itemCount: bills.length + purchases.length,
  };
}
