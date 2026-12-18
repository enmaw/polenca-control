import { backupExternoConfigurado } from "../../../lib/backup-externo";
import { cadastroPublico, captchaObrigatorio } from "../../../lib/publico";
import { rateGlobalConfigurado } from "../../../lib/rate-limit-global";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    {
      ok: true,
      cadastroPublico: cadastroPublico(),
      captchaObrigatorio: captchaObrigatorio(),
      captchaServidor: Boolean(process.env.TURNSTILE_SECRET_KEY),
      rateLimitGlobal: rateGlobalConfigurado(),
      backupExternoCifrado: backupExternoConfigurado(),
      alertaWebhook: Boolean(process.env.ALERTA_WEBHOOK_URL),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
