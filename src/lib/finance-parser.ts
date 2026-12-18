import { addDays, brl, daysInMonth, monthOf, parseDate, toDateStr, weekday } from "./dates";
import {
  CATEGORY_TERMS,
  INCOME_TERMS,
  EXPENSE_TERMS,
  SUBCATEGORY_TERMS,
  categoriesForKind,
  defaultCategoryForKind,
  isIncomeCategory,
  migrateCategory,
} from "./finance-categories";
import type { TxKind } from "./types";

export interface FinanceRule {
  term: string;
  category?: string;
  kind?: TxKind;
}

export interface CategoryAlternative {
  category: string;
  confidence: number;
}

export interface FuzzyCorrection {
  from: string;
  to: string;
  originalDescription: string;
  suggestedDescription: string;
}

export interface ParsedFinance {
  kind: TxKind;
  description: string;
  category: string;
  subcategory: string | null;
  alternatives: CategoryAlternative[];
  amountCents: number;
  date: string;
  confidence: number;
  fieldConfidence: { amount: number; kind: number; category: number; date: number };
  uncertain: string[];
  ambiguousKind?: boolean;
  paymentMethod: "pix" | "cartao" | "debito" | "dinheiro" | "boleto" | null;
  cardName: string | null;
  person: string | null;
  installments: { count: number; eachCents: number } | null;
  recurring: "mensal" | "semanal" | null;
  dueDay: number | null;
  learned: boolean;
  matchedTerm: string | null;
  correction: FuzzyCorrection | null;
  summary: string;
}

export interface FinanceParseOptions {
  today: string;
  rules?: FinanceRule[];
  cardNames?: string[];
}

export function normalizeFinance(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
}

const norm = normalizeFinance;

function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        cur[j] = Math.min(cur[j], prev[j - 2] + 1);
      }
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

function fuzzyMatch(token: string, term: string): boolean {
  if (term.includes(" ") || token.length < 4) return false;
  const max = term.length >= 8 ? 2 : 1;
  if (Math.abs(token.length - term.length) > max) return false;
  if (token[0] !== term[0]) return false;
  return editDistance(token, term, max) <= max;
}

const DISPLAY_TERMS: Record<string, string> = {
  netflix: "Netflix", spotify: "Spotify", ifood: "iFood", rappi: "Rappi",
  uber: "Uber", disney: "Disney", globoplay: "Globoplay", youtube: "YouTube",
  icloud: "iCloud", deezer: "Deezer", amazon: "Amazon", shopee: "Shopee",
  farmacia: "Farmácia", drogaria: "Drogaria", condominio: "Condomínio",
  eletricista: "Eletricista", academia: "Academia", gasolina: "Gasolina",
  aluguel: "Aluguel", padaria: "Padaria", restaurante: "Restaurante",
  supermercado: "Supermercado", mercado: "Mercado", salario: "Salário",
  onibus: "Ônibus", agua: "Água", luz: "Luz", internet: "Internet",
  "aluguel e condominio": "Aluguel e condomínio",
  "contas da casa": "Contas da casa",
  "internet e celular": "Internet e celular",
  "reparos e manutencao": "Reparos e manutenção",
  "servicos da casa": "Serviços da casa",
  "feira e hortifruti": "Feira e hortifruti",
  "acougue e peixaria": "Açougue e peixaria",
  "limpeza da casa": "Limpeza da casa",
  delivery: "Delivery",
  "restaurante e lanche": "Restaurante e lanche",
  "bar e bebidas": "Bar e bebidas",
  "app de transporte": "App de transporte",
  "transporte publico": "Transporte público",
  "combustivel e posto": "Combustível e posto",
  "veiculo e manutencao": "Veículo e manutenção",
  "estacionamento e pedagio": "Estacionamento e pedágio",
  "medico e exames": "Médico e exames",
  "beleza e higiene": "Beleza e higiene",
  "escola e faculdade": "Escola e faculdade",
  cursos: "Cursos",
  "livros e leitura": "Livros e leitura",
  "material escolar": "Material escolar",
  "cinema e shows": "Cinema e shows",
  "viagem e hospedagem": "Viagem e hospedagem",
  "jogos e hobbies": "Jogos e hobbies",
  streaming: "Streaming",
  "apps e clubes": "Apps e clubes",
  "compras online e varejo": "Compras online e varejo",
  "eletronicos e tecnologia": "Eletrônicos e tecnologia",
  "roupa e calcados": "Roupa e calçados",
  "moveis e decoracao": "Móveis e decoração",
  eletrodomesticos: "Eletrodomésticos",
  "utilidades da casa": "Utilidades da casa",
  ferramentas: "Ferramentas",
  "presentes e papelaria": "Presentes e papelaria",
  esporte: "Esporte",
  "racao e pet shop": "Ração e pet shop",
  "areia e caixa": "Areia e caixa",
  "veterinario e banho": "Veterinário e banho",
  "banco e tarifas": "Banco e tarifas",
  "seguros e impostos": "Seguros e impostos",
  "servicos gerais": "Serviços gerais",
  doacoes: "Doações",
  "salario e beneficios": "Salário e benefícios",
  "freela e servicos": "Freela e serviços",
  vendas: "Vendas",
  "reembolso e estorno": "Reembolso e estorno",
  rendimentos: "Rendimentos",
  "outros recebimentos": "Outros recebimentos",
};

export function displayFinanceTerm(term: string): string {
  return DISPLAY_TERMS[norm(term)] ?? capitalize(term);
}

interface FuzzyHit {
  token: string;
  term: string;
  category: string;
  subcategory: string;
  distance: number;
  confident: boolean;
}

