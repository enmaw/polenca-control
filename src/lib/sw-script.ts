// SW novo ativa na hora; nunca cachear outro domínio
export function buildSwScript(version: string): string {
  const safe = version.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 64) || "dev";
  return SW_SOURCE.replace("__VERSION__", safe);
}

const SW_SOURCE = `/* Polenca Control — service worker (online-only).
   - Só shell e ícones em cache: dado/API nunca entra aqui.
   - Navegação: rede primeiro (no-store); shell em cache só serve
     pra abrir a tela sem conexão.
   - Estáticos com hash (/_next/static): cache-first pelo hash exato.
   - Ativa na hora (skipWaiting + claim) e apaga caches antigos. */
const VERSION = "__VERSION__";
const SHELL_CACHE = "polenca-shell-" + VERSION;
const STATIC_CACHE = "polenca-static-" + VERSION;
const SHELL = ["/", "/manifest.webmanifest", "/icon.svg", "/icon-180.png", "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", (event) => {
  // Ativa na hora: SW novo em "waiting" deixava aba nova nascer sob
  // o SW do build anterior, servindo shell velho mesmo com ?v=.
  event.waitUntil(
    Promise.all([
      self.skipWaiting(),
      caches.open(SHELL_CACHE).then(async (cache) => {
        await Promise.all(
          SHELL.map(async (url) => {
            try {
              const response = await fetch(url, { cache: "no-store" });
              if (!response.ok) return;
              if (url === "/") {
                // só shell de verdade entra: HTML + marca do proxy.
                // resposta estranha de portal/erro não envenena offline.
                const tipo = response.headers.get("content-type") || "";
                if (!tipo.includes("text/html") || response.headers.get("x-polenca-shell") !== "1") return;
                const html = await response.clone().text();
                await cache.put(url, response);
                // chunks do shell já no cache: instalar e ficar offline
                // não depende de abrir cada tela antes
                const assets = [...new Set([...html.matchAll(/\\/_next\\/static\\/[A-Za-z0-9_\\-\\.\\/]+/g)].map((m) => m[0]))].filter((a) => !a.includes("..")).slice(0, 80);
                const staticCache = await caches.open(STATIC_CACHE);
                await Promise.all(assets.map((asset) =>
                  fetch(asset).then((r) => (r.ok ? staticCache.put(asset, r) : undefined)).catch(() => {}),
                ));
                return;
              }
              await cache.put(url, response);
            } catch {}
          }),
        );
      }),
    ]),
  );
});

self.addEventListener("message", (event) => {
  // Compatibilidade com página antiga que ainda pede para ativar.
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        // Online-only: só shell/estáticos DESTE build ficam. Todo o
        // resto do Polenca sai — shells antigos, estáticos de build
        // anterior e caches legados "polenca-<versão>"; chunk que
        // faltar pra aba velha volta pela rede pelo hash exato.
        const keep = new Set([SHELL_CACHE, STATIC_CACHE]);
        return Promise.all(
          keys
            .filter((k) => k.startsWith("polenca-") && !keep.has(k))
            .map((k) => caches.delete(k)),
        );
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Supabase e afins: direto na rede

  if (request.mode === "navigate") {
    // só rota do app é shell (raiz, abas, item, /widget, /login):
    // página pública, 404, /sw.js e ícone não entram no cache do
    // shell — offline abriria a página errada no lugar do app
    const rotaApp = /^\\/(hoje|tarefas|calendario|habitos|humor|metas|projetos|foco|estudos|notas|financas|ajustes|widget|login)?(\\/.*)?$/.test(url.pathname);
    if (!rotaApp) return;
    event.respondWith(
      // Rede primeiro, sem cache HTTP: HTML nunca vem de cache com
      // internet — deploy novo aparece na abertura, ?v= ou não.
      fetch(request, { cache: "no-store" })
        .then(async (response) => {
          const tipo = response.headers.get("content-type") || "";
          const shellValido = response.ok && tipo.includes("text/html") &&
            response.headers.get("x-polenca-shell") === "1";
          if (shellValido && !url.searchParams.has("code") && !url.searchParams.has("error")) {
            const copy = response.clone();
            // Guarda só como reserva offline, no shell DESTE build,
            // sempre na chave "/": offline em /tarefas serve o mesmo
            // shell e o app lê a aba do endereço.
            caches.open(SHELL_CACHE).then((cache) => cache.put("/", copy));
          }
          // servidor caiu com internet de pé: shell offline é melhor
          // que tela de erro do provedor
          if (response.status >= 500) {
            const cached = await caches.open(SHELL_CACHE)
              .then((cache) => cache.match("/", { ignoreVary: true }));
            if (cached) return cached;
          }
          return response;
        })
        .catch(() =>
          caches
            .open(SHELL_CACHE)
            .then((cache) => cache.match("/", { ignoreVary: true }))
            .then((cached) => cached || Response.error()),
        ),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    // Cache-first pelo hash exato: nome de chunk é content-addressed,
    // então o cache só devolve o arquivo daquele build — nunca o
    // equivalente do deploy novo. Miss vai à rede pelo mesmo hash.
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            // HTML no lugar de chunk (erro/portal) não entra no cache:
            // senão o envenenamento fica servindo offline pra sempre
            const tipo = response.headers.get("content-type") || "";
            if (response.ok && !tipo.includes("text/html")) {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
    return;
  }

  if (url.pathname === "/manifest.webmanifest" || /^\\/icon(-\\d+)?\\.(svg|png)$/.test(url.pathname)) {
    // Rede primeiro; cache do shell atual só como reserva offline.
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then((response) => {
          const tipo = response.headers.get("content-type") || "";
          if (response.ok && !tipo.includes("text/html")) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(url.pathname, copy));
          }
          return response;
        })
        .catch(() =>
          caches
            .open(SHELL_CACHE)
            .then((cache) => cache.match(url.pathname))
            .then((cached) => cached || Response.error()),
        ),
    );
    return;
  }

  // Demais GETs da própria origem (RSC, API): não intercepta — rede
  // direto, sem janela para resposta de outro build.
});

/* push com o app fechado */
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "Polenca Control", body: event.data ? event.data.text() : "" };
  }
  const title = payload.title || "Polenca Control";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || "",
      icon: "/icon.svg",
      badge: "/icon.svg",
      tag: payload.tag || undefined,
      data: { url: payload.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || "/";
  let url = "/";
  try {
    const parsed = new URL(rawUrl, self.location.origin);
    if (parsed.origin === self.location.origin) {
      // pathname "//outro-host" viraria protocol-relative no navigate:
      // colapsa barra/barra-invertida inicial pra uma barra só
      url = "/" + (parsed.pathname + parsed.search + parsed.hash).replace(/^[\\/]+/, "");
    }
  } catch {
    url = "/";
  }
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if ("focus" in client) {
            client.navigate(url).catch(() => {});
            return client.focus();
          }
        }
        return self.clients.openWindow(url);
      }),
  );
});
`;
