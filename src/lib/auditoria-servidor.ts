// log sem dado pessoal: IP/conta só como hash com segredo
import { createHmac } from "node:crypto";
import { clientIp } from "./rate-limit-server";

export type EventoSeguranca =
  | "login" | "desbloqueio" | "cadastro" | "recuperacao_pedida"
  | "link_pedido" | "reenvio_pedido" | "troca_codigo" | "reauth"
  | "senha_alterada" | "email_alterado" | "sessoes_revogadas"
  | "sair" | "conta_excluida" | "sessao" | "dados" | "cron"
  | "alerta_login" | "cliente" | "isca";

export type ResultadoSeguranca =
  | "ok" | "falhou" | "rate_limit" | "csrf" | "travada" | "erro_5xx"
  | "recusado" | "novo_aparelho" | "nova_rede" | "novo_aparelho_e_rede"
  | "conhecido" | "primeiro" | "silenciado" | "indisponivel";

export interface RegistroSeguranca {
  evento: EventoSeguranca;
  resultado: ResultadoSeguranca;
  status?: number;
  // ação fixa da rota (login, exchange...), nunca texto do pedido
  acao?: string;
  request?: Request;
  email?: string | null;
  detalhe?: string;
}

const ACAO_OK = /^[a-z_-]{1,32}$/;
const DETALHE_OK = /^[a-z0-9_-]{1,48}$/;

function segredoHash(): string | null {
  const valor = process.env.AUDIT_HASH_SECRET ?? process.env.ALERTA_LOGIN_SECRET;
  return valor && valor.length >= 16 ? valor : null;
}

function hashCurto(rotulo: string, valor: string): string | undefined {
  const segredo = segredoHash();
  if (!segredo) return undefined;
  return createHmac("sha256", segredo)
    .update(`polenca-auditoria:v1:${rotulo}:${valor}`)
    .digest("hex")
    .slice(0, 16);
}

export function registrarSeguranca(registro: RegistroSeguranca): void {
  try {
    const linha: Record<string, unknown> = {
      tipo: "polenca-seguranca",
      evento: registro.evento,
      resultado: registro.resultado,
      em: new Date().toISOString(),
    };
    if (registro.status != null) linha.status = registro.status;
    if (registro.acao && ACAO_OK.test(registro.acao)) linha.acao = registro.acao;
    if (registro.detalhe && DETALHE_OK.test(registro.detalhe)) {
      linha.detalhe = registro.detalhe;
    }
    if (registro.request) {
      const dia = new Date().toISOString().slice(0, 10);
      const ip = hashCurto("ip", `${dia}:${clientIp(registro.request)}`);
      if (ip) linha.ip = ip;
    }
    if (registro.email) {
      const conta = hashCurto("conta", registro.email.trim().toLowerCase());
      if (conta) linha.conta = conta;
    }
    const texto = JSON.stringify(linha);
    if (registro.resultado === "erro_5xx") console.error(texto);
    else console.info(texto);
  } catch {
  }
}

export type CategoriaAlerta =
  | "login_falhou" | "reauth_falhou" | "csrf" | "rate_limit"
  | "travada_423" | "erro_5xx" | "recuperacao_pedida" | "cron_falhou" | "isca";

const LIMIARES: Record<CategoriaAlerta, number> = {
  login_falhou: 15,
  reauth_falhou: 10,
  csrf: 20,
  rate_limit: 10,
  travada_423: 15,
  erro_5xx: 10,
  recuperacao_pedida: 10,
  cron_falhou: 10,
  isca: 5,
};

function envInt(nome: string, padrao: number, min: number, max: number): number {
  const bruto = Number(process.env[nome]);
  if (!Number.isFinite(bruto) || bruto <= 0) return padrao;
  return Math.min(max, Math.max(min, Math.floor(bruto)));
}

export function configAlerta() {
  return {
    janelaMs: envInt("ALERTA_JANELA_MINUTOS", 10, 1, 1440) * 60_000,
    cooldownMs: envInt("ALERTA_COOLDOWN_MINUTOS", 60, 1, 10_080) * 60_000,
    limiarGeral: envInt("ALERTA_LIMIAR_EVENTOS", 0, 1, 100_000) || null,
  };
}

const contagens = new Map<CategoriaAlerta, number[]>();
const ultimoAlerta = new Map<CategoriaAlerta, number>();
const MAX_CATEGORIAS = 64;

// webhook: a URL pode carregar segredo, nunca entra em log/erro
export async function enviarWebhookAlerta(
  titulo: string,
  corpo: string,
): Promise<boolean> {
  const url = process.env.ALERTA_WEBHOOK_URL;
  if (!url) return false;
  let destino: URL;
  try {
    destino = new URL(url);
  } catch {
    return false;
  }
  if (destino.protocol !== "https:") return false;
  const segredo = process.env.ALERTA_WEBHOOK_SECRET;
  try {
    const resposta = await fetch(destino, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(segredo ? { authorization: `Bearer ${segredo}` } : {}),
      },
      body: JSON.stringify({
        content: `${titulo}\n${corpo}`,
        title: titulo,
        message: corpo,
        text: `${titulo}\n${corpo}`,
      }),
      signal: AbortSignal.timeout(5_000),
    });
    return resposta.ok;
  } catch {
    return false;
  }
}

export function contarEventoAlerta(
  categoria: CategoriaAlerta,
  agora = Date.now(),
  enviar: typeof enviarWebhookAlerta = enviarWebhookAlerta,
): boolean {
  try {
    const { janelaMs, cooldownMs, limiarGeral } = configAlerta();
    const limiar = limiarGeral ?? LIMIARES[categoria];
    let hits = contagens.get(categoria);
    if (!hits) {
      if (contagens.size >= MAX_CATEGORIAS) return false;
      hits = [];
      contagens.set(categoria, hits);
    }
    const recentes = hits.filter((t) => agora - t < janelaMs);
    recentes.push(agora);
    contagens.set(categoria, recentes);
    if (recentes.length < limiar) return false;
    if (agora - (ultimoAlerta.get(categoria) ?? 0) < cooldownMs) return false;
    ultimoAlerta.set(categoria, agora);
    console.error(JSON.stringify({
      tipo: "polenca-alerta",
      categoria,
      eventos: recentes.length,
      janelaMinutos: Math.round(janelaMs / 60_000),
      em: new Date(agora).toISOString(),
    }));
    void enviar(
      "Polenca Control: movimento estranho",
      `${recentes.length} eventos de ${categoria.replaceAll("_", " ")} ` +
        `em ${Math.round(janelaMs / 60_000)} min. Olha os logs da Vercel ` +
        `(busca por polenca-alerta).`,
    ).catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}
