// script inline só com o nonce; style de atributo liberado (React dinâmico)
export function buildCsp(rawNonce: string, env: Partial<NodeJS.ProcessEnv> = process.env): string {
  const nonce = rawNonce.replace(/[^A-Za-z0-9+/=_-]/g, "");
  // navegador não fala com Supabase: dados e auth passam pelo BFF
  const turnstile = env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
    ? " https://challenges.cloudflare.com"
    : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${turnstile}`,
    "script-src-attr 'none'",
    `style-src-elem 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self'${turnstile}`,
    "worker-src 'self'",
    "media-src 'none'",
    "manifest-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    `frame-src ${turnstile ? "https://challenges.cloudflare.com" : "'none'"}`,
    "upgrade-insecure-requests",
  ].join("; ");
}
