import { addDays, brl, monthOf, shortDate } from "./dates";
import { billsForMonth, habitDoneOn, habitMustDoToday, habitStreak } from "./stats";
import type { AppData } from "./types";
import { filterRemindersSmart } from "./v30-plus";

export interface Reminder {
  id: string;
  kind: "conta" | "tarefa" | "atrasada" | "sequencia" | "estudo";
  title: string;
  detail: string;
  tab?: "estudos" | "financas" | "tarefas" | "habitos";
  itemId?: string;
}

export function computeReminders(data: AppData, today: string, hour: number): Reminder[] {
  const out: Reminder[] = [];
  const tomorrow = addDays(today, 1);
  const modules = data.settings.modules;

  const months = [...new Set([monthOf(today), monthOf(tomorrow)])];
  for (const month of modules.financas ? months : []) {
    for (const b of billsForMonth(data, month)) {
      if (b.paid || b.direction !== "gasto") continue;
      if (b.dueDate === today) {
        out.push({
          id: `conta-${b.billId}-${b.dueDate}`,
          kind: "conta",
          title: `Conta vence hoje: ${b.name}`,
          detail: brl(b.amountCents),
          tab: "financas", itemId: b.billId,
        });
      } else if (b.dueDate === tomorrow) {
        out.push({
          id: `conta-${b.billId}-${b.dueDate}`,
          kind: "conta",
          title: `Conta vence amanhã: ${b.name}`,
          detail: `${brl(b.amountCents)} · ${shortDate(b.dueDate)}`,
          tab: "financas", itemId: b.billId,
        });
      }
    }
  }

  for (const t of data.tasks) {
    if (t.done || t.snoozed || !t.dueDate) continue;
    if (t.dueDate < today) {
      out.push({
        id: `atrasada-${t.id}`,
        kind: "atrasada",
        title: `Tarefa atrasada: ${t.title}`,
        detail: `era para ${shortDate(t.dueDate)}`,
        tab: "tarefas", itemId: t.id,
      });
    } else if (t.dueDate === today && t.dueTime) {
      out.push({
        id: `tarefa-${t.id}`,
        kind: "tarefa",
        title: `Hoje às ${t.dueTime}: ${t.title}`,
        detail: "tarefa com hora marcada",
        tab: "tarefas", itemId: t.id,
      });
    }
  }

  for (const item of modules.estudos ? data.studyItems ?? [] : []) {
    if (item.done || !item.date || (item.date !== today && item.date !== tomorrow)) continue;
    out.push({ id: `estudo-${item.id}-${item.date}`, kind: "estudo", title: `${item.kind === "prova" ? "Prova" : item.kind === "entrega" ? "Entrega" : "Estudo"} ${item.date === today ? "hoje" : "amanhã"}: ${item.title}`, detail: `${item.time ? `${item.time} · ` : ""}${item.plannedMinutes ?? 25} min · tocar abre o Foco`, tab: "estudos", itemId: item.id });
  }

  /* Sequência gerada também de manhã: sem isso o dia livre nunca
     cobraria às 10h. O filtro abaixo segura até a hora certa. */
  for (const h of data.habits) {
    if ((h.kind ?? "positivo") === "negativo") continue;
    const streak = habitStreak(data, h.id, today);
    if (
      !habitDoneOn(data, h.id, today) &&
      ((h.targetPerWeek ?? 7) >= 7 ? streak >= 3 : habitMustDoToday(data, h, today))
    ) {
      out.push({
        id: `sequencia-${h.id}-${today}`,
        kind: "sequencia",
        title: `Não quebra a sequência: ${h.name}`,
        detail: (h.targetPerWeek ?? 7) >= 7 ? `${streak} dias seguidos, ainda não marcado hoje` : "precisa fazer hoje para bater a meta da semana",
        tab: "habitos", itemId: h.id,
      });
    }
  }

  const ordem = { atrasada: 0, conta: 1, tarefa: 2, estudo: 3, sequencia: 4 } as const;
  return filterRemindersSmart(out, data, today, hour)
    .sort((a, b) => ordem[a.kind] - ordem[b.kind]);
}

