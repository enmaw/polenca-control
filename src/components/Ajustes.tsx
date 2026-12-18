"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bell,
  CaretLeft,
  CaretRight,
  Gauge,
  MagnifyingGlass,
  DownloadSimple,
  Drop,
  House,
  Palette,
  SquaresFour,
  Sun,
  UserCircle,
  Warning,
} from "./icons";
import { TAB_META, type AppIcon } from "./icons";
import { isWaterEnabled } from "@/lib/habits-v20";
import {
  notificationPermission,
  notificationsOptedIn,
  setNotificationsOptIn,
} from "@/lib/reminders";
import {
  applyFontScale,
  applyTheme,
  fontScaleChoice,
  originFromElement,
  themeChoice,
  type FontScale,
  type ThemeChoice,
} from "@/lib/theme";
import { normalizeWidgets } from "@/lib/v4";
import { friendlyVersion } from "@/lib/version";
import type { Modules } from "@/lib/types";
import { useData } from "./DataContext";
import { PageHeader, SectionTitle, TimeField, ToggleNote, useFocoDeVolta } from "./ui";
import { PushSettings } from "./PushSettings";
import { DeleteAccount } from "./DeleteAccount";
import { captchaEnabled, Turnstile } from "./Turnstile";
import { passwordStrength, translateAuthError, validateEmailChange, validateNewPassword } from "@/lib/auth";
import { authApi, fetchSession, type DeviceInfo, type SessionInfo } from "@/lib/auth-client";
import { formatSessionMoment } from "@/lib/seguranca-sessao";
import { assinarInstalacao, estadoInstalacao, pedirInstalacao } from "@/lib/install-pwa";
import {
  criarPasskey, listarPasskeys, passkeySupported, removerPasskey,
} from "@/lib/passkey-client";
import type { PasskeyInfo } from "@/lib/passkey";

const AREAS: { key: keyof Modules; label: string; effect: string; icon: AppIcon }[] = [
  { key: "financas", label: "Finanças", effect: "some do menu e da Hoje", icon: TAB_META.financas.icon },
  { key: "calendario", label: "Calendário", effect: "some do menu e da Hoje", icon: TAB_META.calendario.icon },
  { key: "humor", label: "Humor", effect: "some do menu e da Hoje", icon: TAB_META.humor.icon },
  { key: "casa", label: "Casa & compras", effect: "some de dentro de Tarefas", icon: House },
  { key: "projetos", label: "Projetos", effect: "some do menu e da Hoje", icon: TAB_META.projetos.icon },
  { key: "estudos", label: "Foco", effect: "pomodoro e sessões somem do menu", icon: TAB_META.estudos.icon },
  { key: "notas", label: "Notas", effect: "some do menu e da Hoje", icon: TAB_META.notas.icon },
];

function Grupo({
  id,
  title,
  icon,
  accent,
  nota,
  children,
}: {
  id?: string;
  title: ReactNode;
  icon: AppIcon;
  accent: "cream" | "lavender" | "butter" | "rose";
  nota?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-label={typeof title === "string" ? title : undefined}>
      <div className="px-1 [&>div]:mb-2 [&_.section-hand]:text-[1.15rem]">
        <SectionTitle icon={icon} accent={accent}>{title}</SectionTitle>
      </div>
      {nota && (
        <p className="mb-2 px-1 text-[13px] font-semibold leading-snug text-[var(--muted)]">{nota}</p>
      )}
      <div className="card divide-y divide-dashed divide-[var(--pencil)] !p-0">{children}</div>
    </section>
  );
}

