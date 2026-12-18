// só hash HMAC no banco, nunca IP/UA cru; alerta nunca bloqueia o login
import { createHmac } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { sendNotification, setVapidDetails } from "web-push";
import { after } from "next/server";
import { clientIp } from "./rate-limit-server";
import { isAllowedPushEndpoint } from "./push-endpoint";
import {
  enviarWebhookAlerta, registrarSeguranca,
} from "./auditoria-servidor";

export type TipoAcesso =
  | "login" | "link" | "recuperacao"
  // rede muda sozinha no celular: em sessão que já existia, só aparelho novo alerta
  | "reauth" | "desbloqueio"
  | "cadastro";

export type TipoMudancaSeguranca =
  | "senha_alterada" | "email_alterado" | "sessoes_revogadas" | "recuperacao_concluida";

export interface AparelhoConhecido {
  aparelhoHash: string;
  redeHash: string;
  ultimoAlertaEm: string | null;
}

export interface AparelhoDetalhe {
  aparelhoHash: string;
  resumo: string;
  primeiroEm: string;
  ultimoEm: string;
}

export interface AparelhoDaConta {
  resumo: string;
  primeiroEm: string;
  ultimoEm: string;
  atual: boolean;
}

export interface LojaAparelhos {
  listar(userId: string): Promise<AparelhoConhecido[]>;
  listarDetalhes?(userId: string): Promise<AparelhoDetalhe[]>;
  registrar(userId: string, aparelho: {
    aparelhoHash: string;
    redeHash: string;
    resumo: string;
    alertou: boolean;
  }): Promise<void>;
  inscricoesPush(userId: string): Promise<
    { endpoint: string; p256dh: string; auth: string }[]
  >;
  removerInscricao(endpoint: string): Promise<void>;
}

export interface Aviso {
  titulo: string;
  corpo: string;
  tag: string;
}

export interface DependenciasAlerta {
  loja: LojaAparelhos;
  enviarPush: (
    inscricao: { endpoint: string; p256dh: string; auth: string },
    aviso: Aviso,
  ) => Promise<void>;
  enviarWebhook: (titulo: string, corpo: string) => Promise<boolean>;
  segredo: string;
  cooldownMs: number;
  agora: () => number;
}

export type ResultadoAlerta =
  | "primeiro" | "conhecido" | "alertou" | "silenciado" | "indisponivel";

export function resumirAparelho(userAgent: string | null): string {
  const ua = (userAgent ?? "").slice(0, 512);
  const navegador =
    /Edg\//.test(ua) ? "Edge"
    : /OPR\/|Opera/.test(ua) ? "Opera"
    : /SamsungBrowser/.test(ua) ? "Samsung Internet"
    : /Firefox\/|FxiOS/.test(ua) ? "Firefox"
    : /CriOS|Chrome\//.test(ua) ? "Chrome"
    : /Safari\//.test(ua) ? "Safari"
    : "Navegador";
  const sistema =
    /Android/.test(ua) ? "Android"
    : /iPhone/.test(ua) ? "iPhone"
    : /iPad/.test(ua) ? "iPad"
    : /Windows/.test(ua) ? "Windows"
    : /CrOS/.test(ua) ? "ChromeOS"
    : /Macintosh|Mac OS/.test(ua) ? "Mac"
    : /Linux/.test(ua) ? "Linux"
    : "aparelho desconhecido";
  return sistema === "aparelho desconhecido"
    ? navegador
    : `${navegador} no ${sistema}`;
}

// UA pro hash sem número nenhum, senão toda atualização vira "aparelho novo"
function normalizarUa(userAgent: string | null): string {
  return (userAgent ?? "")
    .slice(0, 512)
    .toLowerCase()
    .replace(/\d+(\.\d+)*/g, "x")
    .replace(/\s+/g, " ")
    .trim() || "sem-ua";
}

function hmac(segredo: string, rotulo: string, valor: string): string {
  return createHmac("sha256", segredo)
    .update(`polenca-alerta-login:v1:${rotulo}:${valor}`)
    .digest("hex")
    .slice(0, 32);
}

export const hashAparelho = (segredo: string, userAgent: string | null) =>
  hmac(segredo, "aparelho", normalizarUa(userAgent));

