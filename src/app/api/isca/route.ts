import { registrarIsca } from "../../../lib/honeypot-server";
import { clientIp } from "../../../lib/rate-limit-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function responder(request: Request) {
  await registrarIsca(request, clientIp(request), "rota");
  return new Response("not found", {
    status: 404,
    headers: { "cache-control": "no-store", "content-type": "text/plain" },
  });
}

export const GET = responder;
export const POST = responder;
export const PUT = responder;
export const DELETE = responder;