function Linha({
  label,
  hint,
  icon: Icon,
  children,
  empilha = false,
}: {
  label: ReactNode;
  hint?: ReactNode;
  icon?: AppIcon;
  children?: ReactNode;
  empilha?: boolean;
}) {
  return (
    <div
      className={`flex min-h-14 gap-3 px-4 py-3 sm:px-5 ${
        empilha ? "flex-col items-stretch sm:flex-row sm:items-center" : "items-center"
      }`}
    >
      {Icon && (
        <span className="flex w-6 shrink-0 items-center justify-center" aria-hidden>
          <Icon size={20} className="text-[var(--ink)] opacity-75" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="break-words text-[15px] font-bold leading-snug">{label}</p>
        {hint && (
          <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[var(--muted)] [overflow-wrap:anywhere]">{hint}</p>
        )}
      </div>
      {children && (
        <div className={empilha ? "w-full shrink-0 sm:ml-auto sm:w-auto" : "ml-auto shrink-0"}>{children}</div>
      )}
    </div>
  );
}

function Segmentado<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; labelSize?: string }[];
  onChange: (value: T, el: HTMLButtonElement) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex w-full gap-1 border-[1.5px] border-[var(--pencil)] bg-[var(--surface)] p-1 [border-radius:255px_14px_225px_14px/14px_225px_14px_255px] sm:w-72"
    >
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            style={option.labelSize ? { fontSize: option.labelSize } : undefined}
            className={`min-h-11 min-w-0 flex-1 whitespace-nowrap px-1 text-[13px] font-bold leading-none transition-colors [border-radius:225px_12px_255px_12px/12px_255px_12px_225px] min-[420px]:px-2 min-[420px]:text-sm ${
              selected
                ? "bg-[var(--btn-bg)] text-[var(--ink)] shadow-[1.5px_2px_0_rgb(61_47_40/0.2)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
            onClick={(e) => onChange(option.value, e.currentTarget)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

type PaginaAjustes = "conta" | "preferencias" | "notificacoes" | "areas" | "aparencia" | "seudia" | "instalar";

const INDICE: { grupo: string; itens: { pagina: PaginaAjustes; label: string; desc: string; icon: AppIcon; busca: string }[] }[] = [
  { grupo: "Você", itens: [
    { pagina: "conta", label: "Conta", desc: "Nome, e-mail, senha, passkey, aparelhos e sair.", icon: UserCircle, busca: "conta email senha passkey biometria digital rosto pin sair excluir aparelhos sincronizacao nome trocar mudar desconectar" },
    { pagina: "preferencias", label: "Preferências", desc: "Tamanho da letra e layout da Hoje.", icon: Gauge, busca: "preferencias fonte letra layout hoje cards restaurar" },
    { pagina: "notificacoes", label: "Notificações", desc: "Avisos com o app aberto ou fechado.", icon: Bell, busca: "notificacoes lembretes avisos push aberto fechado" },
  ]},
  { grupo: "App", itens: [
    { pagina: "areas", label: "Áreas do app", desc: "O que aparece no menu e na Hoje.", icon: SquaresFour, busca: "areas modulos financas calendario humor casa projetos foco notas agua" },
    { pagina: "aparencia", label: "Aparência", desc: "Tema claro, escuro ou do aparelho.", icon: Palette, busca: "aparencia tema claro escuro automatico" },
    { pagina: "seudia", label: "Seu dia", desc: "Horários e lembrete de manhã.", icon: Sun, busca: "seu dia acordo durmo manha rotina horario" },
    { pagina: "instalar", label: "Instalar app", desc: "Colocar o Polenca na tela inicial.", icon: DownloadSimple, busca: "instalar app pwa tela inicial android iphone baixar" },
  ]},
];

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function Ajustes({ vista, onVista }: {
  vista?: string | null;
  onVista?: (vista: string | null) => void;
} = {}) {
  const { data, update, mode, demo, exitDemo, email, signOut, syncError, online, pendingSync, retrySync } = useData();
  const [theme, setTheme] = useState<ThemeChoice>("claro");
  const [fontScale, setFontScale] = useState<FontScale>("normal");
  const [notifOn, setNotifOn] = useState(false);
  const [notifPerm, setNotifPerm] = useState<string>("default");
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [pagina, setPagina] = useState<PaginaAjustes | null>(
    vista === "conta" || vista === "preferencias" || vista === "notificacoes" ||
    vista === "areas" || vista === "aparencia" || vista === "seudia" || vista === "instalar"
      ? vista
      : null,
  );
  useEffect(() => { onVista?.(pagina); }, [pagina]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const daUrl = vista === "conta" || vista === "preferencias" || vista === "notificacoes" ||
      vista === "areas" || vista === "aparencia" || vista === "seudia" || vista === "instalar"
      ? vista
      : null;
    if (daUrl !== pagina) setPagina(daUrl);
  }, [vista]); // eslint-disable-line react-hooks/exhaustive-deps
  const [busca, setBusca] = useState("");
  const [instalacao, setInstalacao] = useState(estadoInstalacao);
  const [recusouInstalar, setRecusouInstalar] = useState(false);
  // session undefined = ainda lendo; null = servidor não mandou
  const [contaInfo, setContaInfo] = useState<{
    newEmail: string | null;
    session?: SessionInfo | null;
  }>({ newEmail: null });
  const rolagemIndice = useRef(0);
  const abriuPagina = useRef(false);
  const ultimaPagina = useRef<PaginaAjustes | null>(null);
  const focoSair = useFocoDeVolta(confirmSignOut);

  useEffect(() => {
    if (pagina) return;
    const guardar = () => { rolagemIndice.current = window.scrollY; };
    if (!abriuPagina.current) guardar();
    window.addEventListener("scroll", guardar, { passive: true });
    return () => window.removeEventListener("scroll", guardar);
  }, [pagina]);

  useEffect(() => {
    if (pagina) {
      abriuPagina.current = true;
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    } else if (abriuPagina.current) {
      const y = rolagemIndice.current;
      requestAnimationFrame(() =>
        window.scrollTo({ top: y, left: 0, behavior: "instant" }));
    }
  }, [pagina]);

  useEffect(() => {
    if (pagina) { ultimaPagina.current = pagina; return; }
    const destino = ultimaPagina.current;
    if (!destino) return;
    ultimaPagina.current = null;
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-ajustes-pagina="${destino}"]`)
        ?.focus({ preventScroll: true }));
  }, [pagina]);

  useEffect(() => {
    if (mode !== "supabase" || pagina !== "conta") return;
    let vivo = true;
    void fetchSession()
      .then(({ user, session }) => {
        if (!vivo) return;
        const pending = user?.new_email?.trim() || null;
        setContaInfo({
          newEmail:
            pending && pending.toLowerCase() !== user?.email?.trim().toLowerCase()
              ? pending
              : null,
          session: session ?? null,
        });
      })
      .catch(() => {
        if (vivo) setContaInfo({ newEmail: null, session: null });
      });
    return () => { vivo = false; };
  }, [mode, pagina]);

  useEffect(() => assinarInstalacao(() => setInstalacao(estadoInstalacao())), []);

  useEffect(() => {
    setTheme(themeChoice());
    setFontScale(fontScaleChoice());
    setNotifOn(notificationsOptedIn());
    setNotifPerm(notificationPermission());
  }, []);

  async function toggleNotifications(on: boolean) {
    if (demo) return; // demo não pede permissão nem grava opt-in de verdade
    if (on) {
      const permission = notificationPermission();
      if (permission === "unsupported" || permission === "denied") {
        setNotifPerm(permission);
        return;
      }
      if (permission === "default") {
        const result = await Notification.requestPermission();
        setNotifPerm(result);
        if (result !== "granted") return;
      }
    }
    setNotificationsOptIn(on);
    setNotifOn(on);
    setNotifPerm(notificationPermission());
  }

  const routine = data.settings.dayRoutine ?? {};
  const setRoutine = (patch: Partial<typeof routine>) =>
    update((d) => {
      d.settings.dayRoutine = { ...d.settings.dayRoutine, ...patch };
    });

  const syncLabel = demo
    ? "demo, nada é salvo"
    : mode === "demo"
      ? "neste aparelho, sem conta"
      : syncError
        ? "não sincronizou agora"
        : !online
          ? "sem conexão"
          : pendingSync
            ? "sincronizando…"
            : "";
  const syncTone =
    mode === "demo"
      ? "bg-[var(--butter-soft)] text-[var(--butter)]"
      : syncError
        ? "bg-[var(--rose-soft)] text-[var(--rose)]"
        : !online
          ? "bg-[var(--butter-soft)] text-[var(--butter)]"
          : pendingSync
            ? "bg-[var(--cream-soft)] text-[var(--muted)]"
            : "bg-[var(--mint-soft)] text-[var(--mint)]";

  const paginaConta = (
      <Grupo id="ajustes-conta" title="Conta" icon={UserCircle} accent="cream">
        <div className="flex items-center gap-3.5 px-4 py-3.5 sm:px-5">
          <span
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[var(--pencil)] bg-[var(--cream-soft)]"
            aria-hidden
          >
            {data.settings.name.trim() ? (
              <span className="font-hand text-[28px] leading-none">{data.settings.name.trim()[0].toUpperCase()}</span>
            ) : (
              <UserCircle size={30} className="text-[var(--ink)] opacity-75" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <label className="block">
              <span className="sr-only">Seu nome</span>
              <input
                className="font-hand min-h-11 w-full border-b-[1.5px] border-dashed border-[var(--pencil)] bg-transparent pb-1 text-[2rem] leading-none outline-none focus:border-solid"
                value={data.settings.name}
                placeholder="Seu nome"
                autoComplete="name"
                autoCapitalize="words"
                enterKeyHint="done"
                maxLength={40}
                onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                onChange={(e) => update((d) => (d.settings.name = e.target.value))}
                onBlur={(e) => {
                  const nome = e.target.value.trim();
                  if (nome !== e.target.value) update((d) => (d.settings.name = nome));
                  if (mode === "supabase" && nome) {
                    void authApi("update-name", { name: nome });
                  }
                }}
              />
            </label>
          </div>
          {demo && (
            <button type="button" className="btn-ghost min-h-11 shrink-0 px-3 text-sm" onClick={exitDemo}>
              Sair da demo
            </button>
          )}
        </div>

        {mode === "supabase" && (
          <ChangeEmailForm
            email={email}
            pending={contaInfo.newEmail}
            onRequested={(newEmail) => setContaInfo((info) => ({ ...info, newEmail }))}
          />
        )}
        {mode === "supabase" && <SetPasswordForm name={data.settings.name} email={email} />}
        {mode === "supabase" && <PasskeysForm />}
        {mode === "supabase" && (
          <AparelhosConectados
            session={contaInfo.session}
            onDone={(session) =>
              setContaInfo((info) => ({ ...info, session: session ?? info.session }))}
          />
        )}
        <Linha
          label="Sincronização"
          hint={mode === "demo" ? "Na demo nada sai deste aparelho." : "Mesmos dados em qualquer aparelho."}
        >
          {mode === "supabase" && online && !pendingSync && !syncError ? null : (
            <span className={`chip max-w-[52vw] px-2.5 py-1 text-center text-[13px] font-bold leading-tight ${syncTone}`} role="status">
              {syncLabel}
            </span>
          )}
        </Linha>
        {syncError && (
          <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
            <p className="flex min-w-0 flex-1 basis-52 items-start gap-1.5 text-sm font-semibold text-[var(--rose)]" role="alert">
              <Warning size={16} aria-hidden className="mt-0.5 shrink-0" />
              {syncError}
            </p>
            <button type="button" className="btn-ghost min-h-11 shrink-0 px-3 text-sm" onClick={retrySync}>
              Tentar de novo
            </button>
          </div>
        )}
        {mode === "supabase" && (
          <Linha
            empilha
            label="Sair da conta"
            hint={confirmSignOut ? "Sair neste aparelho? Seus dados ficam na conta." : "Só neste aparelho. Os dados ficam na conta."}
          >
            {confirmSignOut ? (
              <span className="flex w-full shrink-0 flex-wrap gap-2">
                <button type="button" className="btn min-h-11 flex-1 whitespace-nowrap px-3 text-sm sm:flex-none"
                  onClick={() => void signOut().then((ok) => { if (!ok) { focoSair.marcarVolta(); setConfirmSignOut(false); } })}>
                  Sair mesmo
                </button>
                <button type="button" className="btn-ghost min-h-11 flex-1 whitespace-nowrap px-3 text-sm sm:flex-none"
                  onClick={() => { focoSair.marcarVolta(); setConfirmSignOut(false); }}>
                  Ficar
                </button>
              </span>
            ) : (
              <button ref={focoSair.botaoRef} type="button" className="btn-ghost min-h-11 w-full shrink-0 whitespace-nowrap px-3 text-sm sm:w-auto" aria-expanded={false}
                onClick={() => setConfirmSignOut(true)}>
                Sair da conta
              </button>
            )}
          </Linha>
        )}
        <DeleteAccount mode={mode} demo={demo} signOut={signOut} embedded />
      </Grupo>
  );

  const paginaAparencia = (
      <Grupo id="ajustes-aparencia" title="Aparência" icon={Palette} accent="lavender"
        nota="Vale neste aparelho.">
        <Linha label="Tema" hint="Claro, escuro ou igual ao aparelho." empilha>
          <Segmentado
            label="Tema"
            value={theme}
            options={[
              { value: "claro", label: "Claro" },
              { value: "escuro", label: "Escuro" },
              { value: "auto", label: "Automático" },
            ]}
            onChange={(value, el) => {
              applyTheme(value, originFromElement(el));
              setTheme(value);
            }}
          />
        </Linha>
      </Grupo>
  );

  const paginaPreferencias = (
      <Grupo id="ajustes-preferencias" title="Preferências" icon={Gauge} accent="lavender">
        <Linha label="Tamanho da fonte" hint="Letra maior em todas as telas." empilha>
          <Segmentado
            label="Tamanho da fonte"
            value={fontScale}
            options={[
              { value: "normal", label: "Normal", labelSize: "0.875rem" },
              { value: "grande", label: "Grande", labelSize: "1rem" },
              { value: "maior", label: "Maior", labelSize: "1.125rem" },
            ]}
            onChange={(value) => {
              applyFontScale(value);
              setFontScale(value);
            }}
          />
        </Linha>
        <Linha
          empilha
          label="Layout da Hoje"
          hint={<>Cards da Hoje você arruma em <strong className="text-[var(--ink)]">Hoje → Personalizar</strong>.</>}
        >
          <button
            type="button"
            className="btn-ghost min-h-11 w-full shrink-0 whitespace-nowrap px-3 text-sm sm:w-auto"
            onClick={() => update((d) => { d.settings.widgets = normalizeWidgets(null); }, "Layout da Hoje restaurado")}
          >
            Restaurar layout da Hoje
          </button>
        </Linha>
      </Grupo>
  );

  const paginaSeuDia = (
      <Grupo id="ajustes-seu-dia" title="Seu dia" icon={Sun} accent="butter">
        <TimeField inline label="Acordo às" value={routine.wakeTime ?? ""}
          onChange={(wakeTime) => setRoutine({ wakeTime: wakeTime || undefined })} />
        <TimeField inline label="Durmo às" value={routine.sleepTime ?? ""}
          onChange={(sleepTime) => setRoutine({ sleepTime: sleepTime || undefined })} />
        <Linha
          label="Lembrete de manhã"
          hint="Resumo do dia ao acordar."
        >
          <ToggleNote on={routine.morningReminder === true} label="Lembrete de manhã"
            onToggle={() => {
              const on = routine.morningReminder !== true;
              setRoutine({ morningReminder: on });
              if (on && !notifOn) void toggleNotifications(true);
            }} />
        </Linha>
      </Grupo>
  );

  const paginaNotificacoes = (
      <Grupo id="ajustes-lembretes" title="Notificações" icon={Bell} accent="rose">
        <Linha
          label="Com o app aberto"
          hint={
            <>
              Contas, tarefas com hora e sequências em risco, num aviso só.
              {notifPerm === "denied" &&
                " O navegador bloqueou os avisos. Libere nas permissões dele."}
              {notifPerm === "unsupported" && " Este navegador não suporta avisos."}
            </>
          }
        >
          <span className="[&_.toggle-note:disabled]:!border-dashed [&_.toggle-note:disabled]:!bg-[var(--cream-soft)] [&_.toggle-note:disabled]:!opacity-100 [&_.toggle-note:disabled_.toggle-track]:!bg-[var(--surface)] [&_.toggle-note:disabled_.toggle-knob]:!bg-[var(--cream-soft)] [&_.toggle-note:disabled_.toggle-knob]:!shadow-none">
            <ToggleNote on={notifOn} label="Lembretes com o app aberto"
              disabled={demo || notifPerm === "unsupported"}
              onToggle={() => void toggleNotifications(!notifOn)} />
          </span>
        </Linha>
        {demo ? (
          <Linha label="Com o app fechado" hint="Na demo, fica desligado." />
        ) : (
          <PushSettings />
        )}
      </Grupo>
  );

  const paginaAreas = (
      <Grupo id="ajustes-areas" title="Áreas do app" icon={SquaresFour} accent="cream"
        nota="Desligar só esconde, não apaga. Hoje, Tarefas, Hábitos e Metas ficam sempre.">
        <ul className="divide-y divide-dashed divide-[var(--pencil)]">
          {AREAS.map(({ key, label, effect, icon }) => (
            <li key={key}>
              <Linha label={label} hint={effect} icon={icon}>
                <ToggleNote on={data.settings.modules[key] === true} label={`Área ${label}`}
                  onToggle={() => update((d) => (d.settings.modules[key] = !d.settings.modules[key]))} />
              </Linha>
            </li>
          ))}
          <li>
            <Linha label="Contador de água" hint="Copos do dia em Hábitos e na Hoje." icon={Drop}>
              <ToggleNote on={isWaterEnabled(data)} label="Contador de água"
                onToggle={() => update((d) => { d.settings.waterEnabled = !isWaterEnabled(d); })} />
            </Linha>
          </li>
        </ul>
      </Grupo>
  );

  const opcoesInstalacao = [
    {
      id: "android",
      label: "Android",
      hint: "No Chrome, toque no menu ⋮ e escolha “Instalar app” ou “Adicionar à tela inicial”.",
    },
    {
      id: "ios",
      label: "iPhone",
      hint: "No Safari, toque em Compartilhar e escolha “Adicionar à Tela de Início”.",
    },
    {
      id: "pc",
      label: "PC",
      hint: "No menu do Chrome ou do Edge, escolha “Instalar app”. No Safari do Mac: Arquivo → “Adicionar ao Dock”.",
    },
  ] as const;
  const instalacaoAtual = opcoesInstalacao.find((opcao) => opcao.id === instalacao.plataforma)!;

  const paginaInstalar = (
      <Grupo id="ajustes-instalar" title="Instalar app" icon={DownloadSimple} accent="butter">
        {instalacao.instalado ? (
          <Linha label="Já instalado" hint="Já está como app neste aparelho." />
        ) : (
          <Linha
            empilha={instalacao.podeInstalar}
            label={`${instalacaoAtual.label} · neste aparelho`}
            hint={instalacao.podeInstalar
              ? "Abre como app, sem a barra do navegador."
              : instalacaoAtual.hint}
          >
            {instalacao.podeInstalar && (
              <button type="button" className="btn min-h-11 w-full shrink-0 justify-center px-4 text-sm sm:w-auto"
                onClick={() => void pedirInstalacao().then((r) => setRecusouInstalar(r === "dismissed"))}>
                Instalar agora
              </button>
            )}
          </Linha>
        )}
        {recusouInstalar && !instalacao.instalado && !instalacao.podeInstalar && (
          <Linha label="Agora não" hint="Dá pra voltar aqui depois." />
        )}
      </Grupo>
  );

  const paginas: Record<PaginaAjustes, ReactNode> = {
    conta: paginaConta, preferencias: paginaPreferencias, notificacoes: paginaNotificacoes,
    areas: paginaAreas, aparencia: paginaAparencia, seudia: paginaSeuDia, instalar: paginaInstalar,
  };
  const termos = semAcento(busca.trim()).split(/\s+/).filter(Boolean);
  const grupos = INDICE.map((g) => ({
    ...g,
    itens: g.itens.filter((i) => {
      const texto = semAcento(`${i.label} ${i.desc} ${i.busca}`);
      return termos.every((t) => texto.includes(t));
    }),
  })).filter((g) => g.itens.length > 0);

  if (pagina) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-5">
        <button type="button" autoFocus onClick={() => setPagina(null)}
          className="font-hand inline-flex min-h-11 items-center gap-1 px-1 text-xl leading-none text-[var(--muted)] hover:text-[var(--ink)]">
          <CaretLeft size={18} aria-hidden /> Ajustes
        </button>
        {paginas[pagina]}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-7">
      <PageHeader title="Ajustes" subtitle="Conta, avisos, tema e áreas do app." />
      <label className="relative block">
        <span className="sr-only">Buscar nos ajustes</span>
        <MagnifyingGlass size={19} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 opacity-60" />
        <input className="input min-h-12 !pl-11" type="search" enterKeyHint="search"
          autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
          placeholder="Buscar nos ajustes…" value={busca}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape" && busca) { e.preventDefault(); setBusca(""); }
          }}
          onChange={(e) => setBusca(e.target.value)} />
      </label>
      {grupos.length === 0 && (
        <p className="px-1 text-[15px] font-semibold text-[var(--muted)]">
          Nada com “{busca.trim()}”. Tente “tema” ou “senha”.
        </p>
      )}
      {grupos.map((g) => (
        <section key={g.grupo} aria-label={g.grupo}>
          <h2 className="font-hand mb-2 px-1 text-[1.15rem] leading-none">
            <span className="marker">{g.grupo}</span>
          </h2>
          <div className="card divide-y divide-dashed divide-[var(--pencil)] !p-0">
            {g.itens.map(({ pagina: destino, label, desc, icon: Icon }) => {
              const jaInstalado = destino === "instalar" && instalacao.instalado;
              return (
              <button key={destino} type="button" data-ajustes-pagina={destino} disabled={jaInstalado} onClick={() => setPagina(destino)}
                className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors [border-radius:225px_12px_255px_12px/12px_255px_12px_225px] enabled:hover:bg-[var(--surface)] disabled:cursor-default disabled:opacity-60 sm:px-5">
                <span className="flex w-6 shrink-0 items-center justify-center" aria-hidden>
                  <Icon size={21} className="text-[var(--ink)] opacity-75" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold leading-snug">{label}</span>
                  <span className="mt-0.5 block text-[13px] font-semibold leading-snug text-[var(--muted)]">{jaInstalado ? "Já instalado neste aparelho." : desc}</span>
                </span>
                {!jaInstalado && <CaretRight size={17} aria-hidden className="shrink-0 opacity-60" />}
              </button>
              );
            })}
          </div>
        </section>
      ))}
      <footer className="px-1 text-center text-[13px] font-semibold text-[var(--muted)]">
        Polenca Control · {friendlyVersion(process.env.NEXT_PUBLIC_POLENCA_BUILD)}
      </footer>
    </div>
  );
}

