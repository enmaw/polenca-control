// só o tipo do evento vai pro log; e-mail, senha e token nunca
export type SecurityAuditEvent =
  | "login_ok"
  | "login_falhou"
  | "login_bloqueado_local"
  | "recuperacao_pedida"
  | "link_pedido"
  | "cadastro_pedido"
  | "sessao_travada"
  | "sessao_destravada"
  | "sessao_expirada";

export function auditSecurity(event: SecurityAuditEvent) {
  try {
    void fetch("/api/security/audit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ event }),
      keepalive: true,
      credentials: "same-origin",
    }).catch(() => undefined);
  } catch {
  }
}
