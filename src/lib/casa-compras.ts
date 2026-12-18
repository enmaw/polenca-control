import type { TaskList } from "./types";

export interface CasaComprasHit {
  list: Exclude<TaskList, "geral">;
  title: string;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function capitalize(s: string): string {
  const t = s.trim().replace(/\s+/g, " ");
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

const ITEMS = [
  "detergente", "sabao em po", "sabao liquido", "amaciante", "agua sanitaria",
  "desinfetante", "esponja", "papel higienico", "papel toalha", "guardanapo",
  "saco de lixo", "saco lixo", "vassoura", "rodo", "balde", "pano de chao",
  "pano de prato", "lustra moveis", "inseticida", "repelente", "alcool",
  "pilha", "pilhas", "lampada", "vela", "fosforo", "isqueiro", "filtro de agua",
  "filtro do cafe", "coador", "saco plastico", "papel aluminio", "papel filme",
  "detergente neutro", "cloro", "multiuso", "limpa vidro", "cera",
  "sabonete", "shampoo", "condicionador", "pasta de dente", "creme dental",
  "escova de dente", "fio dental", "desodorante", "protetor solar",
  "absorvente", "fralda", "lenco umedecido", "algodao", "cotonete", "remedio",
  "bombril", "candida",
  "barbeador", "lamina de barbear", "creme hidratante", "perfume",
  "arroz", "feijao", "macarrao", "farinha", "acucar", "sal", "oleo", "azeite",
  "cafe", "leite", "queijo", "manteiga", "margarina", "ovo", "ovos", "pao",
  "presunto", "mortadela", "frango", "carne", "peixe", "atum", "sardinha",
  "tomate", "cebola", "alho", "batata", "cenoura", "alface", "banana", "maca",
  "laranja", "limao", "fruta", "frutas", "verdura", "legume", "legumes",
  "iogurte", "requeijao", "biscoito", "bolacha", "chocolate", "sorvete",
  "refrigerante", "suco", "cerveja", "vinho", "agua mineral", "galao de agua",
  "aveia", "granola", "mel", "geleia", "molho de tomate", "ketchup", "maionese",
  "mostarda", "vinagre", "tempero", "pipoca", "amendoim", "castanha",
  "racao", "areia", "areia de gato", "areia gatos", "areia gato", "areia higienica",
  "sache", "petisco", "granulado higienico", "tapete higienico",
  "churu", "whiskas", "pipicat", "comida de gato", "comida de cachorro",
  "parafuso", "prego", "fita adesiva", "cola", "tesoura", "caderno", "caneta",
  "lapis", "borracha", "envelope", "caixa organizadora", "cabide", "toalha",
  "lencol", "fronha", "travesseiro", "cobertor", "edredom", "cortina",
  "panela", "frigideira", "prato", "copo", "talher", "garfo", "faca", "colher",
  "pote", "garrafa termica", "extensao", "tomada", "chuveiro", "torneira",
];

const ITEM_RE = new RegExp(
  `\\b(${ITEMS.map((i) => i.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`,
);

const NOT_SHOPPING =
  /\b(passagem|ingresso|presente|curso|assinatura|celular|notebook|computador|carro|moto|imovel|apartamento|terreno|acao|acoes|bitcoin|dolar|euro|viagem|hotel|show|cinema)\b/;

const CHORES: RegExp[] = [
  /\b(limpar|faxinar|arrumar|organizar|aspirar|varrer|passar pano|passar aspirador)\b.*\b(casa|quarto|cozinha|banheiro|sala|armario|guarda-roupa|guarda roupa|geladeira|fogao|chao|janela|quintal|varanda|escritorio de casa)\b/,
  /\b(lavar|estender|guardar|passar|dobrar)\b.*\b(roupa|roupas|louca|prato|pratos|coberta|lencol)\b/,
  /\b(tirar|levar|colocar)\b.*\b(lixo|reciclagem)\b/,
  /\b(regar|molhar|podar)\b.*\b(planta|plantas|jardim|horta)\b/,
  /\b(trocar|limpar)\b.*\b(areia do gato|caixa de areia)\b/,
  /\b(dar|colocar|trocar)\b.*\b(comida|racao|agua)\b.*\b(gato|gatos|cachorro|pet)\b/,
  /\b(consertar|trocar|arrumar|instalar)\b.*\b(lampada|torneira|chuveiro|fechadura|tomada|filtro|vazamento|porta|janela|descarga|ralo|cano)\b/,
  /\b(fazer|dar)\b.*\b(faxina|limpeza geral)\b/,
  /\b(guardar|organizar)\b.*\b(compras|mercado|feira)\b/,
  /\b(limpar|lavar)\b.*\b(banheiro|cozinha|quintal|varanda|carro)\b/,
  /^(faxina|limpeza da casa|arrumacao da casa)$/,
];

const SHOPPING_INTENT =
  /^(?:eu\s+)?(?:preciso|quero|tenho que|nao esquecer de|lembrar de|vou|ir)?\s*(comprar|pegar|buscar|repor|encomendar)\s+(.+)$/;
const MISSING_INTENT = /^(?:falta|faltam|faltou|acabou|acabaram|terminou|terminaram|preciso de|necessito de|ta faltando|esta faltando|tao faltando|estao faltando)\s+(.+)$/;

function cleanItem(raw: string): string {
  return capitalize(
    raw
      .replace(/^(?:de|do|da|dos|das|um|uma|uns|umas|o|a|os|as)\s+/i, "")
      .replace(/\s+(?:no mercado|na feira|no pet shop|na farmacia|pra casa|para casa)$/i, "")
      .trim(),
  );
}

export function detectCasaCompras(text: string): CasaComprasHit | null {
  const original = text.trim().replace(/\s+/g, " ");
  if (!original) return null;
  const n = norm(original);

  const explicit = original.match(/^(casa|compras|lista de compras|mercado)\s*:\s*(.+)$/i);
  if (explicit) {
    const list = norm(explicit[1]) === "casa" ? "casa" : "compras";
    return { list, title: cleanItem(explicit[2]) };
  }
  if (/\b(lista de compras|lista do mercado)\b/.test(n)) {
    const item = original.replace(/.*?(?:lista de compras|lista do mercado)\s*:?\s*/i, "");
    if (item && norm(item) !== n) return { list: "compras", title: cleanItem(item) };
  }

  const hasItem = ITEM_RE.test(n);

  // "comprar detergente pra lavar louça" é compra: comprar manda antes do afazer
  const shopping = n.match(SHOPPING_INTENT);
  if (shopping) {
    const itemNorm = shopping[2];
    if (NOT_SHOPPING.test(itemNorm)) return null;
    const shortItem =
      itemNorm.split(" ").length <= 4 && !/\b(pra|para|pro|com|no projeto)\b/.test(itemNorm);
    if (hasItem || shortItem) {
      const idx = n.indexOf(itemNorm);
      return { list: "compras", title: cleanItem(original.slice(idx)) };
    }
    return null;
  }

  // "guardar as compras" é afazer, não item
  for (const re of CHORES) {
    if (re.test(n)) return { list: "casa", title: capitalize(original) };
  }

  const missing = n.match(MISSING_INTENT);
  if (missing) {
    const itemNorm = missing[1];
    // "falta entregar o relatório" / "falta dinheiro" não é compra.
    if (/^(entregar|fazer|pagar|ligar|dinheiro|tempo|pouco|muito)\b/.test(itemNorm)) return null;
    if (hasItem || itemNorm.split(" ").length <= 4) {
      const idx = n.indexOf(itemNorm);
      return { list: "compras", title: cleanItem(original.slice(idx)) };
    }
    return null;
  }

  // item solto, sem verbo: "detergente", "2 detergentes" (plural simples)
  const bare = n.replace(/^\d+\s*(?:x\s*)?/, "");
  const bareSingular = bare.replace(/s$/, "");
  if (ITEMS.includes(bare) || ITEMS.includes(bareSingular) ||
      /^(racao|areia|petisco|sache)\b.*\b(gato|gatos|cachorro|pet)\b/.test(bare)) {
    return { list: "compras", title: cleanItem(original.replace(/^\d+\s*(?:x\s*)?/, "")) };
  }

  return null;
}

export interface CasaProgress {
  open: number;
  doneToday: number;
  ratio: number;
}

export function casaProgress(
  tasks: { done: boolean; completedAt: string | null }[],
  today: string,
): CasaProgress {
  const open = tasks.filter((t) => !t.done).length;
  const doneToday = tasks.filter((t) => {
    if (!t.done || !t.completedAt) return false;
    const d = new Date(t.completedAt);
    if (Number.isNaN(d.getTime())) return t.completedAt.slice(0, 10) === today;
    const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return local === today;
  }).length;
  const total = open + doneToday;
  return {
    open,
    doneToday,
    ratio: open === 0 ? 1 : total > 0 ? doneToday / total : 0,
  };
}