export const hashRede = (segredo: string, ip: string) =>
  hmac(segredo, "rede", ip);

function horaTexto(agora: number): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(new Date(agora));
}

async function avisar(
  deps: DependenciasAlerta,
  userId: string,
  aviso: Aviso,
): Promise<number> {
  let entregues = 0;
  try {
    const inscricoes = (await deps.loja.inscricoesPush(userId)).slice(0, 10);
    await Promise.all(inscricoes.map(async (inscricao) => {
      if (!isAllowedPushEndpoint(inscricao.endpoint)) return;
      try {
        await deps.enviarPush(inscricao, aviso);
        entregues += 1;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await deps.loja.removerInscricao(inscricao.endpoint).catch(() => undefined);
        }
      }
    }));
  } catch {
  }
  await deps.enviarWebhook(aviso.titulo, aviso.corpo).catch(() => false);
  return entregues;
}

const TEXTOS: Record<TipoAcesso, string> = {
  login: "entrou na sua conta",
  link: "entrou pelo link do e-mail",
  recuperacao: "entrou pelo link de recuperação de senha",
  reauth: "confirmou a senha",
  desbloqueio: "destravou a sessão",
  cadastro: "criou a conta",
};

// nunca lança: falha vira "indisponivel" no log e o auth segue
export async function avaliarAcesso(
  deps: DependenciasAlerta,
  entrada: { userId: string; tipo: TipoAcesso; request: Request },
): Promise<ResultadoAlerta> {
  try {
    const ua = entrada.request.headers.get("user-agent");
    const aparelhoHash = hashAparelho(deps.segredo, ua);
    const redeHash = hashRede(deps.segredo, clientIp(entrada.request));
    const resumo = resumirAparelho(ua);
    const conhecidos = await deps.loja.listar(entrada.userId);
    const registrar = (alertou: boolean) =>
      deps.loja.registrar(entrada.userId, {
        aparelhoHash, redeHash, resumo, alertou,
      });

    if (conhecidos.length === 0 || entrada.tipo === "cadastro") {
      await registrar(false);
      registrarSeguranca({
        evento: "alerta_login", resultado: "primeiro", acao: entrada.tipo,
      });
      return "primeiro";
    }

    const aparelhoNovo = !conhecidos.some((c) => c.aparelhoHash === aparelhoHash);
    const redeNova = !conhecidos.some((c) => c.redeHash === redeHash);
    const soAparelho = entrada.tipo === "reauth" || entrada.tipo === "desbloqueio";
    const estranho = aparelhoNovo || (!soAparelho && redeNova);

    if (!estranho) {
      await registrar(false);
      return "conhecido";
    }

    const agora = deps.agora();
    const ultimoAlerta = Math.max(
      0,
      ...conhecidos.map((c) =>
        c.ultimoAlertaEm ? Date.parse(c.ultimoAlertaEm) || 0 : 0),
    );
    const resultado = aparelhoNovo && redeNova
      ? "novo_aparelho_e_rede"
      : aparelhoNovo ? "novo_aparelho" : "nova_rede";

    if (agora - ultimoAlerta < deps.cooldownMs) {
      await registrar(false);
      registrarSeguranca({
        evento: "alerta_login", resultado: "silenciado",
        acao: entrada.tipo, detalhe: resultado,
      });
      return "silenciado";
    }

    const oQue = aparelhoNovo && redeNova
      ? "um aparelho e uma rede novos"
      : aparelhoNovo ? "um aparelho novo" : "uma rede nova";
    await avisar(deps, entrada.userId, {
      titulo: "Login estranho no Polenca?",
      corpo:
        `${resumo} ${TEXTOS[entrada.tipo]} de ${oQue}, ` +
        `${horaTexto(agora)}. Se não foi você, troca a senha e ` +
        `derruba os outros aparelhos em Ajustes → Conta.`,
      tag: "polenca-alerta-login",
    });
    await registrar(true);
    registrarSeguranca({
      evento: "alerta_login", resultado, acao: entrada.tipo,
    });
    return "alertou";
  } catch {
    registrarSeguranca({
      evento: "alerta_login", resultado: "indisponivel", acao: entrada.tipo,
    });
    return "indisponivel";
  }
}

