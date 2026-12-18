import { brl, daysInMonth, parseMoneyToCents } from "./dates";
import type { ParsedFinance } from "./finance-parser";
import {
  categoriesForKind,
  defaultCategoryForKind,
  migrateCategory,
} from "./finance-categories";
import { uid, type AppData, type Transaction, type TxKind } from "./types";

export interface ManualEntryInput {
  kind: TxKind;
  amount: string;
  description: string;
  category: string;
  date: string;
  cardId?: string | null;
  subcategory?: string | null;
}

export type ManualEntryResult =
  | { ok: true; transaction: Transaction; summary: string }
  | { ok: false; error: string };

export function buildManualTransaction(
  input: ManualEntryInput,
  now: Date = new Date(),
): ManualEntryResult {
  const cents = parseMoneyToCents(input.amount);
  if (cents == null || cents <= 0) {
    return { ok: false, error: "Informe um valor maior que zero, ex.: 45,90." };
  }
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.date);
  if (!dateMatch || Number(dateMatch[2]) < 1 || Number(dateMatch[2]) > 12
      || Number(dateMatch[3]) < 1
      || Number(dateMatch[3]) > daysInMonth(input.date.slice(0, 7))) {
    return { ok: false, error: "Informe a data do lançamento." };
  }
  const migrated = migrateCategory(input.category, input.kind, input.description);
  const category = (categoriesForKind(input.kind) as readonly string[]).includes(migrated)
    ? migrated
    : defaultCategoryForKind(input.kind);
  const description = input.description.trim() || category;
  const transaction: Transaction = {
    id: uid(),
    kind: input.kind,
    description,
    category,
    amountCents: cents,
    date: input.date,
    createdAt: now.toISOString(),
    cardId: input.kind === "gasto" ? (input.cardId ?? null) : null,
    subcategory: input.subcategory ?? null,
  };
  return {
    ok: true,
    transaction,
    summary: `${input.kind === "entrada" ? "Entrada" : "Saída"}: ${brl(cents)} · ${description} (${category})`,
  };
}

export function applyManualEntry(
  draft: AppData,
  input: ManualEntryInput,
  now: Date = new Date(),
): ManualEntryResult {
  const result = buildManualTransaction(input, now);
  if (result.ok) draft.transactions.push(result.transaction);
  return result;
}

// ambíguo ("pix 50") começa sem tipo: não pré-marca Saída
// nem deixa confirmar até escolher
export function initialPreviewKind(item: ParsedFinance): TxKind | null {
  return item.ambiguousKind ? null : item.kind;
}

export function canConfirmPreviews(
  previews: readonly { kind: TxKind | null }[],
): boolean {
  return previews.length > 0 && previews.every((p) => p.kind !== null);
}

export type PreviewRepetition = "once" | "monthly" | "installments";

export interface FinancePreview {
  /** null = tipo ambíguo ainda não escolhido (confirmar desabilitado). */
  kind: TxKind | null;
  description: string;
  amount: string;
  category: string;
  subcategory: string | null;
  date: string;
  cardId: string;
  repetition: PreviewRepetition;
  installmentsCount: number;
  installmentsEach: string;
}

const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

export function blankPreview(today: string): FinancePreview {
  return {
    kind: "gasto",
    description: "",
    amount: "",
    category: defaultCategoryForKind("gasto"),
    subcategory: null,
    date: today,
    cardId: "",
    repetition: "once",
    installmentsCount: 2,
    installmentsEach: "",
  };
}

export function previewFromParsed(
  item: ParsedFinance,
  cards: readonly { id: string; name: string }[],
): FinancePreview {
  const card = item.cardName
    ? cards.find((c) => c.name.toLowerCase() === item.cardName!.toLowerCase())
    : undefined;
  return {
    kind: initialPreviewKind(item),
    description: item.description,
    amount: centsToInput(item.amountCents),
    category: item.category,
    subcategory: item.subcategory,
    date: item.date,
    cardId: card?.id ?? "",
    repetition: item.installments
      ? "installments"
      : item.recurring === "mensal"
        ? "monthly"
        : "once",
    installmentsCount: item.installments?.count ?? 2,
    installmentsEach: item.installments ? centsToInput(item.installments.eachCents) : "",
  };
}

export function isPreviewReady(preview: FinancePreview): boolean {
  if (preview.kind === null) return false;
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(preview.date);
  if (!dateMatch || Number(dateMatch[2]) < 1 || Number(dateMatch[2]) > 12
      || Number(dateMatch[3]) < 1
      || Number(dateMatch[3]) > daysInMonth(preview.date.slice(0, 7))) {
    return false;
  }
  if (preview.repetition === "installments") {
    const each = parseMoneyToCents(preview.installmentsEach);
    return preview.installmentsCount >= 2 && each != null && each > 0;
  }
  const cents = parseMoneyToCents(preview.amount);
  return cents != null && cents > 0;
}

function byRecency(txs: Transaction[]): Transaction[] {
  return [...txs].sort(
    (a, b) => `${b.date}${b.createdAt}`.localeCompare(`${a.date}${a.createdAt}`),
  );
}

export function recentCategories(txs: Transaction[], kind: TxKind): string[] {
  const allowed = categoriesForKind(kind) as readonly string[];
  const seen: string[] = [];
  for (const t of byRecency(txs)) {
    if (t.kind !== kind) continue;
    const category = migrateCategory(t.category, kind, t.description);
    if (allowed.includes(category) && !seen.includes(category)) seen.push(category);
  }
  return [...seen, ...allowed.filter((c) => !seen.includes(c))];
}

export interface RecentDescription {
  description: string;
  category: string;
  amountCents: number;
  cardId: string | null;
  subcategory: string | null;
}

export function recentDescriptions(
  txs: Transaction[], kind: TxKind, limit = 4,
): RecentDescription[] {
  const seen = new Set<string>();
  const out: RecentDescription[] = [];
  for (const t of byRecency(txs)) {
    if (t.kind !== kind) continue;
    const key = t.description.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      description: t.description,
      category: migrateCategory(t.category, kind, t.description),
      amountCents: t.amountCents,
      cardId: t.cardId ?? null,
      subcategory: t.subcategory ?? null,
    });
    if (out.length >= limit) break;
  }
  return out;
}
