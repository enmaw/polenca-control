import { createHash, timingSafeEqual } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { sendNotification, setVapidDetails } from "web-push";
import {
  computeReminders,
  isAllowedPushEndpoint,
  MAX_PUSH_PER_USER,
  MAX_PUSH_TOTAL,
  PUSH_SEND_TIMEOUT_MS,
  reminderDedupeTag,
  reminderPeriod,
  reminderSummary,
} from "@/lib/reminders";
import { emptyData, type AppData } from "@/lib/types";
import { clientIp, rateLimit } from "../../../../lib/rate-limit-server";
import {
  contarEventoAlerta, registrarSeguranca,
} from "../../../../lib/auditoria-servidor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v == null ? null : String(v));
const num = (v: unknown) => (v == null ? 0 : Number(v));

function todaySaoPaulo(): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number(get("hour")) % 24,
  };
}

async function loadUserData(
  client: SupabaseClient,
  userId: string,
): Promise<AppData> {
  const data = emptyData();
  const [bills, payments, tasks, habits, habitLogs, studyItems, subjects, debts, settings] =
    await Promise.all([
      client.from("bills").select("*").eq("user_id", userId).limit(1000),
      client.from("bill_payments").select("*").eq("user_id", userId).limit(1000),
      client.from("tasks").select("*").eq("user_id", userId).eq("done", false).limit(1000),
      client.from("habits").select("*").eq("user_id", userId).limit(1000),
      client.from("habit_logs").select("*").eq("user_id", userId).limit(1000),
      client.from("study_items").select("*").eq("user_id", userId).limit(1000),
      client.from("subjects").select("*").eq("user_id", userId).limit(1000),
      client.from("debts").select("*").eq("user_id", userId).limit(1000),
      client.from("settings").select("modules").eq("user_id", userId).limit(1),
    ]);

  data.bills = ((bills.data ?? []) as Row[]).map((r) => ({
    id: String(r.id), name: String(r.name), category: String(r.category ?? "Outros"),
    amountCents: num(r.amount_cents), dueDay: num(r.due_day) || 1,
    active: r.active !== false, createdAt: String(r.created_at ?? ""),
    kind: (r.kind as AppData["bills"][number]["kind"]) ?? "fixa",
    direction: (r.direction as AppData["bills"][number]["direction"]) ?? "gasto",
    startMonth: str(r.start_month),
    installmentsTotal: r.installments_total == null ? null : num(r.installments_total),
    cardId: str(r.card_id),
  }));
  data.billPayments = ((payments.data ?? []) as Row[]).map((r) => ({
    id: String(r.id), billId: String(r.bill_id), month: String(r.month),
    paidAt: String(r.paid_at ?? ""),
  }));
  data.tasks = ((tasks.data ?? []) as Row[]).map((r) => ({
    id: String(r.id), title: String(r.title), done: Boolean(r.done),
    priority: "media" as const, dueDate: str(r.due_date),
    dueTime: r.due_time == null ? null : String(r.due_time).slice(0, 5),
    pinned: Boolean(r.pinned), list: "geral" as const, recurrence: "nenhuma" as const,
    completedAt: null, createdAt: String(r.created_at ?? ""), subtasks: [],
    notes: "", sortOrder: 0, snoozed: Boolean(r.snoozed), projectId: null, tags: [],
  }));
  data.habits = ((habits.data ?? []) as Row[]).map((r) => ({
    id: String(r.id), name: String(r.name), icon: String(r.icon ?? "estrela"),
    color: String(r.color ?? "#e56b9c"), createdAt: String(r.created_at ?? ""),
    kind: (r.kind as AppData["habits"][number]["kind"]) ?? "positivo",
    targetPerWeek: r.target_per_week == null ? 7 : num(r.target_per_week),
  }));
  data.habitLogs = ((habitLogs.data ?? []) as Row[]).map((r) => ({
    id: String(r.id), habitId: String(r.habit_id), date: String(r.log_date),
  }));
  data.studyItems = ((studyItems.data ?? []) as Row[]).map((r) => ({
    id: String(r.id), subjectId: String(r.subject_id), title: String(r.title),
    kind: (r.kind as AppData["studyItems"][number]["kind"]) ?? "atividade",
    date: str(r.item_date ?? r.date),
    time: r.item_time == null && r.time == null ? null : String(r.item_time ?? r.time).slice(0, 5),
    done: Boolean(r.done), notes: "", createdAt: String(r.created_at ?? ""),
  }));
  data.subjects = ((subjects.data ?? []) as Row[]).map((r) => ({
    id: String(r.id), name: String(r.name), color: String(r.color ?? "#4a9fd8"),
    status: "em-andamento" as const, description: "", createdAt: String(r.created_at ?? ""),
  }));
  data.debts = ((debts.data ?? []) as Row[]).map((r) => ({
    id: String(r.id), person: String(r.person),
    direction: (r.direction as AppData["debts"][number]["direction"]) ?? "devo",
    amountCents: num(r.amount_cents), paidCents: num(r.paid_cents),
    dueDate: str(r.due_date), settled: Boolean(r.settled), notes: String(r.notes ?? ""),
    createdAt: String(r.created_at ?? ""),
  }));
  const modules = (settings.data?.[0] as Row | undefined)?.modules;
  if (modules && typeof modules === "object") {
    for (const key of Object.keys(data.settings.modules) as (keyof typeof data.settings.modules)[]) {
      const value = (modules as Row)[key];
      if (typeof value === "boolean") data.settings.modules[key] = value;
    }
  }
  return data;
}

