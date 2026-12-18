import { isRotaIsca } from "../../../lib/honeypot";
import { registrarIsca } from "../../../lib/honeypot-server";
import { clientIp } from "../../../lib/rate-limit-server";

async function naoExiste(request: Request) {
  if (isRotaIsca(new URL(request.url).pathname)) {
    await registrarIsca(request, clientIp(request), "rota");
  }
  return Response.json({ error: "not found" }, {
    status: 404,
    headers: { "cache-control": "no-store" },
  });
}

export const GET = naoExiste;
export const POST = naoExiste;
export const PUT = naoExiste;
export const PATCH = naoExiste;
export const DELETE = naoExiste;
export const OPTIONS = naoExiste;
export const HEAD = naoExiste;
