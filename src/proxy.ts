import { NextResponse, type NextRequest } from "next/server";
import { buildCsp } from "@/lib/csp";
import { PUBLIC_SLUGS } from "@/lib/v20";
import { isRotaIsca } from "@/lib/honeypot";

// fora da lista é 404 já aqui, sem loading virar 200.
const DOCUMENTOS = new Set([
  ...PUBLIC_SLUGS,
  "widget", "login", "reportar", "privacidade", "termos",
]);

// nonce novo por documento; API/static/SW fora.
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const comSeguranca = (response: NextResponse) => {
    response.headers.set("Content-Security-Policy", csp);
    response.headers.set("x-polenca-shell", "1");
    return response;
  };

  const { pathname } = request.nextUrl;
  if (isRotaIsca(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/api/isca";
    url.search = "";
    return NextResponse.rewrite(url);
  }
  const slug = pathname.split("/")[1] ?? "";
  if (slug === "estudos") {
    const url = request.nextUrl.clone();
    url.pathname = `/foco${pathname.slice("/estudos".length)}`;
    return comSeguranca(NextResponse.redirect(url, 307));
  }
  if (slug && !DOCUMENTOS.has(slug)) {
    const url = request.nextUrl.clone();
    url.pathname = "/_not-found";
    return comSeguranca(
      NextResponse.rewrite(url, {
        status: 404,
        request: { headers: requestHeaders },
      }),
    );
  }
  return comSeguranca(
    NextResponse.next({ request: { headers: requestHeaders } }),
  );
}

export const config = {
  matcher: [
    {
      // fronteira depois do prefixo: /apiary é documento.
      source: "/((?!api(?:/|$)|_next/static(?:/|$)|_next/image(?:/|$)|sw\\.js$|manifest\\.webmanifest$|robots\\.txt$|sitemap\\.xml$|icon\\.svg$|icon-180\\.png$|icon-192\\.png$|icon-512\\.png$|favicon\\.ico$|\\.well-known/security\\.txt$|fonts/).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
