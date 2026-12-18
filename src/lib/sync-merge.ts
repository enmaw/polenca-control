import type { AppData, Reading, Settings } from "./types";

// edição local nunca é sobrescrita pela carga remota

export type CollectionKey =
  | "tasks" | "habits" | "habitLogs" | "events" | "transactions" | "bills"
  | "billPayments" | "checkins" | "goals" | "water" | "weeklyNotes"
  | "focusLogs" | "cards" | "projects" | "notes" | "subjects" | "studyItems"
  | "studyTopics" | "certificates" | "debts" | "categoryBudgets";

export const COLLECTION_KEYS: CollectionKey[] = [
  "tasks", "habits", "habitLogs", "events", "transactions", "bills",
  "billPayments", "checkins", "goals", "water", "weeklyNotes", "focusLogs",
  "cards", "projects", "notes", "subjects", "studyItems", "studyTopics",
  "certificates", "debts", "categoryBudgets",
];

type Item = Record<string, unknown> & { id: string };

const itemsOf = (data: AppData, key: CollectionKey): Item[] =>
  (data[key] as unknown as Item[]) ?? [];

const clone = <T>(value: T): T =>
  value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);

// igualdade sem ordem de chaves: sem isso tudo parecia editado e
// exclusão ressuscitava (array mantém ordem, é ordenado de verdade)
function stable(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(",")}}`;
}

export const sameValue = (a: unknown, b: unknown): boolean => stable(a) === stable(b);

export function sameData(a: AppData, b: AppData): boolean {
  const sorted = (data: AppData): AppData => {
    const copy = { ...data };
    for (const key of COLLECTION_KEYS) {
      (copy[key] as unknown as Item[]) = [...itemsOf(data, key)].sort((x, y) =>
        x.id < y.id ? -1 : x.id > y.id ? 1 : 0,
      );
    }
    return copy;
  };
  return stable(sorted(a)) === stable(sorted(b));
}

// mesmo registro criado em 2 aparelhos: adota o id remoto,
// senão o upsert estoura o unique
const NATURAL_KEY: Partial<Record<CollectionKey, (item: Item) => string>> = {
  checkins: (i) => String(i.date),
  habitLogs: (i) => `${i.habitId}|${i.date}`,
  billPayments: (i) => `${i.billId}|${i.month}`,
  water: (i) => String(i.date),
  weeklyNotes: (i) => String(i.weekStart),
  categoryBudgets: (i) => String(i.category),
};

const UPDATED_AT_WINS = new Set<CollectionKey>(["notes", "projects"]);

const isEmptyValue = (value: unknown): boolean =>
  value === null ||
  value === "" ||
  (Array.isArray(value) && value.length === 0) ||
  (typeof value === "object" && value !== null && Object.keys(value).length === 0);

function mergeFields(
  key: CollectionKey,
  base: Item | undefined,
  local: Item,
  remote: Item,
): Item {
  const result: Item = { id: remote.id };
  const fields = new Set([
    ...Object.keys(base ?? {}),
    ...Object.keys(local),
    ...Object.keys(remote),
  ]);
  fields.delete("id");
  const localTime = Date.parse(String(local.updatedAt ?? ""));
  const remoteTime = Date.parse(String(remote.updatedAt ?? ""));
  for (const field of fields) {
    // campo vindo de JSON do banco/cache nunca mexe no protótipo
    if (field === "__proto__" || field === "constructor" || field === "prototype") continue;
    const bv = base?.[field];
    const lv = local[field];
    const rv = remote[field];
    let winner: unknown;
    if (sameValue(lv, rv)) winner = lv;
    else if (sameValue(lv, bv)) winner = rv;
    else if (sameValue(rv, bv)) winner = lv;
    else if (bv === undefined && isEmptyValue(lv) && !isEmptyValue(rv)) winner = rv;
    else if (bv === undefined && isEmptyValue(rv) && !isEmptyValue(lv)) winner = lv;
    /* criado dos dois lados sem base: campo vazio é padrão, não
       edição — o preenchido do outro lado sobrevive */
    else if (
      UPDATED_AT_WINS.has(key) &&
      Number.isFinite(localTime) &&
      Number.isFinite(remoteTime) &&
      localTime !== remoteTime
    ) {
      winner = localTime > remoteTime ? lv : rv;
    } else {
      winner = lv;
    }
    if (winner !== undefined) result[field] = clone(winner);
  }
  return result;
}

function collapseNatural(
  key: CollectionKey,
  list: Item[],
  baseByNatural: Map<string, Item>,
  preferIds?: Set<string>,
): Item[] {
  const natural = NATURAL_KEY[key];
  if (!natural) return list;
  const byNatural = new Map<string, Item>();
  const order: string[] = [];
  for (const item of list) {
    const nk = natural(item);
    const existing = byNatural.get(nk);
    if (!existing) {
      byNatural.set(nk, item);
      order.push(nk);
      continue;
    }
    const baseItem = baseByNatural.get(nk);
    const [main, other] =
      preferIds?.has(item.id) && !preferIds.has(existing.id)
        ? [item, existing]
        : [existing, item];
    const merged = mergeFields(key, baseItem, main, { ...other, id: main.id });
    merged.id = main.id;
    byNatural.set(nk, merged);
  }
  return order.map((nk) => byNatural.get(nk)!);
}

function mergeCollection(
  key: CollectionKey,
  baseList: Item[],
  localList: Item[],
  remoteList: Item[],
): Item[] {
  const natural = NATURAL_KEY[key];
  let base = baseList;
  let local = localList;
  let remote = remoteList;

  if (natural) {
    const baseByNatural = new Map(base.map((i) => [natural(i), i]));
    remote = collapseNatural(key, remote, baseByNatural);
    const remoteIdByNatural = new Map(remote.map((i) => [natural(i), i.id]));
    local = collapseNatural(key, local, baseByNatural, new Set(remote.map((i) => i.id))).map((item) => {
      const remoteId = remoteIdByNatural.get(natural(item));
      return remoteId && remoteId !== item.id ? { ...item, id: remoteId } : item;
    });
    /* a base acompanha a adoção do id remoto, senão perde a noção
       do que mudou */
    base = collapseNatural(key, base, new Map()).map((item) => {
      const remoteId = remoteIdByNatural.get(natural(item));
      return remoteId && remoteId !== item.id ? { ...item, id: remoteId } : item;
    });
  }

  const baseById = new Map(base.map((i) => [i.id, i]));
  const localById = new Map(local.map((i) => [i.id, i]));
  const remoteById = new Map(remote.map((i) => [i.id, i]));

  const mergedById = new Map<string, Item>();
  const ids = new Set([...baseById.keys(), ...localById.keys(), ...remoteById.keys()]);
  for (const id of ids) {
    const b = baseById.get(id);
    const l = localById.get(id);
    const r = remoteById.get(id);
    if (l && r) {
      mergedById.set(id, mergeFields(key, b, l, r));
    } else if (l && !r) {
      /* Criado local, ou apagado no remoto: se já existia na base e não
         mudou local, a exclusão remota vale; editado local sobrevive. */
      if (!b || !sameValue(l, b)) mergedById.set(id, clone(l));
    } else if (r && !l) {
      /* Criado no outro aparelho, ou apagado local: exclusão local só
         vale se o remoto não editou desde a base (senão ressuscita). */
      if (!b || !sameValue(r, b)) mergedById.set(id, clone(r));
    }
  }

  const result: Item[] = [];
  for (const item of remote) {
    const merged = mergedById.get(item.id);
    if (merged) result.push(merged);
  }
  for (const item of local) {
    if (!remoteById.has(item.id)) {
      const merged = mergedById.get(item.id);
      if (merged) result.push(merged);
    }
  }
  return result;
}

function mergeScalar<T>(base: T, local: T, remote: T): T {
  if (sameValue(local, remote)) return clone(local);
  if (sameValue(local, base)) return clone(remote);
  return clone(local);
}

function mergeRecord<T extends Record<string, unknown>>(
  base: T | undefined,
  local: T | undefined,
  remote: T | undefined,
): T | undefined {
  const keys = new Set([
    ...Object.keys(base ?? {}),
    ...Object.keys(local ?? {}),
    ...Object.keys(remote ?? {}),
  ]);
  const result: Record<string, unknown> = {};
  for (const key of keys) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    const winner = mergeScalar(base?.[key], local?.[key], remote?.[key]);
    if (winner !== undefined) result[key] = winner;
  }
  return Object.keys(result).length ? (result as T) : undefined;
}

type FinanceRule = NonNullable<Settings["financeRules"]>[number];

function mergeFinanceRules(
  base: FinanceRule[] | undefined,
  local: FinanceRule[] | undefined,
  remote: FinanceRule[] | undefined,
): FinanceRule[] | undefined {
  if (base === undefined && local === undefined && remote === undefined) return undefined;
  const byTerm = (list: FinanceRule[] | undefined) =>
    new Map((list ?? []).map((rule) => [rule.term, rule]));
  const b = byTerm(base);
  const l = byTerm(local);
  const r = byTerm(remote);
  const result: FinanceRule[] = [];
  const seen = new Set<string>();
  const push = (rule: FinanceRule) => {
    if (!seen.has(rule.term)) {
      seen.add(rule.term);
      result.push(clone(rule));
    }
  };
  for (const term of new Set([...b.keys(), ...l.keys(), ...r.keys()])) {
    const br = b.get(term);
    const lr = l.get(term);
    const rr = r.get(term);
    if (lr && rr) {
      push({
        term,
        category: mergeScalar(br?.category, lr.category, rr.category),
        kind: mergeScalar(br?.kind, lr.kind, rr.kind),
      });
    } else if (lr && !rr) {
      if (!br || !sameValue(lr, br)) push(lr);
    } else if (rr && !lr) {
      if (!br || !sameValue(rr, br)) push(rr);
    }
  }
  const order = new Map<string, number>();
  (remote ?? []).forEach((rule, i) => order.set(rule.term, i));
  (local ?? []).forEach((rule, i) => {
    if (!order.has(rule.term)) order.set(rule.term, (remote?.length ?? 0) + i);
  });
  return result.sort((x, y) => (order.get(x.term) ?? 0) - (order.get(y.term) ?? 0));
}

function mergeEveningClose(
  base: Settings["eveningClose"],
  local: Settings["eveningClose"],
  remote: Settings["eveningClose"],
): Settings["eveningClose"] {
  const merged = mergeRecord(base, local, remote);
  if (!merged) return undefined;
  const summaryDates = new Set([
    ...Object.keys(base?.summaries ?? {}),
    ...Object.keys(local?.summaries ?? {}),
    ...Object.keys(remote?.summaries ?? {}),
  ]);
  const allSummaries: Record<string, unknown> = {};
  for (const date of summaryDates) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const b = base?.summaries?.[date];
    const l = local?.summaries?.[date];
    const r = remote?.summaries?.[date];
    const winner = sameValue(l, r) ? l : sameValue(l, b) ? r : sameValue(r, b) ? l : r;
    if (winner !== undefined) allSummaries[date] = clone(winner);
  }
  const summaries = Object.keys(allSummaries).length
    ? (Object.fromEntries(Object.entries(allSummaries).sort().slice(-92)) as NonNullable<
        Settings["eveningClose"]
      >["summaries"])
    : undefined;
  const latest = (...dates: (string | undefined)[]) =>
    dates.filter(Boolean).sort().at(-1);
  return {
    ...merged,
    summaries,
    autoClosedThrough: latest(
      base?.autoClosedThrough,
      local?.autoClosedThrough,
      remote?.autoClosedThrough,
    ),
    lastClosedDate: latest(base?.lastClosedDate, local?.lastClosedDate, remote?.lastClosedDate),
  };
}

function mergeSettings(base: Settings, local: Settings, remote: Settings): Settings {
  return {
    name: mergeScalar(base.name, local.name, remote.name),
    waterGoal: mergeScalar(base.waterGoal, local.waterGoal, remote.waterGoal),
    monthlyBudgetCents: mergeScalar(
      base.monthlyBudgetCents,
      local.monthlyBudgetCents,
      remote.monthlyBudgetCents,
    ),
    modules: mergeRecord(
      base.modules as unknown as Record<string, unknown>,
      local.modules as unknown as Record<string, unknown>,
      remote.modules as unknown as Record<string, unknown>,
    ) as unknown as Settings["modules"],
    widgets: mergeScalar(base.widgets, local.widgets, remote.widgets),
    /* undefined × false é o mesmo "não concluiu" (o remoto sempre traz
       boolean); normalizar evita conflito fantasma. */
    onboardingDone: mergeScalar(
      base.onboardingDone ?? false,
      local.onboardingDone ?? false,
      remote.onboardingDone ?? false,
    ),
    financeRules: mergeFinanceRules(base.financeRules, local.financeRules, remote.financeRules),
    waterEnabled: mergeScalar(base.waterEnabled, local.waterEnabled, remote.waterEnabled),
    dayRoutine: mergeRecord(base.dayRoutine, local.dayRoutine, remote.dayRoutine),
    eveningClose: mergeEveningClose(base.eveningClose, local.eveningClose, remote.eveningClose),
    recurringSnoozed: mergeRecord(
      base.recurringSnoozed,
      local.recurringSnoozed,
      remote.recurringSnoozed,
    ),
  };
}

function mergeReading(
  base: Reading | null,
  local: Reading | null,
  remote: Reading | null,
): Reading | null {
  if (sameValue(local, remote)) return clone(local);
  if (sameValue(local, base)) return clone(remote);
  if (sameValue(remote, base)) return clone(local);
  /* Os dois mudaram: apagar de um lado × editar do outro mantém a
     edição (mesma regra das coleções). */
  if (!local) return clone(remote);
  if (!remote) return clone(local);
  return {
    title: mergeScalar(base?.title, local.title, remote.title) ?? local.title,
    author: mergeScalar(base?.author, local.author, remote.author) ?? local.author,
    totalPages: mergeScalar(base?.totalPages, local.totalPages, remote.totalPages) ?? local.totalPages,
    currentPage:
      mergeScalar(base?.currentPage, local.currentPage, remote.currentPage) ?? local.currentPage,
  };
}

/* vínculo pra alvo que sumiu vira null; órfão obrigatório sai */
export function cleanDeadReferences(data: AppData): AppData {
  const ids = (key: CollectionKey) => new Set(itemsOf(data, key).map((i) => i.id));
  const habitIds = ids("habits");
  const billIds = ids("bills");
  const cardIds = ids("cards");
  const taskIds = ids("tasks");
  const projectIds = ids("projects");
  const subjectIds = ids("subjects");
  const studyItemIds = ids("studyItems");

  const nullify = <T extends object>(
    list: T[],
    field: string,
    valid: Set<string>,
  ): T[] =>
    list.map((item) => {
      const value = (item as Record<string, unknown>)[field];
      return typeof value === "string" && value && !valid.has(value)
        ? { ...item, [field]: null }
        : item;
    });

  const result: AppData = {
    ...data,
    habitLogs: data.habitLogs.filter((l) => habitIds.has(l.habitId)),
    billPayments: data.billPayments.filter((p) => billIds.has(p.billId)),
    studyItems: data.studyItems.filter((i) => subjectIds.has(i.subjectId)),
    studyTopics: data.studyTopics.filter((t) => subjectIds.has(t.subjectId)),
    goals: nullify(nullify(data.goals, "habitId", habitIds), "projectId", projectIds),
    transactions: nullify(data.transactions, "cardId", cardIds),
    bills: nullify(data.bills, "cardId", cardIds),
    focusLogs: nullify(
      nullify(nullify(data.focusLogs, "taskId", taskIds), "subjectId", subjectIds),
      "studyItemId",
      studyItemIds,
    ),
    tasks: nullify(data.tasks, "projectId", projectIds),
    notes: nullify(nullify(data.notes, "projectId", projectIds), "subjectId", subjectIds),
    certificates: nullify(data.certificates, "subjectId", subjectIds),
    weeklyNotes: data.weeklyNotes.map((w) =>
      w.habitIds?.some((id) => !habitIds.has(id))
        ? { ...w, habitIds: w.habitIds.filter((id) => habitIds.has(id)) }
        : w,
    ),
  };
  return result;
}

export function mergeAppData(base: AppData, local: AppData, remote: AppData): AppData {
  const result = {
    settings: mergeSettings(base.settings, local.settings, remote.settings),
    reading: mergeReading(base.reading, local.reading, remote.reading),
  } as AppData;
  for (const key of COLLECTION_KEYS) {
    (result[key] as unknown as Item[]) = mergeCollection(
      key,
      itemsOf(base, key),
      itemsOf(local, key),
      itemsOf(remote, key),
    );
  }
  return cleanDeadReferences(result);
}

/* desfazer só reverte o que a ação mexeu, sobre o estado atual:
   edição posterior e o que veio de outro aparelho ficam intactos */
export function applyUndoPatch(current: AppData, before: AppData, after: AppData): AppData {
  const result: AppData = { ...current };
  for (const key of COLLECTION_KEYS) {
    const beforeById = new Map(itemsOf(before, key).map((i) => [i.id, i]));
    const afterById = new Map(itemsOf(after, key).map((i) => [i.id, i]));
    const list = [...itemsOf(current, key)];
    const indexById = new Map(list.map((item, i) => [item.id, i]));

    for (const [id, afterItem] of afterById) {
      const beforeItem = beforeById.get(id);
      if (!beforeItem) {
        const index = indexById.get(id);
        if (index !== undefined) list[index] = null as unknown as Item;
      } else if (!sameValue(beforeItem, afterItem)) {
        /* Alterado pela ação: volta ao valor anterior. Se foi apagado
           depois do toast, a exclusão posterior vence (não ressuscita). */
        const index = indexById.get(id);
        if (index !== undefined) list[index] = clone(beforeItem);
      }
    }
    for (const [id, beforeItem] of beforeById) {
      if (afterById.has(id)) continue;
      if (!indexById.has(id)) {
        const originalIndex = itemsOf(before, key).findIndex((i) => i.id === id);
        list.splice(Math.min(Math.max(originalIndex, 0), list.length), 0, clone(beforeItem));
        indexById.clear();
        list.forEach((item, i) => item && indexById.set(item.id, i));
      } else {
        const index = indexById.get(id)!;
        list[index] = clone(beforeItem);
      }
    }
    (result[key] as unknown as Item[]) = list.filter(Boolean);
  }

  if (!sameValue(before.settings, after.settings)) {
    const settings: Record<string, unknown> = {
      ...(current.settings as unknown as Record<string, unknown>),
    };
    const beforeSettings = before.settings as unknown as Record<string, unknown>;
    const afterSettings = after.settings as unknown as Record<string, unknown>;
    for (const field of new Set([...Object.keys(beforeSettings), ...Object.keys(afterSettings)])) {
      if (!sameValue(beforeSettings[field], afterSettings[field])) {
        if (beforeSettings[field] === undefined) delete settings[field];
        else settings[field] = clone(beforeSettings[field]);
      }
    }
    result.settings = settings as unknown as Settings;
  }
  if (!sameValue(before.reading, after.reading)) {
    result.reading = clone(before.reading);
  }
  return cleanDeadReferences(result);
}