const FUZZY_TERMS: { term: string; category: string; subcategory: string }[] = (() => {
  const seen = new Set<string>();
  const out: { term: string; category: string; subcategory: string }[] = [];
  for (const [subcategory, def] of Object.entries(SUBCATEGORY_TERMS)) {
    for (const raw of def.terms) {
      const term = norm(raw);
      if (!term || term.includes(" ") || term.length < 5) continue;
      const key = `${term}|${def.category}|${subcategory}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ term, category: def.category, subcategory });
    }
  }
  return out;
})();

const EXACT_TERMS = new Set(FUZZY_TERMS.map((t) => t.term));

// palavra do dicionário nunca é "corrigida" pelo fuzzy:
// "areia gatos" não vira "aveia"
const KNOWN_WORDS = new Set<string>();
for (const def of Object.values(SUBCATEGORY_TERMS)) {
  for (const raw of def.terms) for (const w of norm(raw).split(/[^a-z0-9]+/)) if (w) KNOWN_WORDS.add(w);
}
for (const terms of Object.values(CATEGORY_TERMS)) {
  for (const raw of terms) for (const w of norm(raw).split(/[^a-z0-9]+/)) if (w) KNOWN_WORDS.add(w);
}

// fuzzy: 5+ letras, mesma 1ª letra, vencedor único
function bestFuzzyHit(
  tokens: string[],
  minToken = 4,
  allowed?: readonly string[] | null,
): FuzzyHit | null {
  let best: FuzzyHit | null = null;
  let tied = false;
  const hits: FuzzyHit[] = [];
  for (const token of tokens) {
    if (token.length < minToken || EXACT_TERMS.has(token) || KNOWN_WORDS.has(token)) continue;
    if (token.endsWith("s") && (EXACT_TERMS.has(token.slice(0, -1)) || KNOWN_WORDS.has(token.slice(0, -1)))) continue;
    if (token.endsWith("es") && (EXACT_TERMS.has(token.slice(0, -2)) || KNOWN_WORDS.has(token.slice(0, -2)))) continue;
    for (const { term, category, subcategory } of FUZZY_TERMS) {
      if (allowed && !allowed.includes(category)) continue;
      if (!fuzzyMatch(token, term)) continue;
      const distance = editDistance(token, term, 2);
      const hit: FuzzyHit = { token, term, category, subcategory, distance, confident: false };
      hits.push(hit);
      if (!best || distance < best.distance
        || (distance === best.distance && term.length > best.term.length)) {
        best = hit;
        tied = false;
      } else if (distance === best.distance && term.length === best.term.length
        && term !== best.term) {
        tied = true;
      }
    }
  }
  if (!best || tied) return null;
  best.confident = !hits.some((hit) => hit !== best
    && hit.distance === best!.distance
    && (hit.category !== best!.category || hit.subcategory !== best!.subcategory));
  return best;
}

export interface CategoryHit {
  category: string;
  subcategory: string | null;
  confidence: number;
  matchedTerm: string | null;
  learned: boolean;
  alternatives: CategoryAlternative[];
  correction: { from: string; to: string; term: string; confident: boolean; distance: number } | null;
}

/** genérico nunca vence termo específico */
export const GENERIC_FINANCE_TERMS = new Set([
  "mensalidade", "assinatura", "compra", "compras", "fatura", "boleto",
  "prestacao", "parcela", "pagamento", "conta", "plano", "servico",
  "taxa", "banco", "pix", "transferencia", "deposito", "pedido",
  "encomenda", "reserva", "consulta", "mensal", "anual", "valor",
  "dinheiro", "cartao", "credito", "debito", "cliente", "trabalho", "presente",
]);

interface Scored {
  category: string;
  subcategory: string | null;
  score: number;
  term: string;
  learned: boolean;
  correction?: { from: string; to: string; term: string; confident: boolean; distance: number };
}

function scoreText(n: string, rules: FinanceRule[], kind?: TxKind): Scored[] {
  const allowed = kind ? (categoriesForKind(kind) as readonly string[]) : null;
  const padded = ` ${n} `;
  const tokens = n.split(/[^a-z0-9]+/).filter(Boolean);
  const out: Scored[] = [];

  const push = (category: string, subcategory: string | null, score: number, term: string, learned: boolean) => {
    const existing = out.find((s) => s.category === category);
    if (!existing || score > existing.score) {
      if (existing) Object.assign(existing, {
        subcategory: subcategory ?? existing.subcategory, score, term, learned,
      });
      else out.push({ category, subcategory, score, term, learned });
    }
  };

  // regra aprendida vence tudo (padrão mais longo ganha) e regra de
  // outro tipo não rouba o lançamento
  for (const rule of rules) {
    if (!rule.category || !rule.term) continue;
    if (kind && rule.kind && rule.kind !== kind) continue;
    const term = norm(rule.term);
    const category = migrateCategory(rule.category, rule.kind ?? kind ?? null, rule.term);
    if (allowed && !allowed.includes(category)) continue;
    if (padded.includes(` ${term} `) || n === term || padded.includes(` ${term}`)) {
      push(category, null, 1000 + term.length, term, true);
    }
  }

  const scan = (category: string, subcategory: string | null, terms: string[], base: number) => {
    for (const raw of terms) {
      const term = norm(raw);
      if (!term) continue;
      if (term.includes(" ") || /[^a-z0-9]/.test(term)) {
        if (padded.includes(term)) push(category, subcategory, base + 40 + term.length * 2, term, false);
      } else if (tokens.includes(term)) {
        push(category, subcategory,
          GENERIC_FINANCE_TERMS.has(term) ? base + 6 : base + term.length * 2,
          term, false);
      } else if (term.length >= 5 && tokens.some((t) => t.startsWith(term) && t.length - term.length <= 3)) {
        push(category, subcategory,
          GENERIC_FINANCE_TERMS.has(term) ? base + 6 : base + term.length * 2 - 4,
          term, false);
      }
    }
  };
  for (const [subcategory, def] of Object.entries(SUBCATEGORY_TERMS)) {
    if (allowed && !allowed.includes(def.category)) continue;
    scan(def.category, subcategory, def.terms, 120);
  }
  for (const [category, terms] of Object.entries(CATEGORY_TERMS)) {
    if (allowed && !allowed.includes(category)) continue;
    scan(category, null, terms, 100);
  }
  const SUPPLEMENT: Record<string, string[]> = {
    Moradia: ["tinta", "encanador", "eletricista", "faxina", "diarista", "botijao", "gas de cozinha"],
    Compras: ["chuveiro", "movel", "moveis", "ferramenta", "ferramentas", "sofa", "geladeira", "tenis", "camiseta", "roupa", "presente", "celular", "material de escritorio"],
    "Educação": ["ingles", "espanhol", "frances", "alemao"],
    Pet: ["racao", "pet shop", "veterinario"],
    "Salário": ["bonus"],
    "Renda extra": ["cliente pagou", "faturei"],
    Outros: ["coworking", "multa", "doacao", "igreja", "oferta"],
  };
  for (const [category, terms] of Object.entries(SUPPLEMENT)) {
    if (allowed && !allowed.includes(category)) continue;
    // 130 pra vencer termo de passagem ("tenis no cartao nubank"
    // é Compras, não Outros pelo nubank)
    scan(category, null, terms, 130);
  }

  // fuzzy passa pelas subcategorias, senão "netflx" acerta a
  // categoria mas perde "streaming"
  if (out.length === 0) {
    const hit = bestFuzzyHit(tokens, 4, allowed);
    if (hit) {
      out.push({
        category: hit.category,
        subcategory: hit.subcategory,
        score: 60 + hit.term.length,
        term: hit.term,
        learned: false,
        correction: {
          from: hit.token,
          to: displayFinanceTerm(hit.term),
          term: hit.term,
          confident: hit.confident,
          distance: hit.distance,
        },
      });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

export function inferFinanceCategory(
  text: string,
  rules: FinanceRule[] = [],
  context?: { amountCents?: number; kind?: TxKind },
): CategoryHit {
  const n = norm(text);
  const kind = context?.kind;
  const allowed = kind ? (categoriesForKind(kind) as readonly string[]) : null;
  const scored = scoreText(n, rules, kind);

  // contexto: "apple" assinatura x fruta;
  // "mercado livre" é compra online, não Mercado; "amazon prime" streaming.
  const boost = (category: string, subcategory: string | null, term: string, score: number) => {
    if (allowed && !allowed.includes(category)) return;
    const existing = scored.find((s) => s.category === category);
    if (existing && existing.score >= score) return;
    if (existing) Object.assign(existing, { subcategory, score, term });
    else scored.push({ category, subcategory, score, term, learned: false });
    scored.sort((a, b) => b.score - a.score);
  };
  if (/\bmercado livre\b|\bmercadolivre\b/.test(n)) boost("Compras", "compras online e varejo", "mercado livre", 300);
  if (/\bamazon prime\b|\bprime video\b/.test(n)) boost("Assinaturas", "streaming", "amazon prime", 300);
  if (/\bapple\b/.test(n)) {
    if (/assinatura|icloud|apple tv|apple music|app store/.test(n) || (context?.amountCents ?? 0) >= 999) {
      boost("Assinaturas", "streaming", "apple", 260);
    } else {
      boost("Mercado", "feira e hortifruti", "apple", 260);
    }
  }
  if (/\bbanco\b/.test(n) && /tarifa|anuidade|juros|taxa|mensalidade/.test(n)) {
    boost("Outros", "banco e tarifas", "tarifa bancaria", 280);
  }
  if (/\bluz\b/.test(n)) {
    boost("Moradia", "contas da casa", "conta de luz", 280);
  }
  if (/\blampada\b|\bluminaria\b/.test(n)) boost("Compras", "utilidades da casa", "lampada", 280);
  // seguro com dono fica na categoria do dono
  if (/\bseguro\b/.test(n) && !/seguro (auto|do carro|carro|moto|saude|pet|viagem|residencial|residencia|desemprego)/.test(n)) {
    boost("Outros", "seguros e impostos", "seguro", 290);
  }
  if (/\bmulta\b/.test(n) && !/multa (de )?transito/.test(n)) boost("Outros", null, "multa", 290);
  if (/\bvendi\b/.test(n)) boost("Renda extra", "vendas", "vendi", 290);
  if (/cliente pagou|faturei/.test(n)) boost("Renda extra", "freela e servicos", "cliente", 290);
  if (/\bpingou\b/.test(n)) {
    if (/cliente|freela|trabalho|projeto/.test(n)) boost("Renda extra", "freela e servicos", "pingou", 290);
    else boost("Outras entradas", "outros recebimentos", "pingou na conta", 290);
  }
  if (/cliente (projeto|pagou)|recebido (do )?cliente|sinal (do )?cliente/.test(n)) {
    boost("Renda extra", "freela e servicos", "cliente projeto", 300);
  }
  if (/\bplano\b/.test(n) && /academia|smart fit|bluefit|selfit/.test(n)) {
    boost("Saúde", "academia", "plano academia", 300);
  }
  if (/\baula\b/.test(n)) {
    if (/ingles|espanhol|frances|alemao|matematica|fisica|portugues|particular|reforco/.test(n)) {
      boost("Educação", "cursos", "aula particular", 300);
    } else if (/yoga|pilates|natacao|danca|zumba|spinning|funcional/.test(n)) {
      boost("Saúde", "academia", "aula academia", 300);
    } else if (/violao|musica|desenho|pintura|guitarra|teclado|bateria|canto/.test(n)) {
      boost("Lazer", "jogos e hobbies", "aula hobby", 300);
    }
  }
  if (/\bconserto\b/.test(n) && /geladeira|maquina de lavar|ar condicionado|fogao|microondas|freezer/.test(n)) {
    boost("Moradia", "reparos e manutencao", "conserto eletro casa", 300);
  }
  if (/getninjas|parafuzo|triider/.test(n)) {
    boost("Moradia", "servicos da casa", "servico casa aplicativo", 300);
  }
  if (/\binvestimento\b/.test(n) && /acoes|fii|dividendos|jcp|proventos/.test(n)) {
    boost("Investimentos", "rendimentos", "investimento acoes", 300);
  }
  if (/\bcinema\b/.test(n) && /ingresso|pipoca|filme|role/.test(n)) {
    boost("Lazer", "cinema e shows", "cinema ingresso", 300);
  }
  if (/\b99\b/.test(n) && /corrida|casa|centro|trabalho|aeroporto/.test(n) && !/99\s?food/.test(n)) {
    boost("Transporte", "app de transporte", "99 corrida", 300);
  }
  if (/\bfatura\b/.test(n) && /celular|vivo|claro|tim|oi\b/.test(n)) {
    boost("Moradia", "internet e celular", "fatura celular", 300);
  }
  if (/\bconta\b/.test(n) && /restaurante|bar|lanchonete|pizzaria|hamburgueria|cafeteria/.test(n)) {
    boost("Alimentação", "restaurante e lanche", "conta restaurante", 300);
  }
  // "areia gatos" é Pet, nunca aveia/alimento; areia com contexto de
  // obra continua Moradia (reparo). Aveia de verdade segue Mercado.
  if (/\bareia\b/.test(n) && /\b(gato|gatos|pet|higienica|sanitaria)\b/.test(n)) {
    boost("Pet", "areia e caixa", "areia gatos", 300);
  }
  // mencionou gato/cachorro/pet é Pet; "cachorro quente" é lanche
  const petContext = /\b(gato|gata|gatos|gatas|cachorro|cachorra|cachorros|cachorras|pet|pets)\b/.test(n)
    && !/\bcachorro quente\b/.test(n);
  if (petContext) {
    const vet = /veterinari|vacina|castra|consulta|exame|cirurgia|internacao|banho|tosa|antipulgas|vermifugo|remedio/.test(n);
    const petScore = scored.find((s) => s.category === "Pet")?.score ?? 0;
    const topScore = Math.max(0, ...scored.map((s) => s.score));
    if (petScore < topScore || petScore < 160) {
      const areia = /\b(areia|pipicat|katbom|viva verde|granulado higienico|silica)\b/.test(n)
        && !/\b(obra|construcao|reforma|cimento)\b/.test(n);
      boost("Pet", vet ? "veterinario e banho" : areia ? "areia e caixa" : "racao e pet shop", "contexto pet", 300);
    }
  }
  // marca ambígua de ração sozinha não categoriza ("paguei o felix")
  if (/\b(golden|premier|origens|magnus|felix)\b/.test(n)
    && (petContext || /\b(racao|sache|filhote|filhotes|castrado|adulto|senior)\b/.test(n))) {
    boost("Pet", "racao e pet shop", "marca racao pet", 300);
  }
  // "roxinho" é açaí; só vira Nubank com contexto de cartão
  // ("fatura roxinho", "cartão roxinho")
  if (/\broxinho\b/.test(n)) {
    if (/\b(fatura|cartao|nubank|credito|limite|anuidade)\b/.test(n)) {
      boost("Outros", "banco e tarifas", "fatura roxinho", 300);
    } else {
      boost("Alimentação", "restaurante e lanche", "acai roxinho", 300);
    }
  }

  scored.sort((a, b) => b.score - a.score);
  let prelim = scored[0];
  // erro em termo específico vence genérico exato:
  // "mercdo compras" é Mercado, não Compras
  if (prelim && !prelim.learned && GENERIC_FINANCE_TERMS.has(prelim.term)) {
    const hit = bestFuzzyHit(n.split(/[^a-z0-9]+/).filter(Boolean), 5, allowed);
    if (hit?.confident && hit.category !== prelim.category) {
      const fuzzyEntry: Scored = {
        category: hit.category, subcategory: hit.subcategory,
        score: prelim.score + 30, term: hit.term, learned: false,
        correction: {
          from: hit.token, to: displayFinanceTerm(hit.term), term: hit.term,
          confident: hit.confident, distance: hit.distance,
        },
      };
      const existing = scored.find((x) => x.category === hit.category);
      if (existing) Object.assign(existing, fuzzyEntry);
      else scored.push(fuzzyEntry);
      scored.sort((a, b) => b.score - a.score);
      prelim = scored[0];
    }
  }
  if (prelim && !prelim.correction && !prelim.learned) {
    const hit = bestFuzzyHit(n.split(/[^a-z0-9]+/).filter(Boolean), 5, allowed);
    if (hit && hit.category === prelim.category) {
      prelim.correction = {
        from: hit.token,
        to: displayFinanceTerm(hit.term),
        term: hit.term,
        confident: hit.confident,
        distance: hit.distance,
      };
      prelim.subcategory = hit.subcategory;
    }
  }
  const correctedText = prelim?.correction ? `${n} ${prelim.correction.term}` : n;

  const altHints: [RegExp, string][] = [
    [/netflix|spotify|streaming|amazon prime|disney|hbo|globoplay|youtube premium|apple/, "Lazer"],
    [/ifood|rappi|delivery|aiqfome/, "Mercado"],
    [/academia|smart fit|wellhub|gympass/, "Assinaturas"],
    [/\bamazon\b/, "Moradia"],
    [/\bbanco\b/, "Moradia"],
    [/mercado livre|mercadolivre/, "Mercado"],
    [/seguro/, "Outros"],
    [/curso/, "Lazer"],
    [/\bluz\b/, "Compras"],
    [/restaurante|delivery|ifood|pizza|lanche/, "Lazer"],
    [/perfume/, "Compras"],
    [/livro/, "Lazer"],
    [/pet|racao|veterinario/, "Mercado"],
    [/salario|bonus|comissao/, "Renda extra"],
    [/freela|vendi|venda/, "Outras entradas"],
    [/reembolso|estorno|cashback/, "Outras entradas"],
  ];
  for (const [re, category] of altHints) {
    if (allowed && !allowed.includes(category)) continue;
    if (re.test(correctedText) && !scored.some((x) => x.category === category)) {
      scored.push({ category, subcategory: null, score: 55, term: "alternativa", learned: false });
    }
  }
  scored.sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return {
      category: defaultCategoryForKind(kind ?? "gasto"),
      subcategory: null, confidence: 0.3, matchedTerm: null,
      learned: false, alternatives: [], correction: null,
    };
  }
  const [top, ...rest] = scored;
  const baseConfidence = top.learned ? 0.99 : top.score >= 160 ? 0.95 : top.score >= 120 ? 0.88 : top.score >= 100 ? 0.8 : 0.62;
  // fuzzy único vale quase como exato: 1 edição = 0.88, 2 = 0.8,
  // nenhum cai no "incerta" (< 0.75) da prévia
  const confidence = top.correction?.confident
    ? Math.max(baseConfidence, top.correction.distance <= 1 ? 0.88 : 0.8)
    : baseConfidence;
  return {
    category: top.category,
    subcategory: top.subcategory,
    confidence,
    matchedTerm: top.term,
    learned: top.learned,
    alternatives: rest
      .filter((s) => isIncomeCategory(s.category) === isIncomeCategory(top.category))
      .slice(0, 3)
      .map((s) => ({
      category: s.category,
        confidence: Math.min(0.9, Math.max(0.2, s.score / (top.score + 60))),
      })),
    correction: top.correction ?? null,
  };
}

export function learnRule(rules: FinanceRule[], term: string, patch: Partial<FinanceRule>): FinanceRule[] {
  const t = norm(term).replace(/^(o|a|os|as|um|uma)\s+/, "");
  if (!t || t.length < 2) return rules;
  const rest = rules.filter((r) => norm(r.term) !== t);
  const category = patch.category
    ? migrateCategory(patch.category, patch.kind ?? null, t)
    : patch.category;
  return [...rest, { term: t, ...patch, category }].slice(-200);
}

const LEARN_STOPWORDS = new Set([
  "o", "a", "os", "as", "um", "uma", "uns", "umas", "de", "do", "da",
  "dos", "das", "pro", "pra", "para", "por", "com", "sem", "no", "na",
  "nos", "nas", "em", "e", "ou", "que", "meu", "minha", "seu", "sua",
  "pix", "cartao", "credito", "debito", "dinheiro", "boleto", "hoje",
  "ontem", "amanha", "mes", "reais", "real", "paguei", "comprei",
  "gastei", "recebi", "ganhei", "vendi", "conta", "pagamento",
]);

// correção ensina descrição inteira + palavra-chave desconhecida;
// termo de outra categoria nunca vira regra sozinho
const EXACT_TERM_CATEGORIES = new Map<string, Set<string>>();
for (const def of Object.values(SUBCATEGORY_TERMS)) {
  for (const raw of def.terms) {
    const term = norm(raw);
    if (!term || term.includes(" ")) continue;
    if (!EXACT_TERM_CATEGORIES.has(term)) EXACT_TERM_CATEGORIES.set(term, new Set());
    EXACT_TERM_CATEGORIES.get(term)!.add(def.category);
  }
}

const LEARN_CONTEXT_WORDS = new Set([
  "gato", "gata", "gatos", "gatas", "cachorro", "cachorra",
  "cachorros", "cachorras", "pet", "pets",
]);

export function financeLearnTerms(description: string, category?: string): string[] {
  const full = norm(description)
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(o|a|os|as|um|uma)\s+/, "");
  if (!full || full.length < 2) return [];
  const terms = [full];
  const tokens = full.split(" ").filter((t) =>
    t.length >= 3 && !/^\d+$/.test(t)
    && !LEARN_STOPWORDS.has(t)
    && !LEARN_CONTEXT_WORDS.has(t)
    && !GENERIC_FINANCE_TERMS.has(t));
  const keywordOk = (t: string) => {
    const cats = EXACT_TERM_CATEGORIES.get(t);
    return !cats || (category != null && cats.has(category));
  };
  const unknown = tokens.filter((t) => !KNOWN_WORDS.has(t) && keywordOk(t));
  for (const t of unknown.slice(0, 3)) {
    if (!terms.includes(t)) terms.push(t);
  }
  // sem desconhecida, só a primeira palavra pode ser a chave:
  // "livre" em "mercado livre" é contexto
  if (unknown.length === 0 && tokens.length > 0 && keywordOk(tokens[0])) {
    if (!terms.includes(tokens[0])) terms.push(tokens[0]);
  }
  return terms;
}

export function learnFinanceCorrection(
  rules: FinanceRule[],
  description: string,
  patch: Partial<FinanceRule>,
): FinanceRule[] {
  let next = rules;
  for (const term of financeLearnTerms(description, patch.category)) {
    next = learnRule(next, term, patch);
  }
  return next;
}

const UNITS: Record<string, number> = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5,
  seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12,
  treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16,
  dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30,
  quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80,
  noventa: 90, cem: 100, cento: 100, duzentos: 200, duzentas: 200,
  trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400,
  quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600,
  setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800,
  novecentos: 900, novecentas: 900,
};

function parseExtenso(tokens: string[]): number | null {
  let total = 0;
  let current = 0;
  let seen = false;
  for (const tok of tokens) {
    if (tok === "e") continue;
    if (tok === "mil") { total += (current || 1) * 1000; current = 0; seen = true; continue; }
    if (tok === "milhao" || tok === "milhoes") { total += (current || 1) * 1_000_000; current = 0; seen = true; continue; }
    const v = UNITS[tok];
    if (v === undefined) return null;
    current += v;
    seen = true;
  }
  return seen ? total + current : null;
}

interface AmountHit {
  cents: number;
  consumed: string;
  confidence: number;
  installments: { count: number; eachCents: number } | null;
}

function numericToCents(raw: string): number | null {
  const s = raw.replace(/\s/g, "");
  let value: number;
  if (s.includes(",")) value = Number(s.replace(/\./g, "").replace(",", "."));
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) value = Number(s.replace(/\./g, ""));
  else value = Number(s);
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) : null;
}

const NUM = String.raw`\d{1,3}(?:\.\d{3})+,\d{1,2}|\d+[.,]\d{1,2}|\d{1,3}(?:\.\d{3})+|\d+`;

function extractAmount(n: string): AmountHit | null {
  let m = n.match(new RegExp(String.raw`\b(\d{1,2})\s*(?:x|vezes|parcelas?)\s*(?:de\s*)?(?:r\$\s*)?(${NUM})\b`));
  if (m) {
    const count = Number(m[1]);
    const each = numericToCents(m[2]);
    if (count >= 2 && count <= 48 && each) {
      return { cents: each * count, consumed: m[0], confidence: 0.95, installments: { count, eachCents: each } };
    }
  }
  m = n.match(new RegExp(String.raw`(?:r\$\s*)?(${NUM})\s*(?:reais\s*)?(?:dividido\s+)?(?:em\s+)?(\d{1,2})\s*(?:x|vezes|parcelas?)\b`));
  if (m) {
    const total = numericToCents(m[1]);
    const count = Number(m[2]);
    if (total && count >= 2 && count <= 48) {
      // pra baixo de propósito: o resto dos centavos vai na última
      // parcela e a soma fecha no total (100 em 3x = 33,33 + 33,33 + 33,34)
      return { cents: total, consumed: m[0], confidence: 0.95, installments: { count, eachCents: Math.floor(total / count) } };
    }
  }

  m = n.match(new RegExp(String.raw`\bparcelei\b[^0-9]*?(\d{1,2})\s*(?:x|vezes)?\s*de\s*(?:r\$\s*)?(${NUM})`));
  if (m) {
    const count = Number(m[1]);
    const each = numericToCents(m[2]);
    if (count >= 2 && count <= 48 && each) {
      return { cents: each * count, consumed: m[0], confidence: 0.95, installments: { count, eachCents: each } };
    }
  }

  m = n.match(new RegExp(String.raw`(?:paguei|dei|entreguei)\s+(?:r\$\s*)?(${NUM})[^0-9]*?troco\s*(?:de\s*)?(?:r\$\s*)?(${NUM})`));
  if (m) {
    const paid = numericToCents(m[1]);
    const change = numericToCents(m[2]);
    if (paid && change && paid > change) {
      return { cents: paid - change, consumed: m[0], confidence: 0.92, installments: null };
    }
  }

  m = n.match(new RegExp(String.raw`(?:dei|paguei|entreguei)\s+(?:r\$\s*)?(${NUM})[^0-9]*?(?:recebi|voltou|voltei com)\s+(?:r\$\s*)?(${NUM})\s+de\s+troco`));
  if (m) {
    const paid = numericToCents(m[1]);
    const change = numericToCents(m[2]);
    if (paid && change && paid > change) {
      return { cents: paid - change, consumed: m[0], confidence: 0.92, installments: null };
    }
  }

  m = n.match(new RegExp(String.raw`\bmetade\s+(?:de\s+)?(?:r\$\s*)?(${NUM})`));
  if (m) {
    const cents = numericToCents(m[1]);
    if (cents) return { cents: Math.round(cents / 2), consumed: m[0], confidence: 0.9, installments: null };
  }

  // "parcela 3/12 do notebook 320": valor é o da parcela do mês
  m = n.match(new RegExp(String.raw`\bparcela\s+\d{1,2}\s*/\s*\d{1,2}\b[^0-9]*?(?:r\$\s*)?(${NUM})`));
  if (m) {
    const cents = numericToCents(m[1]);
    if (cents) return { cents, consumed: m[0], confidence: 0.94, installments: null };
  }

  m = n.match(new RegExp(String.raw`\b(?:de|era|custava)\s+(?:r\$\s*)?(${NUM})[^0-9]*?\bpor\s+(?:r\$\s*)?(${NUM})`));
  if (m) {
    const cents = numericToCents(m[2]);
    if (cents) return { cents, consumed: m[0], confidence: 0.93, installments: null };
  }

  m = n.match(/\b(\d+(?:[.,]\d+)?)\s*(k|mil)\b(?:\s*reais)?/);
  if (m && !/\bdia\s*$/.test(n.slice(0, m.index))) {
    const base = Number(m[1].replace(",", "."));
    if (base > 0) return { cents: Math.round(base * 1000 * 100), consumed: m[0], confidence: 0.93, installments: null };
  }

  const extensoRe = new RegExp(
    String.raw`\b((?:${Object.keys(UNITS).join("|")}|mil|milhao|milhoes|e)(?:\s+(?:${Object.keys(UNITS).join("|")}|mil|milhao|milhoes|e))*)\s*(reais|real|conto|contos|pila|pilas|mangos|pratas|pau)\b(?:\s+e\s+((?:${Object.keys(UNITS).join("|")}|e)(?:\s+(?:${Object.keys(UNITS).join("|")}|e))*)\s*centavos?)?`,
  );
  m = n.match(extensoRe);
  if (m) {
    const reais = parseExtenso(m[1].split(/\s+/));
    const cent = m[3] ? parseExtenso(m[3].split(/\s+/)) : 0;
    if (reais != null && reais > 0) {
      return { cents: reais * 100 + (cent ?? 0), consumed: m[0], confidence: 0.92, installments: null };
    }
  }

  // "50 reais e 30 centavos" é um valor só, não dois lançamentos.
  m = n.match(new RegExp(String.raw`(?:r\$\s*)?(${NUM})\s*reais\s+e\s+(\d{1,2})\s*centavos?\b`));
  if (m) {
    const reais = numericToCents(m[1]);
    if (reais) {
      return { cents: reais + Number(m[2]), consumed: m[0], confidence: 0.97, installments: null };
    }
  }

  const candidates: { cents: number; consumed: string; confidence: number; index: number }[] = [];
  const numRe = new RegExp(String.raw`(?:(r\$)\s*)?(${NUM})\s*(reais|real|conto|contos|pila|pilas|mangos|pratas|pau)?\b`, "g");
  for (const match of n.matchAll(numRe)) {
    const raw = match[2];
    const before = n.slice(Math.max(0, (match.index ?? 0) - 14), match.index ?? 0);
    const after = n.slice((match.index ?? 0) + match[0].length, (match.index ?? 0) + match[0].length + 16);
    if (/\bdia\s*$/.test(before)) continue;
    // Horário não é valor: "consulta amanha 9h30" (o 30 dos minutos).
    // Com espaço e valor > 59 é preço depois da hora ("dentista 14h 200").
    if ((/\d\s*h$/.test(before) || /:\s*$/.test(before))
      && !(/^\d{1,2}$/.test(raw) && Number(raw) > 59)) continue;
    if (/^\s*\/\d/.test(after) || /\d\/\s*$/.test(before)) continue;
    // "99 corrida 18": o 99 é a marca do app, o valor é o 18.
    if (raw === "99" && /^\s*(corrida|app|taxi|moto)\b/.test(after)) continue;
    // unidade é palavra inteira ("diarista" não é "dia"); data depois
    // do valor não apaga o valor
    if (/^\s*(?:h\d{0,2}\b|:\d{2}|(?:minutos?|horas?|paginas?|copos?|km|litros?|kg|vezes|x)\b|%|da\s+(?:tarde|manha|noite)\b)/.test(after)) continue;
    if (/^\s*(?:dias?|semanas?|meses|anos?)\b/.test(after)
      && !/^\s*dia\s+\d{1,2}\b/.test(after)
      && !/^\s*semana\s+(?:passada|que\s+vem)\b/.test(after)
      && !/^\s*mes\s+(?:passado|que\s+vem)\b/.test(after)) continue;
    if (/^[a-z]/.test(after) && !match[0].endsWith(" ")) continue;
    if (/\b(daqui a|em)\s*$/.test(before) && /^\s*(dias?|semanas?)/.test(after)) continue;
    const cents = numericToCents(raw);
    if (!cents) continue;
    const explicit = Boolean(match[1] || match[3]);
    const decimal = /[.,]\d{1,2}$/.test(raw) && !/^\d{1,3}(\.\d{3})+$/.test(raw);
    candidates.push({
      cents,
      consumed: match[0].trim(),
      confidence: explicit ? 0.98 : decimal ? 0.94 : 0.82,
      index: match.index ?? 0,
    });
  }
  if (candidates.length > 0) {
    const pct = n.match(/(\d{1,2})\s*%\s*(?:de\s*)?desconto|desconto\s+de\s+(\d{1,2})\s*%/);
    const flat = n.match(new RegExp(String.raw`desconto\s+de\s+(?:r\$\s*)?(${NUM})`))
      ?? n.match(new RegExp(String.raw`(?:com\s+)?(?:r\$\s*)?(${NUM})\s+de\s+desconto`));
    const main = candidates.sort((a, b) => b.confidence - a.confidence || b.cents - a.cents)[0];
    let cents = main.cents;
    if (pct) cents = Math.round(cents * (1 - Number(pct[1] ?? pct[2]) / 100));
    else if (flat && candidates.length > 1) {
      const off = numericToCents(flat[1]);
      if (off && off < cents) cents -= off;
    }
    return { cents, consumed: main.consumed, confidence: main.confidence, installments: null };
  }

  const bareExtenso = n.match(new RegExp(
    String.raw`\b((?:${Object.keys(UNITS).join("|")}|mil)(?:\s+(?:e\s+)?(?:${Object.keys(UNITS).join("|")}|mil))*)\b`,
  ));
  if (bareExtenso) {
    const reais = parseExtenso(bareExtenso[1].split(/\s+/));
    if (reais != null && reais >= 2) {
      return { cents: reais * 100, consumed: bareExtenso[0], confidence: 0.78, installments: null };
    }
  }
  return null;
}

const WEEKDAYS: Record<string, number> = {
  domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6,
};

function extractFinanceDate(n: string, today: string): { date: string; confidence: number; consumed: string[] } {
  const consumed: string[] = [];
  const grab = (re: RegExp) => {
    const m = n.match(re);
    if (m) consumed.push(m[0]);
    return m;
  };
  if (grab(/\banteontem\b/)) return { date: addDays(today, -2), confidence: 0.97, consumed };
  if (grab(/\bontem\b/)) return { date: addDays(today, -1), confidence: 0.97, consumed };
  if (grab(/\bhoje\b/)) return { date: today, confidence: 0.97, consumed };
  if (grab(/\bdepois de amanha\b/)) return { date: addDays(today, 2), confidence: 0.96, consumed };
  if (grab(/\bamanha\b/)) return { date: addDays(today, 1), confidence: 0.95, consumed };
  let m = grab(/\b(?:daqui a|daqui|em)\s+(\d+)\s+(dias?|semanas?)\b/);
  if (m) return { date: addDays(today, Number(m[1]) * (m[2].startsWith("semana") ? 7 : 1)), confidence: 0.95, consumed };
  m = grab(/\bha\s+(\d+)\s+(dias?|semanas?)\b/);
  if (m) return { date: addDays(today, -Number(m[1]) * (m[2].startsWith("semana") ? 7 : 1)), confidence: 0.95, consumed };
  m = grab(/\b(?:faz\s+)?(\d+)\s+(dias?|semanas?)\s+atras\b/);
  if (m) return { date: addDays(today, -Number(m[1]) * (m[2].startsWith("semana") ? 7 : 1)), confidence: 0.95, consumed };
  m = grab(/\bfaz\s+(\d+)\s+(dias?|semanas?)\b/);
  if (m) return { date: addDays(today, -Number(m[1]) * (m[2].startsWith("semana") ? 7 : 1)), confidence: 0.93, consumed };
  if (grab(/\bsemana que vem\b/)) return { date: addDays(today, 7), confidence: 0.88, consumed };
  {
    const dm = n.match(/\bdia\s+(\d{1,2})\s+do\s+mes\s+(passado|que vem)\b/)
      ?? n.match(/\bmes\s+(passado|que vem)\s+dia\s+(\d{1,2})\b/);
    if (dm) {
      consumed.push(dm[0]);
      const base = parseDate(today);
      const dayRaw = Number(/^\d+$/.test(dm[1]) ? dm[1] : dm[2]);
      const offset = (dm[1] === "passado" || dm[2] === "passado") ? -1 : 1;
      const target = new Date(base.getFullYear(), base.getMonth() + offset, 1, 12);
      const day = Math.min(dayRaw, daysInMonth(monthOf(toDateStr(target))));
      return { date: toDateStr(new Date(target.getFullYear(), target.getMonth(), day, 12)), confidence: 0.94, consumed };
    }
  }
  if (grab(/\bsemana passada\b/)) return { date: addDays(today, -7), confidence: 0.85, consumed };
  if (grab(/\bmes passado\b/)) {
    const base = parseDate(today);
    const prev = new Date(base.getFullYear(), base.getMonth() - 1, 1, 12);
    const day = Math.min(base.getDate(), daysInMonth(monthOf(toDateStr(prev))));
    return { date: toDateStr(new Date(prev.getFullYear(), prev.getMonth(), day, 12)), confidence: 0.85, consumed };
  }
  m = /\bparcela\s+\d{1,2}\s*\/\s*\d{1,2}\b/.test(n)
    ? null
    : grab(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (m) {
    const base = parseDate(today);
    let y = m[3] ? Number(m[3]) : base.getFullYear();
    if (y < 100) y += 2000;
    const monthIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
    const dayRaw = Number(m[1]);
    const clampDay = (yy: number) =>
      Math.max(1, Math.min(dayRaw, daysInMonth(`${yy}-${String(monthIdx + 1).padStart(2, "0")}`)));
    let candidate = toDateStr(new Date(y, monthIdx, clampDay(y), 12));
    if (!m[3] && candidate > addDays(today, 31)) {
      candidate = toDateStr(new Date(y - 1, monthIdx, clampDay(y - 1), 12));
    }
    return { date: candidate, confidence: 0.96, consumed };
  }
  m = grab(/\bdia\s+(\d{1,2})\s+do\s+mes\s+(passado|que vem)\b/)
    ?? grab(/\bmes\s+(passado|que vem)\s+dia\s+(\d{1,2})\b/);
  if (m) {
    const base = parseDate(today);
    const dayRaw = Number(m[1].length <= 2 && /^\d+$/.test(m[1]) ? m[1] : m[2]);
    const offset = (m[1] === "passado" || m[2] === "passado") ? -1 : 1;
    const target = new Date(base.getFullYear(), base.getMonth() + offset, 1, 12);
    const day = Math.min(dayRaw, daysInMonth(monthOf(toDateStr(target))));
    return { date: toDateStr(new Date(target.getFullYear(), target.getMonth(), day, 12)), confidence: 0.94, consumed };
  }
  m = grab(/\b(\d{1,2})\s+de\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?:\s+de\s+(\d{4}))?\b/);
  if (m) {
    const months: Record<string, number> = {
      janeiro: 0, fevereiro: 1, marco: 2, abril: 3, maio: 4, junho: 5,
      julho: 6, agosto: 7, setembro: 8, outubro: 9, novembro: 10, dezembro: 11,
    };
    const base = parseDate(today);
    let y = m[3] ? Number(m[3]) : base.getFullYear();
    const monthIdx = months[m[2]];
    const dayRaw = Number(m[1]);
    const clampDay = (yy: number) =>
      Math.max(1, Math.min(dayRaw, daysInMonth(`${yy}-${String(monthIdx + 1).padStart(2, "0")}`)));
    let candidate = toDateStr(new Date(y, monthIdx, clampDay(y), 12));
    if (!m[3] && candidate > addDays(today, 31)) {
      y -= 1;
      candidate = toDateStr(new Date(y, monthIdx, clampDay(y), 12));
    }
    return { date: candidate, confidence: 0.96, consumed };
  }
  m = grab(/\bdia\s+(\d{1,2})\b/);
  if (m) {
    const base = parseDate(today);
    const day = Math.max(1, Math.min(Number(m[1]), daysInMonth(monthOf(today))));
    return { date: toDateStr(new Date(base.getFullYear(), base.getMonth(), day, 12)), confidence: 0.9, consumed };
  }
  m = grab(/\b(?:ultim[ao]\s+)?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?\s+(passad[ao]|retrasad[ao])\b/)
    ?? grab(/\bultim[ao]\s+(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?\b/);
  if (m) {
    let diff = (weekday(today) - WEEKDAYS[m[1]] + 7) % 7;
    if (diff === 0) diff = 7;
    if (m[2]?.startsWith("retrasad")) diff += 7;
    return { date: addDays(today, -diff), confidence: 0.92, consumed };
  }
  m = grab(/\b(?:na|no|em)?\s*(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?\b/);
  if (m) {
    // Lançamento: dia da semana = o mais recente (passado), não o próximo.
    let diff = (weekday(today) - WEEKDAYS[m[1]] + 7) % 7;
    if (diff === 0) diff = 0;
    return { date: addDays(today, -diff), confidence: 0.8, consumed };
  }
  // sem data = hoje, certeza prática: nada de selo "data incerta"
  return { date: today, confidence: 0.9, consumed };
}

const INCOME_VERBS = [
  "recebi", "ganhei", "entrou", "caiu", "depositei", "depositaram", "vendi",
  "faturei", "pingou", "pagou", "reembolsaram", "estornaram", "devolveram",
  "me pagou", "me pagaram", "me devolveu", "me emprestou", "pix recebido",
  "transferencia recebida", "caiu na conta", "entrou na conta", "foi depositado",
  "depositou", "creditou", "creditaram", "estornou", "reembolsou", "devolveu",
  "me transferiu", "transferiu pra mim", "fui pago", "fui paga", "pagaram",
  "lucrei", "recebemos", "ganhamos", "vendemos", "faturamos",
];
const EXPENSE_VERBS = [
  "gastei", "paguei", "comprei", "debitei", "debitou", "cobraram", "cobrou",
  "saiu", "torrei", "saquei", "transferi", "mandei", "enviei", "emprestei",
  "quitei", "renovei", "assinei", "devolvi", "pix pra", "pix para", "pix pro",
  "descontou", "descontaram", "foi debitado", "debitaram", "saiu da conta",
  "parcelei", "dividi no cartao", "passei no cartao", "passei o cartao",
  "dei entrada", "contratei", "aluguei", "reservei", "encomendei",
  "gastamos", "pagamos", "compramos", "assinamos",
];

function hasAny(n: string, terms: string[]): string | null {
  const padded = ` ${n} `;
  for (const t of terms) if (padded.includes(` ${norm(t)} `) || padded.includes(` ${norm(t)},`)) return t;
  return null;
}

function extractPerson(original: string, n: string): { person: string | null; direction: TxKind | null } {
  const patterns: [RegExp, TxKind][] = [
    [/\b(?:paguei|mandei|transferi|emprestei|devolvi|pix)\b.*?\b(?:pra|para|pro)\s+([a-zà-ÿ]+)/i, "gasto"],
    [/\b([a-zà-ÿ]+)\s+me\s+(?:pagou|devolveu|emprestou|transferiu|mandou)\b/i, "entrada"],
    // "pix que minha mae mandou 250": quem mandou o pix é a origem.
    [/\b(?:minha|meu)\s+([a-zà-ÿ]+)\s+(?:mandou|enviou|transferiu)\b/i, "entrada"],
    [/\brecebi\s+(?:de|do|da)\s+([a-zà-ÿ]+)/i, "entrada"],
  ];
  const stop = new Set(["o", "a", "os", "as", "um", "uma", "meu", "minha", "ele", "ela", "isso", "tudo", "conta", "cartao", "pix", "boleto"]);
  for (const [re, direction] of patterns) {
    const m = original.match(re) ?? n.match(re);
    if (m && !stop.has(norm(m[1]))) return { person: capitalize(m[1]), direction };
  }
  return { person: null, direction: null };
}

function extractPayment(n: string, cardNames: string[]): { method: ParsedFinance["paymentMethod"]; cardName: string | null } {
  let cardName: string | null = null;
  for (const name of cardNames) {
    const term = norm(name);
    if (!term) continue;
    // palavra inteira: cartão "Inter" não casa dentro de "internet";
    // entre dois cartões citados, o nome mais longo é o específico
    const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
    if (re.test(n) && (!cardName || term.length > norm(cardName).length)) cardName = name;
  }
  if (!cardName && /\broxinho\b/.test(n)
      && /\b(fatura|cartao|nubank|credito|limite|anuidade)\b/.test(n)) {
    cardName = cardNames.find((name) => norm(name).includes("nubank")) ?? null;
  }
  if (/\bno pix\b|\bvia pix\b|\bpix\b/.test(n)) return { method: "pix", cardName };
  if (/\bdebito\b/.test(n)) return { method: "debito", cardName };
  if (/\bcartao\b|\bcredito\b/.test(n) || cardName) return { method: "cartao", cardName };
  if (/\bdinheiro\b|\bespecie\b|\bno cash\b/.test(n)) return { method: "dinheiro", cardName };
  if (/\bboleto\b/.test(n)) return { method: "boleto", cardName };
  return { method: null, cardName };
}

const TASK_STARTERS = /^(comprar|ligar|treinar|ler|estudar|fazer|ir|buscar|pegar|levar|marcar|agendar|revisar|terminar|comecar|arrumar|limpar|cozinhar|escrever|enviar email|responder)\b/;
const EVENT_WORDS = /\b(reuniao|compromisso|entrevista)\b/;

export function parseFinance(input: string, opts: FinanceParseOptions): ParsedFinance | null {
  const original = input.trim();
  if (!original) return null;
  const n = norm(original);
  const rules = opts.rules ?? [];

  const amount = extractAmount(n);
  if (!amount) return null;

  // "assinatura caiu no cartao" é cobrança, não entrada: o "caiu" só
  // indica entrada quando cai na conta/pix, não no cartão/fatura.
  const chargeOnCard = /\bcaiu (no|na) (cartao|fatura|debito)\b/.test(n);
  const incomeVerb = hasAny(
    chargeOnCard ? n.replace(/\bcaiu\b/g, " ") : n,
    [...INCOME_VERBS, ...INCOME_TERMS, "freela", "freelance", "bonus", "comissao", "salario", "reembolso", "estorno", "cashback", "rendimento", "dividendos", "aposentadoria", "pensao"],
  );
  const expenseVerb = hasAny(n, [...EXPENSE_VERBS, ...EXPENSE_TERMS]);
  const explicitMoney = /r\$|\breais\b|\bconto\b|\bpila\b/.test(n) || amount.confidence >= 0.94;

  if (TASK_STARTERS.test(n) && !explicitMoney) return null;
  if (EVENT_WORDS.test(n) && !incomeVerb && !expenseVerb && !explicitMoney) return null;
  if (/\b(minutos?|horas?|paginas?|copos?|km)\b/.test(n) && !explicitMoney && !incomeVerb && !expenseVerb) return null;

  const personHit = extractPerson(original, n);
  // com tipo provisório, só as categorias dele concorrem:
  // "paguei o aluguel" não vira Renda extra
  const provisionalKind: TxKind | undefined = /\btroco\b/.test(n)
    ? "gasto"
    : incomeVerb && !expenseVerb
      ? "entrada"
      : expenseVerb && !incomeVerb
        ? "gasto"
        : personHit.direction ?? undefined;
  const categoryText = n.replace(/\b\d{1,3}(?:\.\d{3})+(?:,\d+)?\b|\b\d+[.,]\d+\b/g, " ");
  let cat = inferFinanceCategory(categoryText, rules, {
    amountCents: amount.cents,
    kind: provisionalKind,
  });
  const payment = extractPayment(n, opts.cardNames ?? []);
  const dateHit = extractFinanceDate(n, opts.today);

  const recurring: ParsedFinance["recurring"] =
    /\btodo mes\b|\btodos os meses\b|\ba cada mes\b|\btodo dia\s+\d{1,2}\b|\bmensal\b|\bmensalmente\b|\bmensalidade\b|\bassinatura\b/.test(n) ? "mensal"
    : /\btoda semana\b|\btoda (segunda|terca|quarta|quinta|sexta)\b|\btodo (sabado|domingo)\b|\bsemanal\b|\bsemanalmente\b/.test(n) ? "semanal"
    : null;
  const dueDayMatch = n.match(/\b(?:todo dia|dia)\s+(\d{1,2})\b/);
  const dueDay = recurring && dueDayMatch ? Math.max(1, Math.min(31, Number(dueDayMatch[1]))) : null;

  // tipo: verbo > pessoa > regra aprendida > categoria de entrada > contexto
  const learnedKind = rules.find((r) => r.kind && cat.learned && norm(r.term) === cat.matchedTerm)?.kind;
  const correctedTerm = cat.correction?.confident ? cat.correction.term : null;
  const correctedIncome = correctedTerm
    ? hasAny(correctedTerm, [...INCOME_VERBS, ...INCOME_TERMS, "salario", "reembolso", "estorno"])
    : null;
  const correctedExpense = correctedTerm
    ? hasAny(correctedTerm, [...EXPENSE_VERBS, ...EXPENSE_TERMS])
    : null;
  const neutralPayment = /\b(pix|transferencia|deposito|ted|doc)\b/.test(n);
  let kind: TxKind = "gasto";
  let kindConfidence = 0.55;
  let ambiguousKind = false;
  if (/\btroco\b/.test(n)) { kind = "gasto"; kindConfidence = 0.95; }
  else if (incomeVerb && !expenseVerb) { kind = "entrada"; kindConfidence = 0.96; }
  else if (expenseVerb && !incomeVerb) { kind = "gasto"; kindConfidence = 0.96; }
  else if (personHit.direction) { kind = personHit.direction; kindConfidence = 0.93; }
  else if (learnedKind) { kind = learnedKind; kindConfidence = 0.95; }
  else if (correctedIncome && !correctedExpense) { kind = "entrada"; kindConfidence = 0.9; }
  else if (correctedExpense && !correctedIncome) { kind = "gasto"; kindConfidence = 0.9; }
  else if (isIncomeCategory(cat.category) && cat.matchedTerm) { kind = "entrada"; kindConfidence = 0.88; }
  else if (neutralPayment && (cat.category === "Outros" || cat.category === "Outras entradas" || !cat.matchedTerm)) {
    // "pix 50" é neutro de direção: pergunta na prévia em vez de
    // pré-selecionar Saída. com categoria concreta, é gasto
    ambiguousKind = true; kindConfidence = 0.4;
  }
  else if (cat.confidence >= 0.8 && cat.category !== "Outros" && cat.category !== "Outras entradas") {
    kind = isIncomeCategory(cat.category) ? "entrada" : "gasto";
    kindConfidence = 0.85;
  }
  else if (!cat.matchedTerm && !personHit.person) {
    ambiguousKind = amount.confidence < 0.98;
    kindConfidence = ambiguousKind ? 0.45 : 0.7;
  }

  if (!(categoriesForKind(kind) as readonly string[]).includes(cat.category)) {
    cat = inferFinanceCategory(categoryText, rules, { amountCents: amount.cents, kind });
  }

  // valor solto sem pista pode ser quantidade ("cadeiras 3");
  // palavra + valor ("ana 50") vira prévia ambígua que pergunta
  const hasClue = Boolean(incomeVerb || expenseVerb || cat.matchedTerm || personHit.person || explicitMoney || amount.installments || recurring || neutralPayment
    || (amount.cents >= 1000 && /[a-z]{3,}/.test(n.replace(/\d+/g, ""))));
  if (!hasClue) return null;
  if (amount.confidence <= 0.82 && !cat.matchedTerm && !incomeVerb && !expenseVerb && !personHit.person
      && !/[a-z]{3,}/.test(n.replace(/\d+/g, ""))) return null;

  let desc = ` ${n} `;
  const strip = (re: RegExp) => { desc = desc.replace(re, " "); };
  const consumedWords = amount.consumed
    .replace(/[0-9]+(?:[.,][0-9]+)?/g, " ")
    .replace(/r\$/g, " ")
    .replace(/\b(paguei|dei|entreguei|recebi|troco|parcela|parcelas|vezes|dividido|metade|era|custava|por|de|em|x|k|mil|milhao|milhoes|reais|real|centavos?|conto|contos|pila|pilas|mangos|pratas|pau)\b/g, " ")
    .split(/\s+/)
    .filter((w) => w && !(w in UNITS) && w !== "e")
    .join(" ")
    .replace(/\s+/g, " ").trim();
  strip(new RegExp(amount.consumed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  if (consumedWords) desc = ` ${consumedWords} ${desc} `;
  strip(/\b\d+x\b/g);
  strip(/\b\d+\s+(vezes|parcelas?)\b/g);
  for (const c of dateHit.consumed) strip(new RegExp(c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  strip(/\b(gastei|paguei|pagou|pagar|comprei|recebi|recebeu|ganhei|entrou|caiu|depositei|vendi|saquei|transferi|transferiu|mandei|mandou|enviei|emprestei|emprestou|devolvi|devolveu|quitei|assinei|renovei|debitei|faturei|pingou|torrei|cobraram|debitou|saiu|parcelei|contratei|aluguei|reservei|encomendei|descontou|estornou|reembolsou|depositou|creditou)\b/g);
  strip(/\b(todo mes|todos os meses|a cada mes|todo dia \d{1,2}|mensal|mensalmente|mensalidade|toda semana|semanal|semanalmente|assinatura|sem juros|parcelado|a vista)\b/g);
  if (recurring) strip(/\b(todo|toda|todos|todas)\b/g);
  strip(/\b(no pix|via pix|no cartao de credito|no cartao de debito|no cartao|no credito|no debito|em dinheiro|em especie|no boleto|de troco|troco|na conta|da conta)\b/g);
  strip(/r\$/g);
  strip(/\b(reais|real|conto|contos|pila|pilas|mangos|pratas|pau|centavos?)\b/g);
  strip(/\bparcela \d{1,2}\/\d{1,2}\b/g);
  strip(/\b\d{1,2}h\d{0,2}\b/g);
  strip(/\b\d{1,2}:\d{2}\b/g);
  strip(/\b(?:com\s+)?\d{1,3}\s*%\s*(?:de\s+)?desconto\b/g);
  strip(/\bdesconto\s+de\s+\d+(?:[.,]\d+)?\b/g);
  strip(/\b\d+(?:[.,]\d+)?\s+de\s+desconto\b/g);
  strip(/\b(desconto de|com desconto|dividido em|em \d+ vezes|de)\b/g);
  // nome do cartão é pagamento, não descrição ("mercado nubank",
  // "cartao nubank mercado"); "fatura nubank" mantém, é a coisa em si
  if (payment.cardName) {
    const cardTerm = norm(payment.cardName).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    strip(new RegExp(`\\bcartao\\s+${cardTerm}\\b`, "g"));
    const withoutCard = desc.replace(new RegExp(`\\b${cardTerm}\\b`, "g"), " ");
    const rest = withoutCard.replace(/[^a-z ]/g, " ").split(/\s+/).filter(Boolean);
    if (rest.length >= 1 && !(rest.length === 1 && /^(fatura|conta|boleto)$/.test(rest[0]))) {
      desc = withoutCard;
    }
  }
  if (personHit.person) {
    const without = desc.replace(new RegExp(`\\b(pra|para|pro|me|${norm(personHit.person)})\\b`, "g"), " ");
    if (without.replace(/[^a-z]/g, "").length >= 3) desc = without;
    else desc = desc.replace(/\bme\b/g, " ");
  }
  desc = desc.replace(/\s+/g, " ").replace(/^[\s,.\-–—:;/]+|[\s,.\-–—:;/]+$/g, "").trim();
  desc = desc.replace(/^(no|na|em|de|do|da|com|por|pra|para|pro|o|a|os|as|um|uma)\s+/, "").trim();
  desc = desc.replace(/\s+(por|de|em|no|na|com|pra|para|pro)$/, "").trim();
  const originalDescription = capitalize(desc || cat.matchedTerm || (personHit.person ? "Transferência" : kind === "entrada" ? "Entrada" : "Gasto"));
  let correction: FuzzyCorrection | null = null;
  let description = originalDescription;
  if (cat.category === "Alimentação" && /\broxinho\b/i.test(description)
      && !/açaí|acai/i.test(description)) {
    description = description.replace(/\broxinho\b/i, "Açaí (roxinho)");
  }
  if (cat.correction) {
    const tokenRe = new RegExp(`\\b${cat.correction.from}\\b`, "i");
    if (tokenRe.test(originalDescription)) {
      const suggested = originalDescription.replace(tokenRe, cat.correction.to);
      if (suggested !== originalDescription) {
        description = suggested;
        correction = {
          from: cat.correction.from,
          to: cat.correction.to,
          originalDescription,
          suggestedDescription: suggested,
        };
      }
    }
  }

  const amountConfidence =
    amount.confidence < 0.85 && (cat.matchedTerm || incomeVerb || expenseVerb || neutralPayment)
      ? Math.max(amount.confidence, 0.9)
      : amount.confidence;
  const fieldConfidence = {
    amount: amountConfidence,
    kind: kindConfidence,
    category: cat.confidence,
    date: dateHit.confidence,
  };
  const uncertain: string[] = [];
  if (fieldConfidence.kind < 0.75) uncertain.push("tipo", "kind");
  if (fieldConfidence.category < 0.75) uncertain.push("categoria", "category");
  if (fieldConfidence.amount < 0.85) uncertain.push("valor");
  if (fieldConfidence.date < 0.75) uncertain.push("data");
  const confidence = Math.min(
    fieldConfidence.amount,
    (fieldConfidence.kind + fieldConfidence.category + fieldConfidence.amount) / 3,
  );

  const ultimaParcela = amount.installments
    ? amount.cents - amount.installments.eachCents * (amount.installments.count - 1)
    : null;
  const parcelasTexto = amount.installments
    ? ` · ${amount.installments.count}x de ${brl(amount.installments.eachCents)}${ultimaParcela !== amount.installments.eachCents ? `, última de ${brl(ultimaParcela ?? 0)}` : ""}`
    : "";
  const summary = `${kind === "entrada" ? "Entrada" : "Saída"}: ${brl(amount.cents)} · ${description} (${cat.category}${cat.subcategory ? ` · ${displayFinanceTerm(cat.subcategory).toLowerCase()}` : ""})${parcelasTexto}${recurring ? ` · todo ${recurring === "mensal" ? "mês" : "semana"}${dueDay ? `, dia ${dueDay}` : ""}` : ""}${cat.learned ? " · aprendido de você" : ""}`;

  return {
    kind,
    description,
    category: cat.category,
    subcategory: cat.subcategory,
    alternatives: cat.alternatives,
    amountCents: amount.cents,
    date: dateHit.date,
    confidence,
    fieldConfidence,
    uncertain,
    ambiguousKind: ambiguousKind || undefined,
    paymentMethod: payment.method,
    cardName: payment.cardName,
    person: null,
    installments: amount.installments,
    recurring,
    dueDay,
    learned: cat.learned,
    matchedTerm: cat.learned ? cat.matchedTerm : null,
    correction,
    summary,
  };
}

export function parseFinanceList(input: string, opts: FinanceParseOptions): ParsedFinance[] {
  const text = input.slice(0, 5000).trim();
  if (!text) return [];
  const single = parseFinance(text, opts);
  const hasSeparator = /;|\s+e\s+|,\s+(?=[a-zà-ÿ])|\s\+\s|\n/i.test(text);
  const amountCount = (norm(text).match(/\d+(?:[.,]\d+)?/g) ?? []).length;
  if (!hasSeparator || amountCount < 2 || /\btroco\b|\bdesconto\b|\bcentavos?\b/.test(norm(text))) {
    return single ? [single] : [];
  }
  const segments = text
    .split(/\s*;\s*|\s+e\s+(?=[a-zà-ÿ0-9])|,\s+(?=[a-zà-ÿ])|\s\+\s|\n+/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 50);
  if (segments.length < 2) return single ? [single] : [];
  const parsed = segments.map((s) => parseFinance(s, opts));
  if (parsed.some((p) => !p)) return single ? [single] : [];
  // data/pagamento ditos uma vez valem para todos
  const globalDate = extractFinanceDate(norm(text), opts.today);
  const segmentHasDate = (seg: string) =>
    /\b(hoje|ontem|anteontem|amanha|dia \d{1,2}|\d{1,2}\/\d{1,2}|semana passada|mes passado|segunda|terca|quarta|quinta|sexta|sabado|domingo)\b/i.test(seg);
  return (parsed as ParsedFinance[]).map((p, i) => ({
    ...p,
    date: globalDate.consumed.length > 0 && !segmentHasDate(segments[i])
      ? globalDate.date
      : p.date,
  }));
}