async function sendWithTimeout(sub: Row, payload: string): Promise<void> {
  const send = sendNotification(
    {
      endpoint: String(sub.endpoint),
      keys: { p256dh: String(sub.p256dh), auth: String(sub.auth) },
    },
    payload,
    { timeout: PUSH_SEND_TIMEOUT_MS },
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      send,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("push timeout")), PUSH_SEND_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function sendWithRetry(sub: Row, payload: string): Promise<void> {
  try {
    await sendWithTimeout(sub, payload);
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    const transient = status === 429 || (status != null && status >= 500) ||
      /timeout|fetch failed|ECONNRESET|ETIMEDOUT/i.test(err instanceof Error ? err.message : "");
    if (!transient) throw err;
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await sendWithTimeout(sub, payload);
  }
}

const noStore = { headers: { "cache-control": "no-store" } };

// compara sem vazar o tamanho nem o prefixo do segredo pelo tempo
function secretMatches(auth: string | null, secret: string): boolean {
  const digest = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(digest(auth ?? ""), digest(`Bearer ${secret}`));
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  if (!secret || !secretMatches(auth, secret)) {
    const limited = rateLimit(`cron-falha:${clientIp(request)}`, 30, 60_000);
    if (!limited.ok) {
      return Response.json(
        { error: "muitas tentativas" },
        { status: 429, headers: { "cache-control": "no-store", "retry-after": String(limited.retryAfterSeconds) } },
      );
    }
    registrarSeguranca({
      evento: "cron", resultado: "recusado", status: 401,
      acao: "push-cron", detalhe: "segredo", request,
    });
    contarEventoAlerta("cron_falhou");
    return Response.json({ error: "não autorizado" }, { status: 401, ...noStore });
  }

  // segredo certo também tem teto: rajada não lê todas as contas.
  const okLimit = rateLimit("cron-ok", 12, 60 * 60_000);
  if (!okLimit.ok) {
    return Response.json(
      { error: "muitas execuções em pouco tempo" },
      { status: 429, headers: { "cache-control": "no-store", "retry-after": String(okLimit.retryAfterSeconds) } },
    );
  }

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? "mailto:pen@example.com";
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!publicKey || !privateKey || !supabaseUrl || !serviceKey) {
    registrarSeguranca({
      evento: "cron", resultado: "erro_5xx", status: 503,
      acao: "push-cron", detalhe: "sem-config", request,
    });
    return Response.json(
      { error: "push não configurado (faltam variáveis de ambiente)" },
      { status: 503, ...noStore },
    );
  }

  setVapidDetails(subject, publicKey, privateKey);
  const client = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  const { data: subs, error } = await client
    .from("push_subscriptions")
    .select("user_id, endpoint, p256dh, auth, created_at")
    .order("created_at", { ascending: true })
    .limit(MAX_PUSH_TOTAL);
  if (error) {
    registrarSeguranca({
      evento: "cron", resultado: "erro_5xx", status: 500,
      acao: "push-cron", detalhe: "inscricoes", request,
    });
    contarEventoAlerta("erro_5xx");
    return Response.json({ error: "falha ao ler inscrições" }, { status: 500, ...noStore });
  }

  const { date: today, hour } = todaySaoPaulo();
  const byUser = new Map<string, Row[]>();
  for (const sub of (subs ?? []) as Row[]) {
    const list = byUser.get(String(sub.user_id)) ?? [];
    if (list.length < MAX_PUSH_PER_USER) list.push(sub);
    byUser.set(String(sub.user_id), list);
  }

  let sent = 0;
  let removed = 0;
  let skipped = 0;
  const fila = [...byUser.entries()].sort((a, b) =>
    createHash("sha256").update(today + a[0]).digest("hex")
      .localeCompare(createHash("sha256").update(today + b[0]).digest("hex")));
  for (let i = 0; i < fila.length; i += 5) {
    await Promise.all(fila.slice(i, i + 5).map(async ([userId, userSubs]) => {
    const data = await loadUserData(client, userId);
    const reminders = computeReminders(data, today, hour);
    const summary = reminderSummary(reminders);
    if (!summary) return;
    const periodo = reminderPeriod(hour);
    const { data: alreadySent } = await client
      .from("push_sent")
      .select("id")
      .eq("user_id", userId)
      .eq("reminder_id", `resumo-${periodo}`)
      .eq("sent_on", today)
      .limit(1);
    if (alreadySent && alreadySent.length > 0) return;
    const payload = JSON.stringify({
      title: summary.title.slice(0, 120), body: summary.body.slice(0, 300), url: summary.url,
      tag: reminderDedupeTag(today, hour),
    });
    let delivered = 0;
    for (const sub of userSubs) {
      if (!isAllowedPushEndpoint(sub.endpoint)) {
        skipped += 1;
        continue;
      }
      try {
        await sendWithRetry(sub, payload);
        sent += 1;
        delivered += 1;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await client
            .from("push_subscriptions")
            .delete()
            .eq("endpoint", String(sub.endpoint));
          removed += 1;
        }
      }
    }
    // só marca enviado depois que algum aparelho recebeu.
    if (delivered > 0) {
      await client.from("push_sent").insert({
        user_id: userId, reminder_id: `resumo-${periodo}`, sent_on: today,
      });
    }
    }));
  }

  return Response.json(
    { ok: true, users: byUser.size, sent, removed, skipped },
    noStore,
  );
}
