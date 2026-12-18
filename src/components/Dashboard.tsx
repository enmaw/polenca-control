"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { applyTheme, originFromElement, useThemeState } from "@/lib/theme";
import { G_SEQUENCE_TIMEOUT_MS, SHORTCUTS, shortcutAction } from "@/lib/atalhos-v30";
import { buildPath, canonicalPath, isWidgetPath, parsePath, pathComVista, rotaLimpaDoHash, tabModuleEnabled, vistaDaUrl } from "@/lib/v20";
import { applyAppBadge, badgeCount, parsePwaLaunch } from "@/lib/pwa-v30";
import { msUntilNextDay, todayStr } from "@/lib/dates";
import { precisaRespiroFab } from "@/lib/mobile-layout";
import { travarRolagem } from "@/lib/rolagem";
import { ouvirConviteInstalacao } from "@/lib/install-pwa";
import { autoClosePastDays, needsAutoClose } from "@/lib/v30";
import type { AppTab } from "./ui";
import { DataProvider, useData } from "./DataContext";
import { Hoje } from "./Hoje";
import { WidgetHoje } from "./WidgetHoje";
import { MagnifyingGlass, Moon, More, Plus, Sun, X } from "./icons";
import type { CaptureKind } from "./Capture";
import { Sheet } from "./Sheet";
import { DoodleBoil, LogoMark, TAB_META } from "./icons";

const loaders = {
  ajustes: () => import("./Ajustes").then((m) => m.Ajustes),
  calendario: () => import("./Calendario").then((m) => m.Calendario),
  estudos: () => import("./Estudos").then((m) => m.Estudos),
  notas: () => import("./Notas").then((m) => m.Notas),
  projetos: () => import("./Projetos").then((m) => m.Projetos),
  financas: () => import("./Financas").then((m) => m.Financas),
  habitos: () => import("./Habitos").then((m) => m.Habitos),
  humor: () => import("./Humor").then((m) => m.Humor),
  metas: () => import("./Metas").then((m) => m.Metas),
  tarefas: () => import("./Tarefas").then((m) => m.Tarefas),
};
const Ajustes = dynamic(loaders.ajustes);
const Calendario = dynamic(loaders.calendario);
const Estudos = dynamic(loaders.estudos);
const Notas = dynamic(loaders.notas);
const Projetos = dynamic(loaders.projetos);
const Financas = dynamic(loaders.financas);
const Habitos = dynamic(loaders.habitos);
const Humor = dynamic(loaders.humor);
const Metas = dynamic(loaders.metas);
const Tarefas = dynamic(loaders.tarefas);

const captureLoader = () => import("./Capture").then((m) => m.QuickCaptureSheet);
const buscaLoader = () => import("./Busca").then((m) => m.Busca);
const QuickCaptureSheet = dynamic(captureLoader, { ssr: false });
const Busca = dynamic(buscaLoader, { ssr: false });

const prefetched = new Set<string>();
function prefetchLoader(key: string, load: () => Promise<unknown>) {
  if (prefetched.has(key)) return;
  prefetched.add(key);
  void load().catch(() => prefetched.delete(key));
}
function prefetchTab(key: string) {
  const load = (loaders as Record<string, (() => Promise<unknown>) | undefined>)[key];
  if (load) prefetchLoader(key, load);
}
const prefetchCapture = () => prefetchLoader("captura", captureLoader);
const prefetchBusca = () => prefetchLoader("busca", buscaLoader);

const SHORTCUT_GROUPS = [...new Set(SHORTCUTS.map((s) => s.group))];

function dispatchShortcut(detail: Record<string, unknown>) {
  window.dispatchEvent(new CustomEvent("polenca-shortcut", { detail }));
}

type Tab = AppTab;

