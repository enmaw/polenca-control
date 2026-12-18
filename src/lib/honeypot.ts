// isca pra robô; um toque não bloqueia, três em 15 min é scanner
export const ROTAS_ISCA = [
  "/.env",
  "/.git/config",
  "/.aws/credentials",
  "/wp-admin",
  "/wp-login.php",
  "/xmlrpc.php",
  "/phpmyadmin",
  "/admin.php",
  "/backup.sql",
  "/api/admin",
  "/api/debug",
] as const;

export function isRotaIsca(pathname: string): boolean {
  let caminho = pathname.toLowerCase();
  try {
    caminho = decodeURIComponent(caminho);
  } catch {
    // % quebrado continua comparado do jeito que veio
  }
  caminho = caminho.replace(/\/{2,}/g, "/").replace(/\/$/, "") || "/";
  return ROTAS_ISCA.some(
    (rota) => caminho === rota || caminho.startsWith(`${rota}/`),
  );
}

export function campoIscaPreenchido(body: Record<string, unknown>): boolean {
  const valor = body.website;
  return typeof valor === "string" && valor.trim().length > 0;
}

export const ISCA_LIMITE = 3;
export const ISCA_JANELA_MS = 15 * 60_000;
