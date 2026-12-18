// bloqueio só nas ações públicas: logado não cai por scanner
import { contarEventoAlerta, registrarSeguranca } from "./auditoria-servidor";
import { ISCA_JANELA_MS, ISCA_LIMITE } from "./honeypot";
import { consultarRateGlobal, rateLimitGlobal } from "./rate-limit-global";
import { rateLimit, rateLimitCheck } from "./rate-limit-server";

const chave = (ip: string) => `isca:${ip}`;

export async function registrarIsca(
  request: Request,
  ip: string,
  detalhe: "rota" | "campo",
): Promise<void> {
  registrarSeguranca({
    evento: "isca", resultado: "recusado", status: 404,
    detalhe, request,
  });
  contarEventoAlerta("isca");
  rateLimit(chave(ip), Number.MAX_SAFE_INTEGER, ISCA_JANELA_MS);
  await rateLimitGlobal(chave(ip), Number.MAX_SAFE_INTEGER, ISCA_JANELA_MS)
    .catch(() => undefined);
}

export async function ipBloqueadoPorIsca(ip: string): Promise<boolean> {
  const global = await consultarRateGlobal(chave(ip), ISCA_JANELA_MS)
    .catch(() => null);
  if (global !== null) return global >= ISCA_LIMITE;
  // sem contador global: hits locais na janela (check não conta)
  const local = rateLimitCheck(chave(ip), ISCA_LIMITE, ISCA_JANELA_MS);
  return !local.ok;
}