const TEXTOS_MUDANCA: Record<TipoMudancaSeguranca, Aviso> = {
  senha_alterada: {
    titulo: "Senha do Polenca alterada",
    corpo: "A senha da sua conta acabou de ser trocada. Se não foi você, entra pelo link de recuperação e troca de novo.",
    tag: "polenca-alerta-senha",
  },
  email_alterado: {
    titulo: "Troca de e-mail pedida no Polenca",
    corpo: "Pediram pra trocar o e-mail da sua conta. A confirmação chega nos dois e-mails; se não foi você, não confirma e troca a senha.",
    tag: "polenca-alerta-email",
  },
  sessoes_revogadas: {
    titulo: "Outros aparelhos derrubados",
    corpo: "As outras sessões da sua conta foram encerradas. Se não foi você, troca a senha agora.",
    tag: "polenca-alerta-sessoes",
  },
  recuperacao_concluida: {
    titulo: "Senha redefinida pelo link",
    corpo: "A senha da sua conta foi redefinida pelo link de recuperação. Se não foi você, troca a senha e derruba os outros aparelhos.",
    tag: "polenca-alerta-senha",
  },
};

// mudança de segurança sempre avisa; teto anti-spam é o cooldown por tipo
const ultimoAvisoMudanca = new Map<string, number>();

export async function avisarMudancaSeguranca(
  deps: DependenciasAlerta,
  entrada: { userId: string; tipo: TipoMudancaSeguranca },
): Promise<boolean> {
  try {
    const chave = `${entrada.userId}:${entrada.tipo}`;
    const agora = deps.agora();
    if (agora - (ultimoAvisoMudanca.get(chave) ?? 0) < 10 * 60_000) return false;
    ultimoAvisoMudanca.set(chave, agora);
    await avisar(deps, entrada.userId, TEXTOS_MUDANCA[entrada.tipo]);
    registrarSeguranca({
      evento: "alerta_login", resultado: "ok", acao: entrada.tipo,
    });
    return true;
  } catch {
    return false;
  }
}

// nada aqui promete "conectado agora": o Auth não entrega sessões vivas
export function agruparAparelhos(
  detalhes: AparelhoDetalhe[],
  aparelhoAtualHash: string,
): AparelhoDaConta[] {
  const porAparelho = new Map<string, AparelhoDaConta>();
  for (const detalhe of detalhes) {
    const atual = porAparelho.get(detalhe.aparelhoHash);
    if (!atual) {
      porAparelho.set(detalhe.aparelhoHash, {
        resumo: detalhe.resumo || "Aparelho",
        primeiroEm: detalhe.primeiroEm,
        ultimoEm: detalhe.ultimoEm,
        atual: detalhe.aparelhoHash === aparelhoAtualHash,
      });
      continue;
    }
    if (detalhe.primeiroEm < atual.primeiroEm) atual.primeiroEm = detalhe.primeiroEm;
    if (detalhe.ultimoEm > atual.ultimoEm) {
      atual.ultimoEm = detalhe.ultimoEm;
      atual.resumo = detalhe.resumo || atual.resumo;
    }
  }
  return [...porAparelho.values()]
    .sort((a, b) =>
      Number(b.atual) - Number(a.atual) || b.ultimoEm.localeCompare(a.ultimoEm))
    .slice(0, 20);
}

export async function aparelhosDaConta(
  userId: string,
  request: Request,
): Promise<AparelhoDaConta[] | null> {
  const deps = dependenciasAlerta();
  if (!deps?.loja.listarDetalhes) return null;
  try {
    const detalhes = await deps.loja.listarDetalhes(userId);
    const atual = hashAparelho(
      deps.segredo, request.headers.get("user-agent"));
    return agruparAparelhos(detalhes, atual);
  } catch {
    return null;
  }
}

function segredoAlerta(): string | null {
  // trocar o segredo faz todo aparelho parecer novo uma vez
  const valor =
    process.env.ALERTA_LOGIN_SECRET ??
    process.env.AUDIT_HASH_SECRET ??
    process.env.BFF_SESSION_SECRET;
  return valor && valor.length >= 16 ? valor : null;
}

function cooldownMs(): number {
  const minutos = Number(process.env.ALERTA_LOGIN_COOLDOWN_MINUTOS);
  const ok = Number.isFinite(minutos) && minutos > 0 ? minutos : 360;
  return Math.min(ok, 10_080) * 60_000;
}