const TABS: { key: Tab; label: string }[] = [
  { key: "hoje", label: "Hoje" },
  { key: "calendario", label: "Calendário" },
  { key: "metas", label: "Metas" },
  { key: "tarefas", label: "Tarefas" },
  { key: "habitos", label: "Hábitos" },
  { key: "humor", label: "Humor" },
  { key: "financas", label: "Finanças" },
  { key: "projetos", label: "Projetos" },
  { key: "estudos", label: "Foco" },
  { key: "notas", label: "Notas" },
  { key: "ajustes", label: "Ajustes" },
];

const GROUPS: { label: string; keys: Tab[] }[] = [
  { label: "Dia a dia", keys: ["hoje", "tarefas", "habitos"] },
  { label: "Tempo", keys: ["calendario", "humor", "metas"] },
  { label: "Fazer", keys: ["projetos", "estudos", "notas"] },
  { label: "Dinheiro", keys: ["financas"] },
];

const PHONE_PRIMARY: Tab[] = ["hoje", "tarefas", "habitos", "financas", "calendario", "metas"];

const MORE_ORDER: Tab[] = ["calendario", "metas", "humor", "projetos", "estudos", "notas", "ajustes"];

function Shell() {
  const { data, mode, demo, exitDemo, update } = useData();
  const [tab, setTabState] = useState<Tab>("hoje");
  const [itemId, setItemId] = useState<string | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [widget, setWidget] = useState(
    () => typeof window !== "undefined" && isWidgetPath(window.location.pathname),
  );
  const [today, setToday] = useState(todayStr);
  useEffect(() => {
    const apply = () => {
      // hash antigo vira rota limpa; hash de auth não é mexido.
      const limpa = rotaLimpaDoHash(window.location.hash, window.location.search);
      if (limpa) window.history.replaceState(null, "", limpa);
      else {
        const canonical = canonicalPath(window.location.pathname, window.location.search);
        if (canonical && !window.location.hash) {
          window.history.replaceState(null, "", canonical);
        }
      }
      const r = parsePath(window.location.pathname);
      setWidget(isWidgetPath(window.location.pathname));
      setTabState(r.tab); setItemId(r.itemId);
      setVista(vistaDaUrl(window.location.pathname, window.location.search));
    };
    apply();
    window.addEventListener("popstate", apply);
    window.addEventListener("hashchange", apply);
    return () => {
      window.removeEventListener("popstate", apply);
      window.removeEventListener("hashchange", apply);
    };
  }, []);
  function setTab(key: Tab, item?: string) {
    const vistaFica = key === tab && !widget ? vista : null;
    const path = pathComVista(
      buildPath(key, item ?? null) + (demo ? "?demo=1" : ""),
      vistaFica,
    );
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState(null, "", path);
    }
    setWidget(false);
    setTabState(key); setItemId(item ?? null); setVista(vistaFica);
  }
  function registrarVista(daAba: Tab, novaVista: string | null) {
    if (parsePath(window.location.pathname).tab !== daAba) return;
    const path = pathComVista(
      window.location.pathname + window.location.search, novaVista,
    );
    if (window.location.pathname + window.location.search !== path) {
      window.history.replaceState(null, "", path);
    }
    setVista(novaVista);
  }
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [captureInit, setCaptureInit] = useState<{ kind: CaptureKind; text: string }>({
    kind: "auto", text: "",
  });
  function openCapture(kind: CaptureKind = "auto", text = "") {
    setCaptureInit({ kind, text });
    setCaptureOpen(true);
  }
  const { dark } = useThemeState();
  useEffect(() => { ouvirConviteInstalacao(); }, []);
  const conteudoRef = useRef<HTMLDivElement>(null);
  const [paginaLonga, setPaginaLonga] = useState(false);

  useEffect(() => {
    const el = conteudoRef.current;
    if (!el) return;
    const medir = () => {
      // innerHeight: teclado encolhe o visual e a tela pulava.
      setPaginaLonga(precisaRespiroFab(el.getBoundingClientRect().height, window.innerHeight));
    };
    medir();
    const observer = new ResizeObserver(medir);
    observer.observe(el);
    window.addEventListener("resize", medir);
    window.visualViewport?.addEventListener("resize", medir);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", medir);
      window.visualViewport?.removeEventListener("resize", medir);
    };
  }, [demo, tab]);

  useEffect(() => {
    if (isWidgetPath(window.location.pathname)) return;
    const conn = (
      navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    if (
      conn?.saveData ||
      conn?.effectiveType === "slow-2g" ||
      conn?.effectiveType === "2g"
    ) {
      return;
    }
    const queue: (() => void)[] = [
      prefetchCapture,
      prefetchBusca,
      ...Object.keys(loaders).map((key) => () => prefetchTab(key)),
    ];
    const idle = window.requestIdleCallback?.bind(window);
    let cancelled = false;
    let index = 0;
    let idleId: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      if (cancelled || index >= queue.length) return;
      if (idle) idleId = idle(step, { timeout: 2500 });
      else timer = setTimeout(step, 250);
    };
    const step = () => {
      if (cancelled || index >= queue.length) return;
      queue[index++]();
      schedule();
    };
    schedule();
    return () => {
      cancelled = true;
      if (idleId !== undefined) window.cancelIdleCallback?.(idleId);
      if (timer !== undefined) clearTimeout(timer);
    };
  }, []);

  function toggleTheme(e: MouseEvent<HTMLButtonElement>) {
    const next = dark ? "claro" : "escuro";
    applyTheme(next, originFromElement(e.currentTarget));
  }

  const gPendingAt = useRef<number | null>(null);
  const gTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const modules = data.settings.modules;

  const pwaLaunchHandled = useRef(false);
  useEffect(() => {
    if (pwaLaunchHandled.current) return;
    pwaLaunchHandled.current = true;
    const launch = parsePwaLaunch(window.location.search);
    if (!launch.hasParams) return;
    // limpa a chegada sem tirar a demo da URL (recarregar continua demo)
    window.history.replaceState(
      null, "",
      window.location.pathname + (demo ? "?demo=1" : ""),
    );
    if (launch.shareText) {
      if (launch.shortcut === "humor" && modules.humor) setTab("humor");
      openCapture(
        launch.shortcut === "tarefa" || launch.shortcut === "gasto"
          ? launch.shortcut
          : "auto",
        launch.shareText,
      );
    } else if (launch.shortcut === "tarefa") {
      setTab("tarefas");
      openCapture("tarefa");
    } else if (launch.shortcut === "gasto") {
      if (modules.financas) {
        setTab("financas");
        openCapture("gasto");
      }
    } else if (launch.shortcut === "humor") {
      if (modules.humor) setTab("humor");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na chegada
  }, [modules]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      const now = todayStr();
      setToday((prev) => {
        if (prev === now) return prev;
        const y = window.scrollY;
        requestAnimationFrame(() => window.scrollTo(0, y));
        return now;
      });
      clearTimeout(timer);
      timer = setTimeout(check, msUntilNextDay() + 50);
    };
    check();
    const id = window.setInterval(check, 30000);
    const onWake = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    window.addEventListener("online", check);
    return () => {
      clearTimeout(timer);
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("online", check);
    };
  }, []);

  useEffect(() => {
    if (needsAutoClose(data, today)) {
      update((d) => { autoClosePastDays(d, today); });
    }
  }, [data, today, update]);
  const badge = badgeCount(data, today);
  useEffect(() => {
    if (!demo) applyAppBadge(badge);
  }, [badge, demo]);
  useEffect(() => () => applyAppBadge(0), []);
  useEffect(() => {
    function clearG() {
      gPendingAt.current = null;
      if (gTimer.current) clearTimeout(gTimer.current);
      gTimer.current = null;
    }
    function onKey(e: KeyboardEvent) {
      if (widget) return;
      const target = e.target as HTMLElement | null;
      const typing = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable),
      );
      const overlayOpen =
        searchOpen ||
        captureOpen ||
        moreOpen ||
        helpOpen ||
        document.querySelector('[aria-modal="true"]') != null;
      const action = shortcutAction(e, {
        typing,
        overlayOpen,
        gPendingAt: gPendingAt.current,
        now: Date.now(),
      });
      if (!action) {
        if (typing || overlayOpen) clearG();
        return;
      }
      if (action.type === "g-pending") {
        gPendingAt.current = Date.now();
        if (gTimer.current) clearTimeout(gTimer.current);
        gTimer.current = setTimeout(clearG, G_SEQUENCE_TIMEOUT_MS);
        return;
      }
      clearG();
      if (action.type === "g-cancel") return;
      e.preventDefault();
      switch (action.type) {
        case "capture":
          openCapture();
          break;
        case "search":
          if (document.querySelector('[aria-modal="true"]')) break;
          setSearchOpen(true);
          break;
        case "help":
          setHelpOpen(true);
          break;
        case "finance-entry": {
                    if (!tabModuleEnabled("financas", modules)) break;
          setTab("financas");
          setMoreOpen(false);
          const fire = () =>
            dispatchShortcut({ action: "finance-entry", type: "finance-entry" });
          requestAnimationFrame(fire);
          window.setTimeout(fire, 450);
          break;
        }
        case "navigate":
                    if (!tabModuleEnabled(action.tab, modules)) break;
          setTab(action.tab);
          setMoreOpen(false);
          break;
        case "complete-task":
          dispatchShortcut({ action: "complete-task", type: "complete-task" });
          break;
        case "move-selection":
          dispatchShortcut({
            action: "move-selection",
            type: "move-selection",
            direction: action.direction,
          });
          break;
        case "activate":
          dispatchShortcut({ action: "activate", type: "activate" });
          break;
        case "close":
          // folha de aba fecha sozinha (Sheet captura o Esc antes).
          setHelpOpen(false);
          setSearchOpen(false);
          setCaptureOpen(false);
          setMoreOpen(false);
          break;
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- openCapture/setTab estáveis na prática
  }, [modules, widget, searchOpen, captureOpen, moreOpen, helpOpen]);

  const visibleTabs = TABS.filter((t) => tabModuleEnabled(t.key, data.settings.modules));
  const visibleKeys = new Set(visibleTabs.map((t) => t.key));
  const activeTab = visibleKeys.has(tab) ? tab : "hoje";
  const labelOf = (key: Tab) => TABS.find((t) => t.key === key)?.label ?? key;

  const phoneTabs = PHONE_PRIMARY.filter((k) => visibleKeys.has(k)).slice(0, 4);
  const moreTabs = MORE_ORDER
    .filter((k) => visibleKeys.has(k) && !phoneTabs.includes(k))
    .map((k) => visibleTabs.find((t) => t.key === k)!)
    .filter(Boolean);
  const moreActive = moreTabs.some((t) => t.key === activeTab);
  const moreHighlighted = moreOpen || moreActive;
  const nomeBruto = data.settings.name.trim();
  const nomeExibido = nomeBruto
    ? nomeBruto.charAt(0).toLocaleUpperCase("pt-BR") + nomeBruto.slice(1)
    : "Pen";

  const abaAnterior = useRef<Tab | null>(null);
  useEffect(() => {
    const anterior = abaAnterior.current;
    abaAnterior.current = activeTab;
    if (widget || anterior === null || anterior === activeTab) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [activeTab, widget]);

  function go(key: Tab, item?: string) {
    if (!tabModuleEnabled(key, data.settings.modules)) key = "hoje";
    setTab(key, key === "hoje" ? undefined : item);
    setMoreOpen(false);
  }

  // item já aberto sai da URL: fechar não reabre no recarregar.
  function consumeItem(consumedId: string) {
    const current = parsePath(window.location.pathname);
    if (current.itemId !== consumedId) return;
    window.history.replaceState(null, "", pathComVista(
      buildPath(current.tab) + window.location.search,
      vistaDaUrl(window.location.pathname, window.location.search),
    ));
    setItemId(null);
  }

  useEffect(() => {
    if (!moreOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = moreRef.current;
    const focusables = () => Array.from(
      panel?.querySelectorAll<HTMLElement>("button:not([disabled]), [href], [tabindex]:not([tabindex='-1'])") ?? [],
    ).filter((el) => el.offsetParent !== null || el === document.activeElement);
    (focusables()[0] ?? panel)?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setMoreOpen(false);
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey, true);
    const destravar = travarRolagem();
    // virar pra tablet esconde a folha: fechar destrava a rolagem.
    const telaGrande = window.matchMedia("(min-width: 768px)");
    const aoCrescer = () => { if (telaGrande.matches) setMoreOpen(false); };
    aoCrescer();
    telaGrande.addEventListener("change", aoCrescer);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      telaGrande.removeEventListener("change", aoCrescer);
      destravar();
      (previouslyFocused?.isConnected ? previouslyFocused : moreButtonRef.current)?.focus?.();
    };
  }, [moreOpen]);

  if (widget) {
    return (
      <>
        <DoodleBoil />
        <WidgetHoje today={today} />
        {captureOpen && (
          <QuickCaptureSheet
            onNavigate={(t, item) => go(t as Tab, item)}
            initialKind={captureInit.kind}
            initialText={captureInit.text}
            onClose={() => setCaptureOpen(false)}
          />
        )}
      </>
    );
  }

  const sideItem = (key: Tab) => {
    const { icon: Icon } = TAB_META[key];
    const active = activeTab === key;
    return (
      <button
        key={key}
        onClick={() => go(key)}
        onPointerEnter={() => prefetchTab(key)}
        onFocus={() => prefetchTab(key)}
        aria-current={active ? "page" : undefined}
        className="nav-item w-full"
      >
        <Icon size={20} aria-hidden boil={active} className={`shrink-0 text-[var(--ink)] ${active ? "" : "opacity-70"}`} />
        {labelOf(key)}
      </button>
    );
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1680px]">
      <a
        href="#conteudo"
        className="skip-link"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("conteudo")?.focus();
        }}
      >
        Pular para o conteúdo
      </a>
      <DoodleBoil />
      <aside className="sticky top-0 hidden h-dvh w-44 shrink-0 flex-col border-r-[1.5px] border-dashed border-[var(--pencil)] px-3 py-2.5 md:flex lg:w-48" aria-label="Navegação principal">
        <button className="flex min-h-11 items-center gap-2.5 px-2 text-left" onClick={() => go("hoje")} aria-label="Ir para Hoje">
          <LogoMark size={32} />
          <span className="font-hand text-[21px] leading-none">Polenca<br />Control</span>
        </button>
        <button
          className="btn mt-2 w-full justify-center whitespace-nowrap px-2 text-sm"
          onClick={() => openCapture()}
          onPointerEnter={prefetchCapture}
          onFocus={prefetchCapture}
          aria-label="Adicionar (tecla n)"
        >
          <span className="min-w-0 truncate">Adicionar</span>
          <kbd aria-hidden className="shrink-0 border border-[var(--pencil)] bg-[var(--card)] px-1.5 py-0.5 text-[13px] font-bold leading-none [border-radius:225px_8px_255px_8px/8px_255px_8px_225px]">n</kbd>
        </button>
        <nav className="sidebar-nav mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto" aria-label="Seções">
          {GROUPS.map((g) => {
            const keys = g.keys.filter((k) => visibleKeys.has(k));
            if (keys.length === 0) return null;
            return (
              <div key={g.label}>
                <p className="nav-group-label">{g.label}</p>
                <div className="space-y-0.5">{keys.map(sideItem)}</div>
              </div>
            );
          })}
        </nav>
        <div className="mt-2 min-h-0 space-y-1 overflow-y-auto border-t-[1.5px] border-dashed border-[var(--pencil)] pt-2">
          {sideItem("ajustes")}
          <button className="nav-item w-full" onClick={() => setSearchOpen(true)} onPointerEnter={prefetchBusca} onFocus={prefetchBusca} aria-label="Buscar (Ctrl+K ou tecla /)">
            <MagnifyingGlass size={20} aria-hidden />
            <span className="min-w-0 flex-1 text-left">Buscar</span>
          </button>
          <div className="flex items-center gap-1">
            <button type="button" className="min-h-11 min-w-0 flex-1 truncate px-2 text-left text-sm font-bold"
              aria-label={`Conta de ${nomeExibido} — abrir Ajustes`} onClick={() => go("ajustes")}>
              {nomeExibido}
            </button>
            <button className="flex min-h-11 min-w-11 shrink-0 items-center justify-center [border-radius:255px_10px_225px_10px/10px_225px_10px_255px] text-[var(--muted)] hover:bg-[var(--card)] hover:text-[var(--ink)]" onClick={toggleTheme} aria-label={dark ? "Usar tema claro" : "Usar tema escuro"}>
              {dark ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
            </button>
          </div>
          <div className="flex flex-wrap gap-1 px-2">
            {mode === "demo" && <span className="chip bg-[var(--butter-soft)] text-[var(--butter)]">{demo ? "Demo" : "Neste aparelho"}</span>}
          </div>
        </div>
      </aside>

      <div className={`min-w-0 flex-1 px-3 sm:px-6 md:pb-10 md:pt-5 ${paginaLonga ? "pb-[calc(11.25rem+env(safe-area-inset-bottom))]" : "pb-[calc(4.75rem+env(safe-area-inset-bottom))]"}`}>
        <div ref={conteudoRef} className="min-w-0">
        <header className="mobile-header mb-4 flex items-center justify-between gap-2 md:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <LogoMark size={34} />
            <span className="truncate font-hand text-[21px] leading-none">Polenca Control</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {mode === "demo" && <span className="chip bg-[var(--butter-soft)] text-[var(--butter)]">{demo ? "Demo" : "Local"}</span>}
            <button
              className="flex min-h-11 min-w-11 items-center justify-center [border-radius:255px_10px_225px_10px/10px_225px_10px_255px] text-[var(--muted)] hover:bg-[var(--surface)]"
              onClick={() => setSearchOpen(true)}
              onPointerEnter={prefetchBusca}
              onFocus={prefetchBusca}
              aria-label="Buscar"
            >
              <MagnifyingGlass size={21} aria-hidden />
            </button>
            <button
              className="flex min-h-11 min-w-11 items-center justify-center [border-radius:255px_10px_225px_10px/10px_225px_10px_255px] text-[var(--muted)] hover:bg-[var(--surface)]"
              onClick={toggleTheme}
              aria-label={dark ? "Usar tema claro" : "Usar tema escuro"}
            >
              {dark ? <Sun size={21} aria-hidden /> : <Moon size={21} aria-hidden />}
            </button>
          </div>
        </header>

        {demo && (
          <div className="mx-auto mb-3 flex w-full max-w-[1280px] flex-wrap items-center gap-x-3 gap-y-2 border-[1.5px] border-[var(--pencil)] bg-[var(--butter-soft)] px-3.5 py-2.5 shadow-[2px_2.5px_0_rgb(61_47_40/0.14)] [border-radius:1.15rem_0.8rem_1.25rem_0.8rem/0.8rem_1.25rem_0.8rem_1.15rem]" role="status">
            <p className="flex min-w-0 flex-1 basis-56 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm font-bold leading-snug">
              <span className="marker shrink-0 font-hand text-lg leading-none">Demo</span>
              <span className="min-w-0">dados de mentira pra testar — nada aqui encosta na sua conta.</span>
            </p>
            <button type="button" onClick={exitDemo}
              className="pressable min-h-11 shrink-0 border-[1.5px] border-[var(--pencil)] bg-[var(--surface)] px-3 font-hand text-lg leading-none shadow-[2px_2.5px_0_rgb(61_47_40/0.14)] [border-radius:225px_12px_255px_12px/12px_255px_12px_225px]">
              sair da demo
            </button>
          </div>
        )}
        <main id="conteudo" tabIndex={-1} key={today} className="mx-auto w-full max-w-[1280px] outline-none">
          <div key={activeTab} className="page-enter">
          {activeTab === "hoje" && <Hoje onNavigate={(t, item) => go(t, item)} />}
          {activeTab === "projetos" && <Projetos onNavigate={(t, item) => go(t, item)} openItemId={itemId} onConsumeItem={consumeItem} />}
          {activeTab === "tarefas" && <Tarefas openItemId={itemId} onConsumeItem={consumeItem} vista={vista} onVista={(v) => registrarVista("tarefas", v)} />}
          {activeTab === "calendario" && <Calendario onNavigate={(t, item) => go(t, item)} openDate={itemId} onConsumeItem={consumeItem} vista={vista} onVista={(v) => registrarVista("calendario", v)} />}
          {activeTab === "estudos" && <Estudos onNavigate={(t, item) => go(t, item)} openItemId={itemId} onConsumeItem={consumeItem} />}
          {activeTab === "notas" && <Notas openNoteId={itemId} onConsumeItem={consumeItem} />}
          {activeTab === "habitos" && <Habitos openItemId={itemId} onConsumeItem={consumeItem} />}
          {activeTab === "humor" && <Humor openDate={itemId} onConsumeItem={consumeItem} />}
          {activeTab === "financas" && <Financas openItemId={itemId} onConsumeItem={consumeItem} vista={vista} onVista={(v) => registrarVista("financas", v)} />}
          {activeTab === "metas" && <Metas onNavigate={(t, item) => go(t, item)} openItemId={itemId} onConsumeItem={consumeItem} />}
          {activeTab === "ajustes" && <Ajustes vista={vista} onVista={(v) => registrarVista("ajustes", v)} />}
          </div>
        </main>
        </div>
      </div>

      {searchOpen && <Busca onNavigate={(t, item) => go(t, item)} onClose={() => setSearchOpen(false)} />}
      {captureOpen && (
        <QuickCaptureSheet
          onNavigate={(t, item) => go(t as Tab, item)}
          initialKind={captureInit.kind}
          initialText={captureInit.text}
          onClose={() => setCaptureOpen(false)}
        />
      )}
      {helpOpen && (
        <Sheet
          title="Atalhos do teclado"
          subtitle="No computador, fora de campo de texto."
          onClose={() => setHelpOpen(false)}
        >
          <div className="space-y-4">
            {SHORTCUT_GROUPS.map((group) => (
              <section key={group}>
                <h3 className="section-hand">{group}</h3>
                <ul className="mt-1.5">
                  {SHORTCUTS.filter((s) => s.group === group).map((s) => (
                    <li
                      key={`${s.keys}-${s.label}`}
                      className="flex min-h-11 items-center justify-between gap-3 py-1"
                    >
                      <span className="min-w-0 break-words text-sm font-semibold">{s.label}</span>
                      <kbd className="chip shrink-0 whitespace-nowrap border-[1.5px] border-[var(--pencil)] bg-[var(--surface)] font-sans">
                        {s.keys}
                      </kbd>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Sheet>
      )}

      <button
        className="fab-capture"
        onClick={() => openCapture()}
        onPointerEnter={prefetchCapture}
        onFocus={prefetchCapture}
        aria-label="Adicionar"
      >
        <Plus size={28} aria-hidden />
      </button>

      <nav className="bottom-nav fixed inset-x-0 bottom-0 z-40 md:hidden" aria-label="Seções">
        <div className="flex">
          {phoneTabs.map((key) => {
            const { icon: Icon, iconFilled: IconFilled } = TAB_META[key];
            const active = activeTab === key;
            const Glyph = active ? IconFilled : Icon;
            return (
              <button
                key={key}
                onClick={() => go(key)}
                onPointerEnter={() => prefetchTab(key)}
                onFocus={() => prefetchTab(key)}
                aria-current={active ? "page" : undefined}
                data-active={active || undefined}
                className="bottom-tab"
              >
                <Glyph size={26} aria-hidden boil={active} />
                <span className="tab-label max-w-full truncate">{labelOf(key)}</span>
              </button>
            );
          })}
          <button
            ref={moreButtonRef}
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            aria-current={moreActive ? "page" : undefined}
            data-active={moreHighlighted || undefined}
            className="bottom-tab"
          >
            <More size={26} aria-hidden boil={moreHighlighted} />
            <span className="tab-label max-w-full truncate">Mais</span>
          </button>
        </div>
      </nav>

      {moreOpen && (
        <>
          <button
            type="button"
            tabIndex={-1}
            aria-hidden
            className="sheet-backdrop md:hidden"
            onClick={() => setMoreOpen(false)}
          />
          <div ref={moreRef} tabIndex={-1} className="more-sheet overscroll-contain md:hidden" role="dialog" aria-modal="true" aria-label="Todas as seções">
            <div className="sheet-grabber" aria-hidden />
            <div className="mb-3 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="section-hand"><span className="marker">Seções</span></h2>
                <p className="mt-0.5 text-[13px] font-semibold text-[var(--muted)]">Toque pra trocar de seção.</p>
              </div>
              <button
                className="pressable flex min-h-11 shrink-0 items-center gap-1 border-[1.5px] border-[var(--pencil)] bg-[var(--surface)] px-3 text-[var(--muted)] shadow-[2px_2.5px_0_rgb(61_47_40/0.14)] [border-radius:225px_12px_255px_12px/12px_255px_12px_225px] hover:text-[var(--ink)]"
                onClick={() => setMoreOpen(false)}
                aria-label="Fechar seções"
              >
                <X size={18} aria-hidden />
                <span className="font-hand text-lg leading-none">fechar</span>
              </button>
            </div>
            <div className="grid grid-cols-3 items-stretch gap-3">
              {moreTabs.map((t) => {
                const { icon: Icon } = TAB_META[t.key];
                const active = activeTab === t.key;
                return (
                  <button
                    key={t.key}
                    onClick={() => go(t.key)}
                    onPointerEnter={() => prefetchTab(t.key)}
                    onFocus={() => prefetchTab(t.key)}
                    aria-current={active ? "page" : undefined}
                    className="item flex h-auto min-h-20 min-w-0 flex-col items-center justify-center gap-1.5 px-2 py-3 text-[var(--ink)]"
                    style={active ? { background: "var(--marker)", color: "var(--marker-ink)" } : undefined}
                  >
                    <Icon size={26} aria-hidden boil={active} className="shrink-0" />
                    <span className="min-w-0 break-words text-center font-hand text-base leading-tight">{t.label}</span>
                    {active && <span className="text-[13px] font-bold leading-none text-[var(--marker-ink)]">você está aqui</span>}
                  </button>
                );
              })}
              <button
                onClick={toggleTheme}
                className="item flex h-auto min-h-20 min-w-0 flex-col items-center justify-center gap-1.5 px-2 py-3 text-[var(--ink)]"
                aria-label={dark ? "Usar tema claro" : "Usar tema escuro"}
              >
                {dark
                  ? <Sun size={26} aria-hidden className="shrink-0" />
                  : <Moon size={26} aria-hidden className="shrink-0" />}
                <span className="min-w-0 break-words text-center font-hand text-base leading-tight">
                  {dark ? "Tema claro" : "Tema escuro"}
                </span>
              </button>
            </div>
            {(demo || mode === "demo") && (
              <p className="mt-3 border-t border-dashed border-[var(--pencil)] px-1 pt-3 text-sm font-semibold text-[var(--muted)]" role="status">
                {demo ? "demo com dados de mentira" : "neste aparelho, sem conta"}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function Dashboard() {
  return (
    <DataProvider>
      <Shell />
    </DataProvider>
  );
}
