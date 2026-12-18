import { createHash, timingSafeEqual } from "node:crypto";
import { gzipSync } from "node:zlib";
import { createClient } from "@supabase/supabase-js";
import { clientIp, rateLimit } from "../../../../lib/rate-limit-server";
import { supabaseEnv } from "../../../../lib/server-session";
import { enviarBackupExterno } from "../../../../lib/backup-externo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TABLES = [
  "push_sent", "push_subscriptions", "bill_payments", "habit_logs",
  "focus_logs", "goals", "transactions", "bills", "credit_cards",
  "study_topics", "certificates", "study_items", "notes", "tasks",
  "subjects", "projects", "events", "checkins", "water_logs",
  "weekly_notes", "habits", "debts", "category_budgets", "reading",
  "settings",
];

function secretOk(request: Request): boolean {
  const expected = process.env.CRON_SECRET ?? "";
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!expected || !given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  // pré-auth só teto por IP, senão qualquer um bloqueava o backup.
  if (!rateLimit(`backup-cron:${clientIp(request)}`, 10, 60_000).ok) {
    return Response.json({ error: "rate limit" }, { status: 429 });
  }
  if (!secretOk(request)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  // teto global depois do segredo: segredo vazado não rotaciona backups
  if (!rateLimit("backup-cron:global", 2, 60 * 60_000).ok) {
    return Response.json({ error: "rate limit" }, { status: 429 });
  }
  const { url } = supabaseEnv();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return Response.json({ error: "backup não configurado" }, { status: 503 });
  }
  const client = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const tabelas: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await client
        .from(table)
        .select("*")
        .order(table === "settings" || table === "reading" ? "user_id" : "id", { ascending: true })
        .range(from, from + 999);
      if (error) {
        return Response.json(
          { error: `falha em ${table}` },
          { status: 500, headers: { "cache-control": "no-store" } },
        );
      }
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    tabelas[table] = rows;
  }
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const name = `polenca-${stamp}.json.gz`;
  const body = gzipSync(JSON.stringify({ geradoEm: new Date().toISOString(), tabelas }));
  const sha256 = createHash("sha256").update(body).digest("hex");
  const { error: uploadError } = await client.storage
    .from("polenca-backups")
    .upload(name, body, { contentType: "application/gzip", upsert: false });
  if (uploadError) {
    return Response.json(
      { error: "não deu pra gravar o backup (bucket da migration 0015?)" },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }
  const { error: shaError } = await client.storage
    .from("polenca-backups")
    .upload(`${name}.sha256`, `${sha256}  ${name}\n`, {
      contentType: "text/plain", upsert: false,
    });
  if (shaError) {
    return Response.json(
      { error: "backup gravado sem o checksum", file: name },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }
  const files: { name: string }[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await client.storage
      .from("polenca-backups")
      .list("", { limit: 100, offset, sortBy: { column: "name", order: "desc" } });
    if (error) break;
    files.push(...(data ?? []));
    if (!data || data.length < 100) break;
  }
  const old = files
    .filter((f) => f.name.endsWith(".json.gz"))
    .slice(12)
    .flatMap((f) => [f.name, `${f.name}.sha256`]);
  if (old.length) await client.storage.from("polenca-backups").remove(old);
  const externo = await enviarBackupExterno(name, body);
  if (externo.configurado && !externo.ok) {
    return Response.json(
      { error: "backup interno ok, externo cifrado falhou", file: name },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }
  return Response.json(
    { ok: true, file: name, sha256, bytes: body.length, externo: externo.configurado },
    { headers: { "cache-control": "no-store" } },
  );
}