function SetPasswordForm({ name, email }: { name: string; email: string | null }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const foco = useFocoDeVolta(open);
  const strength = passwordStrength(password);

  if (!open) {
    return (
      <Linha
        empilha
        label="Senha"
        hint={done ? "Senha salva." : "Pra entrar sem o link do e-mail."}
      >
        <button ref={foco.botaoRef} type="button" className="btn-ghost min-h-11 w-full shrink-0 whitespace-nowrap px-3 text-sm sm:w-auto" aria-expanded={false}
          onClick={() => { setOpen(true); setDone(false); }}>
          Definir ou alterar senha
          <CaretRight size={15} aria-hidden className="shrink-0 opacity-70" />
        </button>
      </Linha>
    );
  }

  return (
    <form
      className="space-y-3 px-4 py-4 sm:px-5"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const invalid = validateNewPassword(password);
        if (invalid) { setError(invalid); return; }
        if (!current) { setError("Digite sua senha atual. Sem senha ainda? Use Esqueci a senha na tela de entrar."); return; }
        if (captchaEnabled && !captchaToken) { setError("Complete a verificação anti-robô pra continuar."); return; }
        setBusy(true); setError(null);
        try {
          if (!email) { setError("Não achei o e-mail da conta. Saia e entre de novo."); return; }
          const nome = name.trim();
          const { error: err } = await authApi("update-password", {
            currentPassword: current, password,
            name: nome || undefined,
            captchaToken: captchaToken ?? undefined,
          });
          if (err) {
            setError(/invalid login credentials/i.test(err)
              ? "Senha atual não confere."
              : translateAuthError(err, "senha"));
            return;
          }
          else { setCurrent(""); setPassword(""); foco.marcarVolta(); setOpen(false); setDone(true); }
        } catch (err) {
          setError(translateAuthError(err instanceof Error ? err.message : "", "senha"));
        } finally {
          setBusy(false);
          if (captchaEnabled) setCaptchaReset((n) => n + 1);
        }
      }}
    >
      <p className="text-[15px] font-bold leading-snug">Senha da conta</p>
      <label className="block text-sm font-semibold">
        Senha atual
        <input type="password" required autoComplete="current-password" enterKeyHint="next"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "senha-erro" : undefined}
          className="input mt-1 min-h-12" placeholder="Sua senha atual" value={current}
          onChange={(e) => { setCurrent(e.target.value); if (error) setError(null); }} />
      </label>
      <label className="block text-sm font-semibold">
        Nova senha
        <span className="relative mt-1 block">
            <input type={visible ? "text" : "password"} required autoComplete="new-password" enterKeyHint="go"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "senha-erro senha-forca" : "senha-forca"}
              className="input min-h-12 !pr-24" placeholder="Crie uma senha" value={password} autoFocus
              onChange={(e) => { setPassword(e.target.value); if (error) setError(null); }} />
            <button type="button" aria-pressed={visible}
              aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
              onClick={() => setVisible((v) => !v)}
              className="font-hand absolute right-2 top-1/2 flex min-h-11 -translate-y-1/2 items-center px-2 text-lg leading-none text-[var(--muted)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4">
              {visible ? "ocultar" : "mostrar"}
            </button>
        </span>
        <span id="senha-forca" className="field-hint block" aria-live="polite">
          {password ? `Força: ${strength.label}. ` : ""}{strength.hint}
        </span>
      </label>
      <Turnstile resetSignal={captchaReset} onToken={setCaptchaToken} />
      {error && <p id="senha-erro" className="text-sm font-bold text-[var(--rose)]" role="alert">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className="btn min-h-12 flex-1 basis-44 justify-center text-base sm:flex-none sm:px-6" disabled={busy}>
           {busy ? "Salvando…" : "Salvar senha"}
        </button>
        <button type="button" className="min-h-11 px-3 text-sm font-bold text-[var(--muted)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4"
          onClick={() => { foco.marcarVolta(); setOpen(false); setError(null); setCurrent(""); setPassword(""); setVisible(false); }}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

/* criar/remover passkey pede a senha atual */
function PasskeysForm() {
  const [open, setOpen] = useState(false);
  const [suporta, setSuporta] = useState<boolean | null>(null);
  const [lista, setLista] = useState<PasskeyInfo[] | null>(null);
  const [senha, setSenha] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [removendo, setRemovendo] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const foco = useFocoDeVolta(open);

  useEffect(() => { setSuporta(passkeySupported()); }, []);

  async function recarregar() {
    const result = await listarPasskeys();
    if (result.ok) setLista(result.passkeys ?? []);
    else {
      setLista([]);
      setError(result.error);
    }
  }

  useEffect(() => {
    if (open && lista === null) void recarregar();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) {
    return (
      <Linha
        empilha
        label="Passkey"
        hint={suporta === false
          ? "Este navegador não suporta passkey. A senha continua valendo."
          : "Entrar com biometria ou PIN do aparelho, sem digitar a senha."}
      >
        {suporta !== false && (
          <button ref={foco.botaoRef} type="button" className="btn-ghost min-h-11 w-full shrink-0 whitespace-nowrap px-3 text-sm sm:w-auto" aria-expanded={false}
            onClick={() => { setOpen(true); setAviso(null); }}>
            Gerenciar passkeys
            <CaretRight size={15} aria-hidden className="shrink-0 opacity-70" />
          </button>
        )}
      </Linha>
    );
  }

  const dataCurta = (iso: string | null) => {
    if (!iso) return null;
    const data = new Date(iso);
    if (Number.isNaN(data.getTime())) return null;
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit", month: "2-digit", year: "numeric",
    }).format(data);
  };

  async function criar() {
    if (busy) return;
    if (!senha) { setError("Digite sua senha atual pra criar a passkey."); return; }
    if (captchaEnabled && !captchaToken) {
      setError("Complete a verificação anti-robô pra continuar.");
      return;
    }
    setBusy(true); setError(null); setAviso(null);
    try {
      const result = await criarPasskey({
        currentPassword: senha,
        captchaToken: captchaToken ?? undefined,
      });
      if (!result.ok) { setError(result.error); return; }
      setSenha("");
      setAviso("Passkey criada neste aparelho. Na próxima entrada, use Entrar com passkey.");
      await recarregar();
    } finally {
      setBusy(false);
      if (captchaEnabled) setCaptchaReset((n) => n + 1);
    }
  }

  async function remover(passkeyId: string) {
    if (busy) return;
    if (!senha) { setError("Digite sua senha atual pra remover a passkey."); return; }
    if (captchaEnabled && !captchaToken) {
      setError("Complete a verificação anti-robô pra continuar.");
      return;
    }
    setBusy(true); setError(null); setAviso(null);
    try {
      const result = await removerPasskey({
        passkeyId,
        currentPassword: senha,
        captchaToken: captchaToken ?? undefined,
      });
      if (!result.ok) { setError(result.error); return; }
      setSenha("");
      setRemovendo(null);
      setAviso("Passkey removida. Ela não entra mais nesta conta.");
      await recarregar();
    } finally {
      setBusy(false);
      if (captchaEnabled) setCaptchaReset((n) => n + 1);
    }
  }

  return (
    <div className="space-y-3 px-4 py-4 sm:px-5" aria-busy={busy}>
      <p className="text-[15px] font-bold leading-snug">Passkeys</p>
      <p className="text-sm font-semibold leading-relaxed text-[var(--muted)]">
        A senha continua valendo. Criar ou remover pede a senha atual.
      </p>
      {lista === null ? (
        <p className="text-sm font-semibold text-[var(--muted)]" role="status">
          Lendo suas passkeys…
        </p>
      ) : lista.length === 0 ? (
        <p className="text-sm font-semibold leading-relaxed text-[var(--muted)]">
          Nenhuma passkey ainda.
        </p>
      ) : (
        <ul className="divide-y divide-dashed divide-[var(--pencil)]">
          {lista.map((passkey) => {
            const criada = dataCurta(passkey.created_at);
            const usada = dataCurta(passkey.last_used_at);
            return (
              <li key={passkey.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="break-words text-[15px] font-bold leading-snug">
                    {passkey.friendly_name?.trim() || "Passkey"}
                  </p>
                  <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[var(--muted)]">
                    {criada && <>criada em <span className="num">{criada}</span></>}
                    {criada && usada && " · "}
                    {usada && <>último uso em <span className="num">{usada}</span></>}
                  </p>
                </div>
                {removendo === passkey.id ? (
                  <span className="flex shrink-0 flex-wrap gap-2">
                    <button type="button" className="btn min-h-11 whitespace-nowrap px-3 text-sm" disabled={busy}
                      onClick={() => void remover(passkey.id)}>
                      {busy ? "Removendo…" : "Remover mesmo"}
                    </button>
                    <button type="button" className="btn-ghost min-h-11 whitespace-nowrap px-3 text-sm" disabled={busy}
                      onClick={() => setRemovendo(null)}>
                      Voltar
                    </button>
                  </span>
                ) : (
                  <button type="button" className="btn-ghost min-h-11 shrink-0 whitespace-nowrap px-3 text-sm" disabled={busy}
                    onClick={() => { setRemovendo(passkey.id); setError(null); setAviso(null); }}>
                    Remover
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <label className="block text-sm font-semibold">
        Senha atual
        <input type="password" autoComplete="current-password" enterKeyHint="go"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "passkey-erro" : undefined}
          className="input mt-1 min-h-12" placeholder="Sua senha atual" value={senha}
          onChange={(e) => { setSenha(e.target.value); if (error) setError(null); }} />
      </label>
      <Turnstile resetSignal={captchaReset} onToken={setCaptchaToken} />
      {error && <p id="passkey-erro" className="text-sm font-bold text-[var(--rose)]" role="alert">{error}</p>}
      {aviso && <p className="text-sm font-bold text-[var(--mint)]" role="status">{aviso}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn min-h-12 flex-1 basis-52 justify-center text-base sm:flex-none sm:px-6" disabled={busy}
          onClick={() => void criar()}>
          {busy ? "Aguarde…" : "Criar passkey neste aparelho"}
        </button>
        <button type="button" className="min-h-11 px-3 text-sm font-bold text-[var(--muted)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4"
          onClick={() => {
            foco.marcarVolta();
            setOpen(false); setError(null); setSenha(""); setRemovendo(null);
          }}>
          Fechar
        </button>
      </div>
    </div>
  );
}

function ChangeEmailForm({
  email,
  pending,
  onRequested,
}: {
  email: string | null;
  pending: string | null;
  onRequested: (newEmail: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const foco = useFocoDeVolta(open);

  if (!open) {
    return (
      <Linha
        empilha
        label="E-mail"
        hint={
          pending
            ? `Confirmação pendente pra ${pending}. Confira o e-mail novo e o atual (${email ?? ""}); até confirmar, vale o atual.`
            : email ?? "Usado pra entrar e recuperar a senha."
        }
      >
        <button ref={foco.botaoRef} type="button" className="btn-ghost min-h-11 w-full shrink-0 whitespace-nowrap px-3 text-sm sm:w-auto" aria-expanded={false}
          onClick={() => setOpen(true)}>
          Trocar e-mail
          <CaretRight size={15} aria-hidden className="shrink-0 opacity-70" />
        </button>
      </Linha>
    );
  }

  return (
    <form
      className="space-y-3 px-4 py-4 sm:px-5"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !email) return;
        const invalid = validateEmailChange(email, next, password);
        if (invalid) { setError(invalid); return; }
        if (captchaEnabled && !captchaToken) { setError("Complete a verificação anti-robô pra continuar."); return; }
        setBusy(true); setError(null);
        try {
          const { user, error: err } = await authApi("change-email", {
            email: next.trim(), currentPassword: password,
            captchaToken: captchaToken ?? undefined,
          });
          if (err) {
            setError(/invalid login credentials/i.test(err)
              ? "Senha atual não confere. Se ainda não tem senha, defina uma em Senha, acima."
              : translateAuthError(err, "email"));
            return;
          }
          else {
            const pending = user?.new_email?.trim() || null;
            onRequested(
              pending && pending.toLowerCase() !== email.trim().toLowerCase()
                ? pending
                : null,
            );
            setNext(""); setPassword(""); foco.marcarVolta(); setOpen(false);
          }
        } catch (err) {
          setError(translateAuthError(err instanceof Error ? err.message : "", "email"));
        } finally {
          setBusy(false);
          if (captchaEnabled) setCaptchaReset((n) => n + 1);
        }
      }}
    >
      <p className="text-[15px] font-bold leading-snug">Trocar e-mail</p>
      <p className="text-sm font-semibold leading-relaxed text-[var(--muted)]">
        Informe o e-mail novo e confirme com sua senha atual.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          E-mail novo
          <input type="email" required autoComplete="email" inputMode="email" enterKeyHint="next"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "trocar-email-erro" : undefined}
            className="input mt-1 min-h-12" placeholder="voce@exemplo.com" value={next} autoFocus
            onChange={(e) => { setNext(e.target.value); if (error) setError(null); }} />
        </label>
        <label className="block text-sm font-semibold">
          Senha atual
          <input type="password" required autoComplete="current-password" enterKeyHint="go"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "trocar-email-erro" : undefined}
            className="input mt-1 min-h-12" placeholder="Sua senha atual" value={password}
            onChange={(e) => { setPassword(e.target.value); if (error) setError(null); }} />
        </label>
      </div>
      <Turnstile resetSignal={captchaReset} onToken={setCaptchaToken} />
      {error && <p id="trocar-email-erro" className="text-sm font-bold text-[var(--rose)]" role="alert">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className="btn min-h-12 flex-1 basis-44 justify-center text-base sm:flex-none sm:px-6" disabled={busy}>
          {busy ? "Pedindo…" : "Pedir a troca"}
        </button>
        <button type="button" className="min-h-11 px-3 text-sm font-bold text-[var(--muted)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4"
          onClick={() => { foco.marcarVolta(); setOpen(false); setError(null); setNext(""); setPassword(""); }}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function AparelhosConectados({
  session,
  onDone,
}: {
  session?: SessionInfo | null;
  onDone?: (session: SessionInfo | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [lista, setLista] = useState<DeviceInfo[] | null>(null);
  const [erroLista, setErroLista] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const foco = useFocoDeVolta(open);

  async function carregar() {
    setErroLista(null);
    try {
      const { devices, error: err } = await authApi("devices");
      if (err || !devices) {
        setLista([]);
        setErroLista("Não consegui ler os aparelhos agora.");
      } else {
        setLista(devices);
      }
    } catch {
      setLista([]);
      setErroLista("Não consegui ler os aparelhos agora.");
    }
  }

  useEffect(() => {
    if (open && lista === null) void carregar();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) {
    return (
      <Linha
        empilha
        label="Aparelhos conectados"
        hint="Aparelhos que já entraram nesta conta."
      >
        <button ref={foco.botaoRef} type="button" className="btn-ghost min-h-11 w-full shrink-0 whitespace-nowrap px-3 text-sm sm:w-auto" aria-expanded={false} aria-controls="aparelhos-conectados"
          onClick={() => setOpen(true)}>
          Ver aparelhos
          <CaretRight size={15} aria-hidden className="shrink-0 opacity-70" />
        </button>
      </Linha>
    );
  }

  const entrou = formatSessionMoment(session?.authenticatedAt);
  const atividade = formatSessionMoment(session?.lastActivityAt);
  const expira = formatSessionMoment(session?.expiresAt);
  const momento = (texto: string) => (
    <span className="font-hand text-[15px] leading-none">{texto}</span>
  );
  const dataAparelho = (iso: string) => {
    const data = new Date(iso);
    if (Number.isNaN(data.getTime())) return null;
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    }).format(data);
  };

  return (
    <div id="aparelhos-conectados" className="space-y-3 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-[15px] font-bold leading-snug">
          Aparelhos conectados
        </p>
        <button type="button" className="min-h-11 px-3 text-sm font-bold text-[var(--muted)] underline decoration-dotted decoration-[var(--pencil)] underline-offset-4" aria-expanded={true} aria-controls="aparelhos-conectados"
          onClick={() => { foco.marcarVolta(); setOpen(false); setConfirm(false); }}>
          Fechar
        </button>
      </div>

      <div>
        <p className="text-sm font-bold leading-snug">Este aparelho</p>
        <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[var(--muted)]">
          {session === undefined ? (
            "Lendo esta sessão…"
          ) : !session || !entrou ? (
            "Não consegui ler os dados desta sessão agora."
          ) : (
            <>
              Entrou {momento(entrou)}
              {atividade && <> · última atividade {momento(atividade)}</>}
              {expira && (
                <>
                  {" "}· pede senha de novo {momento(expira)} (antes disso,{" "}
                  {momento("2h")} sem uso trava e {momento("12h")} sai)
                </>
              )}
              .
            </>
          )}
        </p>
      </div>

      <div>
        <p className="text-sm font-bold leading-snug">Aparelhos que já entraram</p>
        {lista === null ? (
          <p className="mt-1 text-[13px] font-semibold text-[var(--muted)]" role="status">
            Lendo os aparelhos…
          </p>
        ) : erroLista ? (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <p className="min-w-0 flex-1 basis-48 text-[13px] font-semibold text-[var(--rose)]" role="alert">
              {erroLista}
            </p>
            <button type="button" className="btn-ghost min-h-11 shrink-0 px-3 text-sm"
              onClick={() => { setLista(null); void carregar(); }}>
              Tentar de novo
            </button>
          </div>
        ) : lista.length === 0 ? (
          <p className="mt-1 text-[13px] font-semibold leading-snug text-[var(--muted)]">
            Nenhum aparelho registrado ainda. O registro começa no próximo login.
          </p>
        ) : (
          <ul className="mt-1 divide-y divide-dashed divide-[var(--pencil)]">
            {lista.map((aparelho, i) => {
              const primeiro = dataAparelho(aparelho.primeiroEm);
              const ultimo = dataAparelho(aparelho.ultimoEm);
              return (
                <li key={`${aparelho.resumo}-${aparelho.primeiroEm}-${i}`} className="py-2.5">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-bold leading-snug">
                    {aparelho.resumo}
                    {aparelho.atual && (
                      <span className="chip bg-[var(--mint-soft)] px-2 py-0.5 text-[13px] font-bold text-[var(--mint)]">
                        este aparelho
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[var(--muted)]">
                    {ultimo && <>Último acesso {momento(ultimo)}</>}
                    {primeiro && primeiro !== ultimo && (
                      <> · primeira vez {momento(primeiro)}</>
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-[13px] font-semibold leading-snug text-[var(--muted)]">
          A lista mostra quem já entrou; ela não diz quais seguem conectados agora.
        </p>
      </div>

      <div className="border-t border-dashed border-[var(--pencil)] pt-3">
        <p className="text-sm font-bold leading-snug">Outros aparelhos</p>
        <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[var(--muted)]" role={error ? "alert" : undefined}>
          {error ??
            (done
              ? "Outros aparelhos desconectados. Pode demorar um pouco lá."
              : "Desconecta todos os outros de uma vez. Este continua logado.")}
        </p>
        {confirm ? (
          <span className="mt-2 flex w-full flex-wrap gap-2">
            <button type="button" className="btn min-h-11 flex-1 whitespace-nowrap px-3 text-sm sm:flex-none" disabled={busy}
              onClick={async () => {
                if (busy) return;
                setBusy(true); setError(null);
                try {
                  const { error: err, session: nova } = await authApi("signout-others");
                  if (err) setError("Não deu pra desconectar agora. Tente de novo.");
                  else { setDone(true); onDone?.(nova ?? null); }
                } catch {
                  setError("Não deu pra desconectar agora. Tente de novo.");
                } finally {
                  setBusy(false); setConfirm(false);
                }
              }}>
              {busy ? "Desconectando…" : "Desconectar os outros"}
            </button>
            <button type="button" className="btn-ghost min-h-11 flex-1 whitespace-nowrap px-3 text-sm sm:flex-none" disabled={busy}
              onClick={() => setConfirm(false)}>
              Voltar
            </button>
          </span>
        ) : (
          <button type="button" className="btn-ghost mt-2 min-h-11 w-full whitespace-nowrap px-3 text-sm sm:w-auto" aria-expanded={false}
            onClick={() => { setConfirm(true); setDone(false); setError(null); }}>
            Sair dos outros aparelhos
          </button>
        )}
      </div>
    </div>
  );
}