export function reminderSummary(reminders: Reminder[]): { title: string; body: string; url: string; tag: string } | null {
  if (reminders.length === 0) return null;
  const first = reminders[0];
  const url = first.tab ? `/${first.tab === "estudos" ? "foco" : first.tab}${first.itemId ? `/${encodeURIComponent(first.itemId)}` : ""}` : "/hoje";
  if (reminders.length === 1) {
    return { title: first.title, body: first.detail, url, tag: first.id };
  }
  const lines = reminders.slice(0, 3).map((r) => `• ${r.title}`);
  if (reminders.length > 3) lines.push(`e mais ${reminders.length - 3} no app`);
  return {
    title: `${reminders.length} lembretes pra você`,
    body: lines.join("\n"),
    url,
    tag: `lembretes-${reminders.map((r) => r.id).join("-")}`,
  };
}

const OPTIN_KEY = "polenca-notificacoes";
const NOTIFIED_KEY = "polenca-notificados";

export function notificationsOptedIn(): boolean {
  try {
    return localStorage.getItem(OPTIN_KEY) === "1";
  } catch {
    return false;
  }
}

export function setNotificationsOptIn(on: boolean) {
  try {
    localStorage.setItem(OPTIN_KEY, on ? "1" : "0");
  } catch {
  }
}

export function notificationPermission(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

// local e push usam a mesma tag por período: se os dois dispararem, o
// segundo substitui o primeiro em vez de empilhar dois avisos iguais
export function reminderPeriod(hour: number): "manha" | "tarde" | "noite" {
  return hour < 12 ? "manha" : hour < 18 ? "tarde" : "noite";
}

export function reminderDedupeTag(today: string, hour: number): string {
  return `resumo-${today}-${reminderPeriod(hour)}`;
}

export { isAllowedPushEndpoint } from "./push-endpoint";

export const MAX_PUSH_PER_USER = 10;
export const MAX_PUSH_TOTAL = 500;
export const PUSH_SEND_TIMEOUT_MS = 10_000;

async function showLocalNotification(
  summary: { title: string; body: string; url: string },
  tag: string,
): Promise<boolean> {
  try {
    const n = new Notification(summary.title, {
      body: summary.body, tag, icon: "/icon.svg", badge: "/icon.svg",
    });
    n.onclick = () => { window.focus(); window.history.pushState(null, "", summary.url); window.dispatchEvent(new PopStateEvent("popstate")); n.close(); };
    return true;
  } catch {
  }
  try {
    const registration = await navigator.serviceWorker?.ready;
    if (!registration) return false;
    await registration.showNotification(summary.title, {
      body: summary.body, tag, icon: "/icon.svg", badge: "/icon.svg",
      data: { url: summary.url },
    });
    return true;
  } catch {
    return false;
  }
}

/** Só marca como avisado depois que o aviso realmente saiu. */
export async function fireReminderNotifications(
  reminders: Reminder[],
  today: string,
  hour: number = new Date().getHours(),
): Promise<boolean> {
  if (!notificationsOptedIn()) return false;
  if (notificationPermission() !== "granted") return false;
  let notified: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(NOTIFIED_KEY) ?? "{}");
    if (parsed && typeof parsed === "object") notified = parsed as Record<string, unknown>;
  } catch {
    notified = {};
  }
  const previous = Array.isArray(notified[today]) ? notified[today] : [];
  const already = new Set(previous.filter((id): id is string => typeof id === "string"));
  const fresh = reminders.filter((r) => !already.has(r.id));
  const summary = reminderSummary(fresh);
  if (!summary) return false;
  const shown = await showLocalNotification(summary, reminderDedupeTag(today, hour));
  if (!shown) return false;
  for (const r of fresh) already.add(r.id);
  try {
    localStorage.setItem(NOTIFIED_KEY, JSON.stringify({ [today]: [...already] }));
  } catch {
  }
  return true;
}
