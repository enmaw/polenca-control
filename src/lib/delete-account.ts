export const DELETE_ACCOUNT_CONFIRMATION = "EXCLUIR";

// todas as tabelas com user_id, filho antes do pai
export const ACCOUNT_DATA_TABLES = [
  "login_aparelhos",
  "push_sent",
  "push_subscriptions",
  "bill_payments",
  "habit_logs",
  "focus_logs",
  "goals",
  "transactions",
  "bills",
  "credit_cards",
  "study_topics",
  "certificates",
  "study_items",
  "notes",
  "tasks",
  "subjects",
  "projects",
  "events",
  "checkins",
  "water_logs",
  "weekly_notes",
  "habits",
  "debts",
  "category_budgets",
  "reading",
  "settings",
] as const;

export function validateDeleteAccountBody(
  body: unknown,
): { password: string; captchaToken?: string } | { error: string } {
  if (!body || typeof body !== "object") {
    return { error: "Pedido incompleto — nada foi apagado." };
  }
  const { password, confirmation, captchaToken } = body as Record<string, unknown>;
  if (confirmation !== DELETE_ACCOUNT_CONFIRMATION) {
    return {
      error: `Digite ${DELETE_ACCOUNT_CONFIRMATION} para confirmar — nada foi apagado.`,
    };
  }
  if (typeof password !== "string" || !password || password.length > 1024) {
    return { error: "Informe sua senha atual — nada foi apagado." };
  }
  if (captchaToken !== undefined && (typeof captchaToken !== "string" || captchaToken.length > 4096)) {
    return { error: "Verificação anti-robô inválida — nada foi apagado." };
  }
  return { password, captchaToken: captchaToken as string | undefined };
}