function lojaSupabase(client: SupabaseClient): LojaAparelhos {
  return {
    async listar(userId) {
      const { data, error } = await client
        .from("login_aparelhos")
        .select("aparelho_hash, rede_hash, ultimo_alerta_em")
        .eq("user_id", userId)
        .order("ultimo_em", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []).map((row) => ({
        aparelhoHash: String(row.aparelho_hash),
        redeHash: String(row.rede_hash),
        ultimoAlertaEm: row.ultimo_alerta_em ? String(row.ultimo_alerta_em) : null,
      }));
    },
    async listarDetalhes(userId) {
      const { data, error } = await client
        .from("login_aparelhos")
        .select("aparelho_hash, aparelho_resumo, primeiro_em, ultimo_em")
        .eq("user_id", userId)
        .order("ultimo_em", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []).map((row) => ({
        aparelhoHash: String(row.aparelho_hash),
        resumo: String(row.aparelho_resumo ?? ""),
        primeiroEm: String(row.primeiro_em),
        ultimoEm: String(row.ultimo_em),
      }));
    },
    async registrar(userId, aparelho) {
      const agora = new Date().toISOString();
      const { error } = await client.from("login_aparelhos").upsert(
        {
          user_id: userId,
          aparelho_hash: aparelho.aparelhoHash,
          rede_hash: aparelho.redeHash,
          aparelho_resumo: aparelho.resumo.slice(0, 80),
          ultimo_em: agora,
          ...(aparelho.alertou ? { ultimo_alerta_em: agora } : {}),
        },
        { onConflict: "user_id,aparelho_hash,rede_hash" },
      );
      if (error) throw error;
    },
    async inscricoesPush(userId) {
      const { data, error } = await client
        .from("push_subscriptions")
        .select("endpoint, p256dh, auth")
        .eq("user_id", userId)
        .order("created_at", { ascending: true })
        .limit(10);
      if (error) throw error;
      return (data ?? []).map((row) => ({
        endpoint: String(row.endpoint),
        p256dh: String(row.p256dh),
        auth: String(row.auth),
      }));
    },
    async removerInscricao(endpoint) {
      await client.from("push_subscriptions").delete().eq("endpoint", endpoint);
    },
  };
}

export function dependenciasAlerta(): DependenciasAlerta | null {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const segredo = segredoAlerta();
  if (!url || !serviceKey || !segredo) return null;
  const client = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? "mailto:pen@example.com";
  return {
    loja: lojaSupabase(client),
    segredo,
    cooldownMs: cooldownMs(),
    agora: () => Date.now(),
    enviarWebhook: enviarWebhookAlerta,
    async enviarPush(inscricao, aviso) {
      if (!publicKey || !privateKey) throw new Error("push sem VAPID");
      setVapidDetails(subject, publicKey, privateKey);
      const envio = sendNotification(
        {
          endpoint: inscricao.endpoint,
          keys: { p256dh: inscricao.p256dh, auth: inscricao.auth },
        },
        JSON.stringify({
          title: aviso.titulo.slice(0, 120),
          body: aviso.corpo.slice(0, 300),
          url: "/ajustes",
          tag: aviso.tag,
        }),
        { timeout: 5_000 },
      );
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          envio,
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error("push timeout")), 5_000);
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export function agendarAlerta(tarefa: () => Promise<unknown>): void {
  try {
    after(async () => {
      await tarefa().catch(() => undefined);
    });
  } catch {
    void tarefa().catch(() => undefined);
  }
}

export function avaliarAcessoPadrao(entrada: {
  userId: string;
  tipo: TipoAcesso;
  request: Request;
}): void {
  const deps = dependenciasAlerta();
  if (!deps) {
    registrarSeguranca({
      evento: "alerta_login", resultado: "indisponivel", acao: entrada.tipo,
    });
    return;
  }
  agendarAlerta(() => avaliarAcesso(deps, entrada));
}

export function avisarMudancaPadrao(entrada: {
  userId: string;
  tipo: TipoMudancaSeguranca;
}): void {
  const deps = dependenciasAlerta();
  if (!deps) return;
  agendarAlerta(() => avisarMudancaSeguranca(deps, entrada));
}
