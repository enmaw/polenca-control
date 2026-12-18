// CATEGORY_TERMS deriva de SUBCATEGORY_TERMS, pra não dessincronizar

import { EXTRA_SUBCATEGORY_TERMS_V24 } from "./finance-dictionary-v24";
import { EXTRA_SUBCATEGORY_TERMS_PET } from "./finance-dictionary-pet";

export type FinanceKind = "gasto" | "entrada";

export const EXPENSE_CATEGORIES = [
  "Moradia",
  "Mercado",
  "Alimentação",
  "Transporte",
  "Saúde",
  "Educação",
  "Lazer",
  "Assinaturas",
  "Compras",
  "Pet",
  "Outros",
] as const;

export const INCOME_CATEGORIES = [
  "Salário",
  "Renda extra",
  "Reembolso",
  "Investimentos",
  "Outras entradas",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type IncomeCategory = (typeof INCOME_CATEGORIES)[number];
export type FinanceCategory = ExpenseCategory | IncomeCategory;

export const CATEGORIES = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES] as const;

export function categoriesForKind(
  kind: FinanceKind,
): readonly ExpenseCategory[] | readonly IncomeCategory[] {
  return kind === "entrada" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
}

export function isExpenseCategory(category: string): category is ExpenseCategory {
  return (EXPENSE_CATEGORIES as readonly string[]).includes(category);
}

export function isIncomeCategory(category: string): category is IncomeCategory {
  return (INCOME_CATEGORIES as readonly string[]).includes(category);
}

export function defaultCategoryForKind(kind: FinanceKind): FinanceCategory {
  return kind === "entrada" ? "Outras entradas" : "Outros";
}

export interface SubcategoryTerms {
  category: string;
  subcategory: string;
  terms: string[];
}

const RAW_SUBCATEGORY_TERMS: Record<string, Record<string, string[]>> = {
  "Moradia": {
    "aluguel e condominio": [
      "aluguel", "aluguel casa", "aluguel apartamento", "aluguel ap", "aluguel imovel",
      "aluguel mensal", "pagamento aluguel", "condominio", "taxa condominio", "taxa de condominio",
      "condominio mensal", "fundo de reserva condominio", "chamada de capital condominio", "iptu",
      "iptu parcelado", "financiamento imovel", "financiamento imobiliario", "prestacao imovel",
      "prestacao casa", "prestacao apartamento", "prestacao financiamento imovel", "hipoteca",
      "casa propria prestacao", "seguro residencial", "seguro residencia", "fianca locaticia",
      "caucao aluguel", "deposito caucao", "imobiliaria", "taxa imobiliaria",
      "taxa de administracao imobiliaria", "quinto andar aluguel", "quintoandar aluguel",
      "loft aluguel", "taxa de lixo", "coleta de lixo taxa", "contribuicao iluminacao publica",
      "iluminacao publica", "cip energia", "consorcio imovel", "taxa lixo prefeitura",
      "imposto predial",
    ],
    "contas da casa": [
      "conta de luz", "conta luz", "luz", "energia eletrica", "conta de energia", "conta energia",
      "fatura energia", "boleto energia", "energia", "enel", "enel sp", "enel rio", "enel ceara",
      "enel goias", "cpfl", "cpfl paulista", "cpfl piratininga", "cemig", "cemig distribuicao",
      "copel", "copel distribuicao", "celesc", "equatorial energia", "equatorial", "energisa",
      "neoenergia", "neoenergia coelba", "coelba", "celpe", "neoenergia pernambuco", "cosern",
      "neoenergia cosern", "elektro", "edp energia", "edp sp", "edp es", "light energia", "light s a",
      "amazonas energia", "roraima energia", "ceee equatorial", "sulgipe", "celg", "ceb distribuicao",
      "dme distribuicao", "conta de agua", "conta agua", "agua", "esgoto", "conta de agua e esgoto",
      "fatura agua", "boleto agua", "sabesp", "sanepar", "copasa", "corsan", "caesb", "embasa",
      "cagece", "compesa", "casan", "saneago", "aguas do rio", "igua saneamento", "brk ambiental",
      "aegea", "aguas guariroba", "aguas de manaus", "caema", "caern", "cagepa", "deso", "saneatins",
      "cosama", "caerd", "caesa", "caer", "cesan", "saae", "dmae", "conta de gas", "conta gas",
      "gas encanado", "gas natural conta", "comgas", "naturgy", "ceg gas", "gas brasiliano", "scgas",
      "bahia gas", "copergas", "cegas", "algas gas", "telefone fixo", "conta telefone fixo",
      "conta de telefone", "telefone",
    ],
    "internet e celular": [
      "internet", "internet fibra", "fibra optica", "banda larga", "internet residencial",
      "conta de internet", "fatura internet", "wifi mensalidade", "roteador mensalidade", "vivo",
      "vivo fibra", "vivo movel", "vivo pos", "vivo controle", "vivo pre", "recarga vivo",
      "fatura vivo", "conta vivo", "claro", "claro movel", "claro net", "net claro", "claro fibra",
      "claro pos", "claro controle", "recarga claro", "fatura claro", "conta claro", "tim",
      "tim controle", "tim fibra", "tim pos", "tim pre", "recarga tim", "fatura tim", "conta tim",
      "oi", "oi fibra", "oi movel", "oi pos", "recarga oi", "fatura oi", "algar telecom", "algar",
      "brisanet", "desktop internet", "vero internet", "unifique", "ligga telecom", "tely",
      "mob telecom", "sumicity", "giga mais fibra", "amigo internet", "nossanet", "plano celular",
      "plano movel", "plano de celular", "conta de celular", "conta celular", "fatura celular",
      "recarga celular", "recarga de celular", "pos pago", "pos-pago", "plano pos pago",
      "plano controle celular", "credito celular", "recarga pre pago", "pre pago recarga",
      "pacote de dados celular", "internet movel", "e-sim recarga", "esim recarga",
    ],
    "reparos e manutencao": [
      "reparo casa", "conserto casa", "manutencao casa", "reforma casa", "reforma apartamento",
      "material de construcao", "material construcao casa", "leroy merlin", "telhanorte", "sodimac",
      "dicico construcao", "c&c casa construcao", "c e c construcao", "obramax construcao",
      "quero quero construcao", "tumelero construcao", "cassol construcao", "encanador", "eletricista",
      "pedreiro", "pintor parede casa", "marceneiro casa", "chaveiro casa", "vidraceiro casa",
      "serralheiro casa", "tecnico geladeira conserto", "assistencia tecnica eletro casa",
      "conserto geladeira casa", "conserto maquina lavar casa", "conserto ar condicionado casa",
      "instalacao ar condicionado casa", "manutencao ar condicionado casa",
      "limpeza ar condicionado casa", "vazamento casa encanador", "desentupidora casa",
      "desentupimento casa", "dedetizacao casa", "controle pragas casa", "impermeabilizacao casa",
      "cimento construcao", "areia construcao", "brita construcao", "areia", "tijolo construcao",
      "bloco construcao parede", "tinta parede casa", "massa corrida parede", "argamassa construcao",
      "rejunte piso casa", "piso casa construcao", "porcelanato piso casa", "azulejo parede casa",
      "revestimento parede casa", "torneira casa", "chuveiro casa banheiro", "vaso sanitario casa",
      "caixa acoplada vaso casa", "pia cozinha casa", "cuba pia casa", "fechadura porta casa",
      "macaneta porta casa", "dobradica porta casa", "parafuso casa ferramenta",
      "prego casa ferramenta", "mangueira jardim casa", "fio eletrico casa", "cabo eletrico casa",
      "tomada casa eletrica", "interruptor casa eletrica", "disjuntor casa eletrica",
      "cano pvc casa encanamento", "registro agua casa", "sifao pia casa", "ralo banheiro casa",
      "box banheiro vidro casa", "janela casa vidro", "porta casa madeira", "telha casa construcao",
      "calha casa construcao", "gesso casa construcao", "drywall casa construcao", "forro pvc casa",
      "chave casa copia", "copia chave casa", "troca fechadura casa", "gas de cozinha",
      "botijao de gas", "botijao gas cozinha", "gas glp botijao", "ultragaz botijao",
      "supergasbras botijao", "liquigas botijao", "copagaz botijao", "tinta",
    ],
    "servicos da casa": [
      "faxina", "faxineira", "diarista", "diaria faxina casa", "empregada domestica",
      "salario diarista casa", "lavanderia roupa casa", "lavanderia", "passadeira roupa casa",
      "baba crianca casa", "cuidadora crianca casa", "jardineiro casa", "jardinagem casa servico",
      "piscineiro casa", "limpeza piscina casa", "mudanca casa frete", "frete mudanca casa",
      "carreto mudanca casa", "frete casa", "montador de moveis casa", "montagem moveis casa",
      "personal organizer casa", "organizacao casa servico", "limpeza pos obra casa",
      "limpeza sofa casa servico", "limpeza tapete casa servico",
      "impermeabilizacao sofa casa servico", "getninjas servico casa", "parafuzo servico casa",
      "triider servico casa",
    ],
  },

  "Mercado": {
    "supermercado": [
      "mercado", "supermercado", "super mercado", "mercadinho", "minimercado", "mini mercado",
      "atacarejo", "atacadao", "atacadao dia a dia", "assai", "assai atacadista", "carrefour",
      "carrefour express", "carrefour bairro", "pao de acucar", "mini extra", "extra mercado",
      "extra hiper", "big supermercado", "hipermercado big", "nacional supermercado", "zaffari",
      "bourbon supermercado", "bourbon hipermercado", "angeloni", "giassi", "bistek",
      "imperatriz supermercado", "condor supermercado", "super condor", "muffato", "super muffato",
      "irmaos muffato", "festival supermercado", "cidade cancao", "stock atacadista",
      "fort atacadista", "komprao", "super luna", "bh supermercados", "supermercados bh",
      "epa supermercado", "mart minas", "villefort", "abc supermercados", "apoio mineiro",
      "supermercado rena", "super nosso", "verdemar", "zona sul supermercado", "mundial supermercado",
      "guanabara supermercado", "prezunic", "supermarket rio", "rede economia",
      "princesa supermercado", "campeao supermercado", "costa azul supermercado", "hirota",
      "sonda supermercado", "negreiros supermercado", "lopes supermercado", "chama supermercado",
      "rossi supermercado", "pastorinho supermercado", "trimais", "bergamini supermercado",
      "coop supermercado", "sumerbol", "covabra", "savegnago", "jau serve", "tonin supermercado",
      "amigao supermercado", "dalben supermercado", "mateus supermercado", "mix mateus",
      "novo atacarejo", "gbarbosa", "hiper ideal", "rede mix supermercado", "atakarejo",
      "mercantil rodrigues", "sao luiz supermercado", "pinheiro supermercado", "lagoa supermercado",
      "cometa supermercado", "centerbox", "frangolandia", "nordestao", "favorita supermercado",
      "super show supermercado", "rede mais supermercado", "queiroz atacadao",
      "mar vermelho supermercado", "formosa supermercado", "lider supermercado",
      "economico supermercado", "yamada supermercado", "db supermercados", "nova era supermercado",
      "super adega", "tatico supermercado", "dia a dia supermercado", "super maia", "costa atacadao",
      "bramil supermercado", "estrela supermercado", "comper", "fort supermercado", "big lar",
      "modelo supermercado", "pantanal supermercado", "unisuper", "asun supermercado",
      "rede vivo supermercado", "macromix", "stock center", "via atacadista", "super util",
      "brasao supermercado", "cooper supermercado", "top supermercados", "brasil atacadista",
      "direto do campo supermercado", "tenda atacado", "roldao atacadista", "giga atacado",
      "max atacadista", "spani atacadista", "villarreal supermercado", "confianca supermercado",
      "tauste supermercado", "paguemenos supermercado", "atacadao fort", "dia supermercado", "makro",
      "makro atacadista", "sam's club", "sams club", "costco mercado", "mercado livre compras mercado",
      "ifood mercado", "rappi mercado", "mercado delivery compras", "compras do mes", "compra do mes",
      "compras mercado", "compra mercado", "mkt", "mercado semanal", "feira do mes compras",
    ],
    "feira e hortifruti": [
      "feira", "feira livre", "feira da semana", "hortifruti", "hortifruti natural da terra",
      "natural da terra", "oba hortifruti", "sacolao", "varejao", "quitanda", "frutaria", "verdurao",
      "mercado municipal", "mercadao", "ceasa", "feirante", "banca da feira", "banca de frutas",
      "frutas da feira", "verduras da feira", "legumes da feira", "horta", "produtos organicos feira",
      "cesta organica", "cesta de verduras", "cesta de frutas", "cesta basica alimentos",
      "cesta basica", "sacolao delivery",
    ],
    "padaria": [
      "padaria", "panificadora", "confeitaria", "padaria e confeitaria", "benjamin a padaria",
      "padaria real", "pao frances", "pao de sal", "paozinho", "pao integral", "pao de forma",
      "pao brioche", "pao de queijo", "pao doce", "sonho padaria", "croissant", "bolo", "bolo simples",
      "bolo de cenoura", "bolo de chocolate", "bolo de fuba", "bolo de milho", "torta doce padaria",
      "biscoito padaria", "rosca padaria", "broa", "cuca", "panetone", "chocotone", "colomba pascal",
      "pao sirio", "pao arabe", "pao de hamburguer pacote", "pao de hot dog pacote", "torrada pacote",
      "bisnaguinha", "pao sovado", "pao caseiro", "frios padaria", "presunto e queijo padaria",
    ],
    "acougue e peixaria": [
      "acougue", "casa de carnes", "casa de carne", "peixaria", "swift loja de carnes", "swift carnes",
      "friboi", "sadia", "perdigao", "seara", "aurora alimentos", "pamplona alimentos", "carne",
      "carne moida", "carne bovina", "contra file", "file mignon", "alcatra", "patinho carne", "acem",
      "musculo carne", "costela bovina", "picanha", "fraldinha", "maminha", "cupim", "lagarto carne",
      "coxao mole", "coxao duro", "bife", "bisteca", "carne de porco", "lombo suino", "pernil suino",
      "costelinha de porco", "bacon", "linguica", "linguica calabresa", "linguica toscana", "salsicha",
      "frango", "peito de frango", "coxa de frango", "sobrecoxa", "asa de frango", "frango inteiro",
      "file de frango", "sassami", "peixe", "file de peixe", "tilapia", "salmao", "atum fresco",
      "sardinha fresca", "camarao", "lula frutos do mar", "polvo frutos do mar", "mariscos",
      "carne seca", "charque", "carne de sol", "mocoto carne", "figado bovino", "dobradinha carne",
      "rabada carne", "ossobuco", "hamburguer congelado", "carne de hamburguer", "nuggets",
      "empanado de frango", "steak de frango", "presunto", "mortadela", "salame",
      "peito de peru fatiado", "blanquet de peru",
    ],
    "alimentos": [
      "arroz", "arroz integral", "arroz branco", "arroz parboilizado", "feijao", "feijao carioca",
      "feijao preto", "feijao fradinho", "lentilha", "grao de bico", "ervilha seca", "soja grao",
      "macarrao", "espaguete", "penne", "fusilli", "lasanha massa", "massa de pizza pronta",
      "massa de pastel", "farinha de trigo", "farinha de mandioca", "farinha de milho", "fuba",
      "amido de milho", "maizena", "polvilho", "tapioca goma", "goma de tapioca", "aveia", "granola",
      "cereal matinal", "sucrilhos", "corn flakes", "acucar", "acucar mascavo", "acucar demerara",
      "adocante", "mel", "geleia", "doce de leite", "leite condensado", "creme de leite", "leite",
      "leite integral", "leite desnatado", "leite sem lactose", "leite vegetal", "leite de aveia",
      "leite de soja", "leite em po", "iogurte", "iogurte grego", "coalhada", "kefir", "queijo",
      "queijo mussarela", "queijo prato", "queijo minas", "queijo coalho", "requeijao", "cream cheese",
      "ricota", "cottage", "manteiga", "margarina", "ovo", "ovos", "duzia de ovos", "bandeja de ovos",
      "oleo", "oleo de cozinha", "oleo de soja", "oleo de girassol", "azeite", "azeite de oliva",
      "vinagre", "sal", "sal grosso", "pimenta do reino", "temperos", "tempero pronto",
      "caldo de galinha tablete", "caldo de carne tablete", "shoyu", "molho de tomate",
      "extrato de tomate", "ketchup", "maionese", "mostarda", "molho barbecue", "molho de pimenta",
      "alho", "cebola", "tomate", "batata", "batata doce", "mandioca", "aipim", "inhame", "cenoura",
      "beterraba", "abobrinha", "abobora", "berinjela", "pepino", "pimentao", "alface", "rucula",
      "agriao", "couve", "espinafre", "brocolis", "couve flor", "repolho", "vagem", "quiabo", "chuchu",
      "milho verde", "milho de pipoca", "pipoca de microondas", "ervilha congelada",
      "seleta de legumes", "banana", "maca", "pera", "laranja", "limao", "mamao", "manga", "abacaxi",
      "melancia", "melao", "uva", "morango", "kiwi", "abacate", "goiaba", "maracuja", "coco fruta",
      "agua de coco garrafa", "frutas", "verduras", "legumes", "cafe", "cafe em po", "cafe soluvel",
      "capsulas de cafe", "cha", "cha de camomila", "cha mate", "erva mate", "chimarrao erva",
      "achocolatado", "nescau", "toddy", "chocolate", "barra de chocolate", "bombom caixa", "biscoito",
      "bolacha", "biscoito recheado", "bolacha agua e sal", "cream cracker", "wafer",
      "pipoca pronta pacote", "salgadinho pacote", "chips pacote", "batata palha", "amendoim",
      "castanha de caju", "castanha do para", "nozes", "amendoas", "uva passa", "tamaras",
      "pizza congelada", "lasanha congelada", "escondidinho congelado", "pao de queijo congelado",
      "coxinha congelada", "salgados congelados", "sorvete pote", "pote de sorvete", "acai pote",
      "polpa de fruta", "suco de caixinha", "suco concentrado", "refrigerante", "coca cola",
      "coca-cola", "guarana refrigerante", "fanta", "sprite", "pepsi", "agua mineral",
      "garrafa de agua", "galao de agua", "agua com gas", "agua tonica", "energetico lata",
      "red bull lata", "monster lata", "isotonico", "gatorade", "suco", "suco de laranja caixinha",
      "suco de uva integral", "bebida lactea", "yakult", "danone", "atum enlatado",
      "sardinha enlatada", "milho enlatado", "ervilha enlatada", "azeitona", "palmito",
      "cogumelo champignon", "sopas prontas", "miojo", "macarrao instantaneo", "cup noodles",
      "farofa pronta", "cuscuz milho flocao", "flocao de milho", "quinoa", "chia", "linhaca",
      "gergelim", "pasta de amendoim", "creme de avela", "nutella", "leite ninho", "farinha lactea",
      "mucilon", "papinha bebe", "formula infantil", "leite formula bebe", "comida de bebe potinho",
    ],
    "conveniencia": [
      "loja de conveniencia", "conveniencia posto", "oxxo", "am pm conveniencia", "ampm",
      "select conveniencia", "br mania", "star mart conveniencia", "mini mercado condominio",
      "mercadinho condominio", "honest market", "market4u", "vendinha", "mercearia",
      "armazem alimentos", "emporio alimentos", "loja de produtos naturais", "mundo verde",
      "produtos naturais loja", "loja de suplementos mercado", "casa de produtos naturais",
    ],
    "limpeza da casa": [
      "material de limpeza", "produtos de limpeza casa", "limpeza casa produtos", "detergente",
      "detergente louca", "sabao em po", "sabao liquido roupa", "sabao em barra limpeza",
      "amaciante roupa", "amaciante comfort", "comfort amaciante", "downy amaciante", "omo sabao",
      "ariel sabao", "ype detergente", "ype limpeza", "minuano limpeza", "veja limpeza", "cif limpeza",
      "bombril esponja aco", "esponja louca limpeza", "scotch brite esponja", "mr musculo limpeza",
      "vanish tira manchas", "pinho sol limpeza", "ajax limpeza", "harpic banheiro limpeza",
      "pato purific banheiro", "agua sanitaria limpeza", "candida limpeza", "alvejante roupa limpeza",
      "desinfetante casa limpeza", "limpa vidro casa", "lustra moveis limpeza", "cera piso casa",
      "removedor limpeza casa", "soda caustica limpeza", "vinagre limpeza casa",
      "bicarbonato limpeza casa", "inseticida casa", "repelente casa inseto", "veneno barata casa",
      "armadilha barata casa", "mata mosquito casa", "espiral mosquito casa", "papel higienico",
      "papel higienico casa", "lenco papel casa", "desodorizador ambiente casa",
      "aromatizador ambiente casa", "difusor ambiente casa", "essencia aromatizador casa",
      "papel aluminio cozinha", "papel filme cozinha", "papel toalha cozinha", "guardanapo papel casa",
      "saco lixo casa", "saco de lixo casa", "filme pvc cozinha",
    ],
  },

  "Alimentação": {
    "delivery": [
      "ifood", "ifd", "ifood delivery", "pedido ifood", "rappi", "rappi delivery", "ze delivery",
      "ze delivery bebidas", "uber eats", "ubereats", "aiqfome", "delivery much", "99food", "99 food",
      "keeta delivery", "james delivery", "delivery comida", "delivery restaurante", "pedido delivery",
      "taxa de entrega delivery", "taxa entrega ifood", "entrega comida aplicativo",
      "marmita delivery", "quentinha delivery", "comida delivery", "lanche delivery", "pizza delivery",
      "hamburguer delivery", "sushi delivery", "acai delivery", "sobremesa delivery", "rango delivery",
      "delivery",
    ],
    "restaurante e lanche": [
      "restaurante", "almoco restaurante", "jantar restaurante", "almoco fora", "jantar fora",
      "comer fora", "rango", "comida", "comida japonesa", "sushi", "temaki", "rodizio japones",
      "comida chinesa", "comida italiana", "comida mexicana", "comida arabe", "esfiha",
      "shawarma restaurante", "comida indiana", "comida tailandesa", "comida coreana", "churrascaria",
      "rodizio carne", "rodizio pizza", "pizzaria", "pizza", "hamburgueria", "hamburguer",
      "burger artesanal", "smash burger", "lanche", "lanche da tarde fora", "x salada", "x-salada",
      "x burguer", "x-burguer", "x bacon", "cachorro quente lanche", "hot dog lanche",
      "pastel feira lanche", "pastelaria", "coxinha lanchonete", "salgado lanchonete", "lanchonete",
      "cafeteria", "cafe na rua", "cafe cafeteria", "starbucks", "cafe starbucks", "padaria cafe fora",
      "brunch restaurante", "cafe da manha fora", "mcdonalds", "mc donalds", "mcdonald's",
      "burger king", "subway lanche", "pizza hut", "dominos pizza", "domino's pizza", "habibs",
      "giraffas", "bobs lanche", "bob's lanche", "outback", "outback steakhouse", "coco bambu",
      "china in box", "jin jin restaurante", "vivenda do camarao", "spoleto", "spoletto",
      "montana grill", "patroni pizza", "pizza prime", "ragazzo restaurante", "madero restaurante",
      "paris 6 restaurante", "fasano restaurante", "restaurante por quilo", "self service restaurante",
      "buffet restaurante", "marmita", "quentinha", "marmita restaurante", "prato feito restaurante",
      "pf restaurante", "acai", "acai tigela", "roxinho", "acai roxinho", "roxinho acai",
      "tigela roxinho", "copo roxinho", "sorvete", "sorveteria", "milk shake", "milkshake",
      "doceria", "doce doceria", "brigadeiro doceria", "cacau show", "kopenhagen", "brasil cacau",
      "chocolates brasil cacau", "ofner doceria", "amor aos pedacos doceria", "sodie doces",
      "bolo de aniversario festa", "bolo festa encomenda", "docinhos festa",
      "salgadinhos festa encomenda", "buffet festa infantil comida", "pipoca cinema lanche", "pipoca",
      "churros lanche", "crepe lanche", "tapioca lanche rua", "espetinho lanche",
      "espeto churrasco rua", "feijoada restaurante", "moqueca restaurante", "acaraje lanche",
      "vatapa restaurante", "baiao de dois restaurante",
    ],
    "bar e bebidas": [
      "bar", "boteco", "pub", "cervejaria", "barzinho", "happy hour", "cerveja", "breja",
      "cerveja artesanal", "chopp", "chope", "vinho", "garrafa de vinho bar", "drink bar",
      "drinks bar", "caipirinha", "caipiroska", "mojito bar", "whisky bar", "whiskey garrafa",
      "gin garrafa bebida", "vodka garrafa", "cachaca garrafa", "tequila garrafa", "rum garrafa",
      "espumante garrafa", "champanhe garrafa", "licor garrafa", "aperol spritz bar", "balada",
      "casa noturna", "festa balada", "ingresso festa", "ingresso balada", "camarote festa",
      "open bar festa", "aniversario bar comemoracao", "comemoracao bar", "resenha bar",
      "churrasco amigos", "churrasco familia festa", "festa aniversario comida bebida",
      "kit festa bebida", "bebida festa", "bebidas festa aniversario", "gelo festa bebida",
      "carvao churrasco festa",
    ],
  },

  "Transporte": {
    "app de transporte": [
      "uber", "uber viagem", "corrida uber", "uber moto", "uber comfort", "uber black", "uber x",
      "uberx", "uber flash", "uber envio", "99", "99pop", "99 pop", "99 viagem", "corrida 99",
      "99 moto", "99 entrega", "99 taxi", "99taxi", "indriver", "in driver", "cabify", "lady driver",
      "blablacar", "bla bla car", "maxim app transporte", "garupa app transporte", "app de transporte",
      "aplicativo transporte", "corrida aplicativo", "corrida app", "mototaxi app", "moto taxi",
      "taxi", "taxista", "radio taxi", "ponto de taxi", "corrida taxi", "transporte por aplicativo",
      "carona paga", "carona aplicativo",
    ],
    "transporte publico": [
      "onibus", "busao", "passagem de onibus", "passagem onibus", "onibus municipal", "metro",
      "passagem metro", "bilhete metro", "trem", "passagem trem", "cptm", "brt", "vlt", "monotrilho",
      "bilhete unico", "cartao transporte", "vale transporte", "recarga bilhete", "recarga transporte",
      "recarga cartao transporte", "integracao transporte", "sptrans", "riocard", "bilhete unico sp",
      "jae transporte rio", "cartao jae", "top transporte sp", "cartao top transporte",
      "vem transporte recife", "cartao vem", "metrocard", "cartao bem transporte",
      "passe escolar transporte", "meia passagem estudante", "transporte publico", "tarifa onibus",
      "tarifa metro", "passagem", "passagens onibus intermunicipal", "onibus intermunicipal",
      "onibus rodoviario", "rodoviaria passagem", "clickbus", "buser", "wemobi", "quero passagem",
      "viacao cometa onibus", "cometa onibus", "catarinense onibus", "viacao catarinense",
      "1001 onibus", "autoviacao 1001", "util onibus", "aguia branca onibus", "gontijo onibus",
      "itapemirim onibus", "guanabara onibus", "expresso guanabara", "real expresso onibus",
      "planalto onibus", "ouro e prata onibus", "eucatur onibus", "andorinha onibus", "penha onibus",
      "balsa travessia", "barca travessia", "ferry boat passagem", "teleferico passagem transporte",
      "bondinho transporte cidade",
    ],
    "combustivel e posto": [
      "gasolina", "gasolina comum", "gasolina aditivada", "etanol", "etanol combustivel",
      "alcool combustivel", "diesel", "diesel s10", "gnv", "gas natural veicular", "combustivel",
      "posto de gasolina", "posto gasolina", "posto combustivel", "abastecimento carro",
      "abasteci carro", "tanque gasolina", "shell", "posto shell", "ipiranga", "posto ipiranga",
      "posto br", "petrobras posto", "vibra energia posto", "ale combustiveis", "posto ale",
      "raizen posto", "ultragaz combustivel posto", "posto petrobras", "br distribuidora posto",
      "rede de postos combustivel", "gasolina moto", "combustivel moto", "combustivel carro",
      "aditivo combustivel carro", "arla 32 diesel",
    ],
    "veiculo e manutencao": [
      "carro", "moto", "motocicleta", "oficina", "oficina mecanica", "mecanico", "mecanica carro",
      "revisao do carro", "revisao carro", "revisao moto", "troca de oleo", "oleo motor",
      "oleo do carro", "filtro de oleo carro", "filtro de ar carro", "pneu", "pneus carro",
      "pneu moto", "borracharia", "bateria do carro", "bateria carro", "bateria moto",
      "alinhamento carro", "balanceamento carro", "geometria carro", "funilaria", "pintura do carro",
      "martelinho de ouro", "autopecas", "auto pecas", "pecas do carro", "pecas carro", "pecas moto",
      "amortecedor carro", "suspensao carro", "freio carro", "pastilha de freio", "disco de freio",
      "embreagem carro", "correia dentada carro", "vela ignicao carro", "radiador carro",
      "ar condicionado carro conserto", "eletrica carro", "auto eletrica", "ipva", "ipva parcelado",
      "licenciamento carro", "licenciamento veiculo", "taxa licenciamento", "dpvat", "seguro dpvat",
      "seguro auto", "seguro do carro", "seguro carro", "seguro moto", "seguro veiculo",
      "porto seguro auto", "azul seguros auto", "tokio marine auto", "suhai seguro auto",
      "youse seguro auto", "pier seguro auto", "vistoria veicular", "vistoria carro",
      "despachante veiculo", "despachante", "cnh", "renovacao cnh", "primeira habilitacao",
      "autoescola", "auto escola", "aulas de direcao autoescola", "exame pratico cnh",
      "multa de transito", "multa transito", "infracao transito", "guincho", "reboque carro",
      "socorro mecanico carro", "lavagem do carro", "lavagem carro", "lava rapido", "lava-rapido",
      "estetica automotiva", "polimento carro", "cristalizacao carro", "insulfilm carro",
      "pelicula carro", "som automotivo", "alarme carro", "rastreador veicular", "rastreador carro",
      "locadora de veiculos", "aluguel de carro", "aluguel carro", "locacao carro", "localiza",
      "localiza rent a car", "movida", "movida aluguel carro", "unidas aluguel carro",
      "foco aluguel carro", "kovi carro assinatura", "carro por assinatura", "assinatura carro",
      "financiamento do carro", "financiamento carro", "prestacao do carro", "prestacao carro",
      "parcela carro financiamento", "consorcio carro", "motoboy", "entrega motoboy", "motofrete",
      "frete moto entrega", "bicicletaria", "manutencao bicicleta", "conserto bicicleta",
      "aluguel bicicleta", "aluguel de bicicleta", "bike itau aluguel", "tembici",
      "patinete eletrico aluguel", "aluguel patinete", "pecas bicicleta", "pneu bicicleta",
      "camara bicicleta", "consorcio moto", "carro novo compra veiculo", "compra carro veiculo",
      "moto nova compra veiculo",
    ],
    "estacionamento e pedagio": [
      "estacionamento", "estacionamento shopping", "estacionamento mensal",
      "mensalidade estacionamento", "diaria estacionamento", "zona azul", "cartao zona azul",
      "estapar", "indigo estacionamento", "pedagio", "pedagios viagem carro", "sem parar", "conectcar",
      "veloe", "tag pedagio", "tag estacionamento", "passe livre pedagio", "free flow pedagio",
      "cabine pedagio", "valet estacionamento", "manobrista estacionamento",
    ],
  },

  "Saúde": {
    "farmacia": [
      "farmacia", "drogaria", "farmacia popular", "drogasil", "raia", "droga raia", "drogaria raia",
      "pacheco", "drogaria pacheco", "drogaria sao paulo", "farmacia sao joao", "sao joao farmacia",
      "panvel", "farmacia panvel", "drogaria araujo", "araujo farmacia", "pague menos farmacia",
      "pague menos", "extrafarma", "ultrafarma", "drogaria venancio", "venancio farmacia",
      "nissei farmacia", "farmacias nissei", "drogao super", "drogaria catarinense", "drogal",
      "drogaria indiana", "indiana farmacia", "drogaria santa lucia", "drogaria rosario",
      "farmacias associadas", "agafarma", "maxi popular farmacia", "preco popular farmacia",
      "farmacia bom jesus", "drogaria globo", "drogaria moderna", "farmacia metropolitana",
      "drogaria popular", "farma conde", "drogaria total", "rede total farmacia",
      "drogaria nossa senhora", "farmacia santa maria", "drogaria sao carlos",
      "farmacia do trabalhador", "drogaria mais vida", "farma vida", "drogaria boa saude",
      "farmacia central", "drogaria central", "farmais", "drogaria farmais", "farmacia sao lucas",
      "drogaria sao lucas", "farmacia vida nova", "drogaria lider", "farmacia economica",
      "drogaria economica", "remedio", "remedios", "medicamento", "medicamentos", "generico remedio",
      "dipirona", "paracetamol", "ibuprofeno", "dorflex", "neosaldina", "doril", "buscopan", "luftal",
      "simeticona", "omeprazol", "pantoprazol", "esomeprazol", "antiacido", "sal de fruta",
      "eno sal de fruta", "engov", "epocler", "xarope", "xarope tosse", "antigripal", "benegrip",
      "coristina", "multigrip", "resfenol", "vitamina c remedio", "vitamina d", "vitamina b12",
      "multivitaminico", "centrum vitamina", "suplemento vitaminico", "omega 3", "colageno suplemento",
      "probiotico", "lactobacilos remedio", "antibiotico", "amoxicilina", "azitromicina", "cefalexina",
      "anti inflamatorio", "anti-inflamatorio", "antialergico", "loratadina", "cetirizina",
      "desloratadina", "anticoncepcional", "pilula anticoncepcional", "diu mirena", "remedio pressao",
      "losartana", "enalapril", "remedio diabetes", "metformina", "insulina", "remedio colesterol",
      "sinvastatina", "atorvastatina", "remedio ansiedade", "remedio depressao", "antidepressivo",
      "rivotril", "clonazepam", "sertralina", "fluoxetina", "escitalopram", "remedio dormir",
      "melatonina", "relaxante muscular", "cataflam", "voltaren gel", "pomada",
      "pomada anti inflamatoria", "gelol", "spray nasal", "soro fisiologico", "soro nasal", "colirio",
      "curativo", "band aid", "band-aid", "gaze", "esparadrapo", "algodao farmacia", "alcool 70",
      "alcool em gel", "antisseptico", "agua oxigenada", "termometro farmacia", "teste covid farmacia",
      "teste de gravidez", "preservativo", "camisinha", "lubrificante intimo", "absorvente",
      "absorvente interno", "coletor menstrual", "fralda", "fralda descartavel", "fralda geriatrica",
      "lenco umedecido", "pomada assadura", "bepantol", "hipoglos", "shampoo bebe farmacia",
      "whey protein", "whey", "creatina", "pre treino suplemento", "pre-treino", "bcaa", "glutamina",
      "suplemento academia", "barra de proteina", "hipercalorico suplemento", "termogenico",
      "mascara cirurgica", "luva descartavel farmacia", "seringa farmacia", "glicose teste fita",
      "fita glicemia", "aparelho pressao farmacia", "nebulizador farmacia", "inalador farmacia",
      "bombinha asma",
    ],
    "medico e exames": [
      "medico", "consulta medica", "consulta", "clinica medica", "clinica", "hospital",
      "pronto socorro", "pronto atendimento", "emergencia hospital", "internacao", "cirurgia",
      "procedimento medico", "anestesia cirurgia", "pediatra", "ginecologista", "obstetra",
      "cardiologista", "dermatologista", "ortopedista", "neurologista", "psiquiatra",
      "endocrinologista", "oftalmologista", "otorrino", "otorrinolaringologista", "urologista",
      "gastroenterologista", "reumatologista", "alergista", "pneumologista", "nefrologista",
      "hematologista", "oncologista", "geriatra", "clinico geral", "medico da familia",
      "consulta online medico", "telemedicina", "dr consulta", "amor saude clinica",
      "clinica popular consulta", "exame", "exames", "exame de sangue", "exame laboratorio",
      "laboratorio exame", "hemograma", "exame urina", "exame fezes", "raio x", "raio-x", "ultrassom",
      "ultrassonografia", "ressonancia magnetica", "tomografia", "mamografia", "papanicolau",
      "eletrocardiograma", "teste ergometrico", "endoscopia", "colonoscopia", "biopsia", "exame covid",
      "teste pcr", "fleury", "hermes pardini", "delboni auriemo", "lavoisier laboratorio",
      "sabin laboratorio", "db diagnosticos", "dasa laboratorio", "alvaro laboratorio", "lab rede dor",
      "rede dor hospital", "hospital einstein", "hospital sirio libanes", "hospital samaritano",
      "hospital santa catarina", "hospital alemao oswaldo cruz", "vacina", "vacinacao", "vacina gripe",
      "vacina particular", "clinica de vacinas", "beep saude vacina", "fisioterapia", "fisioterapeuta",
      "pilates fisioterapia", "rpg fisioterapia", "acupuntura", "quiropraxia", "osteopatia",
      "fonoaudiologia", "fonoaudiologo", "terapia ocupacional", "nutricionista",
      "consulta nutricionista", "nutrologo", "psicologo", "psicologa", "terapia", "sessao terapia",
      "psicoterapia", "terapeuta", "consulta psicologo", "plano de saude", "plano saude",
      "convenio medico", "convenio saude", "mensalidade plano saude", "plano odontologico",
      "convenio odontologico", "seguro saude", "unimed", "amil saude", "bradesco saude",
      "sulamerica saude", "hapvida", "notredame intermedica", "intermedica", "prevent senior",
      "alice saude", "sami saude", "care plus saude", "omint saude", "golden cross", "assim saude",
      "klini saude", "medsenior", "coparticipacao plano saude", "franquia plano saude",
      "exame admissional trabalho", "exame demissional trabalho",
    ],
    "dentista": [
      "dentista", "consulta dentista", "clinica odontologica", "odontologia", "ortodontia",
      "aparelho dentario", "aparelho ortodontico", "manutencao aparelho dentario", "implante dentario",
      "protese dentaria", "clareamento dental", "limpeza dentaria", "profilaxia dental",
      "canal dentario", "tratamento de canal", "extracao dente", "extracao siso", "restauracao dente",
      "obturacao dente", "coroa dentaria", "faceta dentaria", "lente dentaria", "invisalign",
      "alinhador invisivel", "sorridents", "odontocompany", "ortoplan", "clinica sorriso dentista",
      "radiografia dentaria", "panoramica dentaria", "enxaguante bucal", "fio dental",
      "pasta de dente", "creme dental", "escova de dente", "escova eletrica dental", "colgate",
      "oral b", "oral-b", "sensodyne", "listerine", "colgate total", "sorriso creme dental",
    ],
    "academia": [
      "academia", "mensalidade academia", "academia mensalidade", "smart fit", "smartfit", "bluefit",
      "bodytech", "companhia athletica", "cia athletica", "selfit", "panobianco academia",
      "ultra academia", "gavioes academia", "formula academia", "bioritmo academia", "evoque academia",
      "pratique academia", "gympass", "wellhub", "totalpass", "gympass mensalidade",
      "wellhub mensalidade", "personal trainer", "personal academia", "treinador pessoal",
      "aula pilates", "pilates studio", "studio pilates", "yoga aula", "aula de yoga", "studio yoga",
      "crossfit", "box crossfit", "funcional treino", "treino funcional aula", "spinning aula",
      "aula de spinning", "danca aula academia", "zumba aula", "artes marciais aula", "jiu jitsu aula",
      "muay thai aula", "boxe aula", "karate aula", "judo aula", "capoeira aula",
      "natacao aula adulto", "hidroginastica aula", "musculacao", "equipamento academia casa",
      "halteres", "anilhas treino", "tapete yoga", "colchonete treino", "faixa elastica treino",
      "corda de pular treino", "kettlebell", "luva treino academia", "garrafa academia treino",
      "coqueteleira whey",
    ],
    "beleza e higiene": [
      "salao de beleza", "salao", "cabeleireiro", "corte de cabelo", "corte cabelo", "escova cabelo",
      "escova progressiva", "progressiva cabelo", "tintura cabelo", "coloracao cabelo", "luzes cabelo",
      "mechas cabelo", "balayage cabelo", "hidratacao cabelo salao", "reconstrucao capilar salao",
      "barbearia", "barbeiro", "corte masculino barbearia", "barba barbearia", "manicure", "pedicure",
      "unha manicure", "alongamento unha", "unha em gel", "esmalte", "esmalteria", "depilacao",
      "depilacao laser", "laser depilacao", "sobrancelha", "design sobrancelha",
      "micropigmentacao sobrancelha", "cilios alongamento", "extensao de cilios", "maquiagem",
      "make maquiagem", "base maquiagem", "batom", "rimel", "delineador maquiagem", "sombra maquiagem",
      "blush maquiagem", "po compacto maquiagem", "perfume", "colonia perfume", "body splash",
      "desodorante", "antitranspirante", "shampoo", "condicionador cabelo", "mascara capilar",
      "oleo capilar", "leave in cabelo", "creme para pentear", "sabonete", "sabonete liquido",
      "gel de banho", "hidratante corporal", "creme hidratante", "protetor solar", "filtro solar",
      "bronzeador", "pos sol", "skincare", "serum facial", "creme facial", "limpeza de pele",
      "peeling facial", "botox", "preenchimento facial", "harmonizacao facial", "estetica facial",
      "clinica estetica", "drenagem linfatica", "massagem relaxante", "massagem terapeutica",
      "spa day", "day spa", "o boticario", "boticario", "natura cosmeticos", "natura",
      "avon cosmeticos", "sephora", "quem disse berenice", "eudora cosmeticos", "salon line",
      "seda shampoo", "pantene", "elseve", "loreal paris cabelo", "tresemme", "dove sabonete", "nivea",
      "la roche posay", "vichy cosmetico", "cerave", "principia skincare", "sallve",
      "granado cosmeticos", "phebo", "loccitane", "l occitane", "mac cosmeticos",
      "ruby rose maquiagem", "vult maquiagem", "dailus maquiagem", "franciny ehlke maquiagem",
      "barbearia clube", "dom barbearia", "lamina barbear", "gillette lamina", "barbeador eletrico",
      "maquina cortar cabelo", "secador cabelo", "chapinha cabelo", "prancha cabelo",
      "babyliss cabelo", "escova secadora cabelo", "pente cabelo", "escova cabelo compra",
      "oculos de grau", "oculos grau", "armacao oculos", "lente oculos grau", "lente de contato",
      "lentes de contato", "otica", "oticas carol", "chilli beans oculos grau", "grandvision otica",
      "diniz otica", "oticas diniz", "exame de vista otica", "sabonete limpeza casa",
    ],
  },

  "Educação": {
    "escola e faculdade": [
      "mensalidade escola", "escola mensalidade", "mensalidade colegio", "colegio mensalidade",
      "escola", "colegio", "escola infantil", "educacao infantil mensalidade", "creche",
      "mensalidade creche", "creche mensalidade", "mensalidade faculdade", "faculdade mensalidade",
      "faculdade", "mensalidade universidade", "universidade mensalidade",
      "mensalidade pos graduacao faculdade", "transporte escolar", "van escolar", "onibus escolar",
      "perua escolar", "mensalidade escola idiomas crianca", "escola de futebol mensalidade",
      "escola de natacao mensalidade", "natacao mensalidade", "mensalidade natacao",
      "mensalidade ballet", "ballet mensalidade",
    ],
    "cursos": [
      "curso", "curso online formacao", "curso profissionalizante", "curso de ingles formacao",
      "curso ingles online", "escola de idiomas curso", "curso de programacao",
      "curso programacao online", "pos graduacao curso", "mba curso formacao",
      "especializacao curso formacao", "certificacao profissional curso", "workshop formacao trabalho",
      "treinamento trabalho formacao", "mentoria trabalho formacao", "aula particular formacao",
      "reforco escolar aula particular", "curso preparatorio concurso", "alura curso", "udemy curso",
      "coursera curso", "hotmart curso compra", "eduzz curso compra", "kiwify curso compra",
      "duolingo curso idiomas", "cambly curso ingles", "open english curso", "wizard curso idiomas",
      "cna curso idiomas", "cultura inglesa curso", "rocketseat curso", "trybe curso",
      "digital house curso", "ebac curso", "descomplica curso", "gran cursos concurso",
      "estrategia concursos curso", "qconcursos curso", "direcao concursos curso",
      "curso vestibular formacao", "mensalidade curso", "curso de idiomas", "aula de ingles",
    ],
    "livros e leitura": [
      "livro", "livros", "livraria", "livraria cultura", "livraria da vila", "saraiva livraria",
      "leitura livraria", "ebook livro digital", "gibi", "manga quadrinhos", "quadrinhos hq",
      "hq quadrinhos", "revista banca leitura", "jornal banca leitura", "livro tecnico trabalho",
    ],
    "material escolar": [
      "borracha escolar papelaria", "mochila escolar compra", "material escolar compra",
      "estojo escolar papelaria",
    ],
  },

  "Lazer": {
    "cinema e shows": [
      "cinema", "ingresso cinema", "cinemark", "kinoplex", "uci cinemas", "cinepolis",
      "cinepolis cinema", "cinesystem", "playarte cinema", "itau cinema", "reserva cultural cinema",
      "show", "ingresso show", "show ao vivo", "concerto musica", "teatro", "ingresso teatro",
      "peca de teatro", "musical teatro", "stand up comedy", "stand-up", "comedia stand up",
      "festival musica", "lollapalooza", "rock in rio", "the town festival",
      "primavera sound festival", "festival sertanejo", "festa junina ingresso", "carnaval ingresso",
      "bloco carnaval festa", "abada carnaval", "fantasia carnaval festa", "sympla ingresso", "sympla",
      "eventim ingresso", "ticketmaster ingresso", "ingresse ingresso", "bilheteria ingresso",
      "ingresso evento", "ingresso partida futebol", "ingresso futebol estadio",
      "futebol estadio ingresso", "jogo futebol estadio ingresso", "museu ingresso",
      "exposicao museu ingresso", "galeria arte ingresso", "parque diversoes ingresso",
      "parque de diversoes", "beto carrero", "hop i hari", "hopi hari", "wet n wild parque",
      "parque aquatico ingresso", "zoologico ingresso", "aquario ingresso passeio",
      "jardim botanico passeio", "passeio turistico cidade", "tour guiado passeio",
      "city tour passeio", "passeio barco lazer", "passeio lancha lazer", "trilha passeio guiado",
      "parque passeio familia", "piscina clube lazer diaria", "clube lazer diaria",
      "day use hotel lazer", "day use clube",
    ],
    "viagem e hospedagem": [
      "viagem", "viagem ferias", "viagem fim de semana", "hotel", "hospedagem hotel", "pousada",
      "hostel hospedagem", "resort hospedagem", "airbnb", "booking hotel", "booking.com",
      "decolar viagem", "hoteis.com", "hotels.com hospedagem", "expedia viagem", "passagem aerea",
      "passagens aereas", "voo passagem", "bilhete aereo", "latam passagem", "latam airlines",
      "gol linhas aereas", "gol passagem", "azul linhas aereas", "azul passagem", "azul viagens",
      "voepass passagem", "cvc viagem", "cvc pacotes viagem", "pacote de viagem", "pacote viagem",
      "maxmilhas passagem", "123milhas passagem", "milhas passagem aerea", "aluguel de temporada",
      "temporada praia hospedagem", "casa praia temporada", "cruzeiro viagem", "cruzeiro maritimo",
      "seguro viagem", "passeio turistico viagem", "tour viagem passeio", "excursao viagem",
      "transfer aeroporto viagem", "traslado aeroporto viagem", "bagagem despachada voo",
      "excesso bagagem voo", "assento voo extra", "sala vip aeroporto viagem",
      "chip viagem internacional", "dolar viagem cambio", "euro viagem cambio", "cambio viagem moeda",
      "passaporte taxa viagem", "visto viagem taxa", "visto americano taxa",
      "aluguel carro viagem ferias", "hotel fazenda hospedagem", "spa hotel viagem",
      "lua de mel viagem", "viagem lua de mel",
    ],
    "jogos e hobbies": [
      "jogo", "jogos", "game", "games", "videogame jogo", "jogo videogame", "steam jogos", "steam",
      "playstation store jogo", "psn jogo", "xbox jogo", "nintendo eshop jogo", "nintendo jogo",
      "epic games jogo", "riot games jogo", "league of legends jogo", "lol jogo riot",
      "free fire jogo", "roblox jogo", "minecraft jogo", "fortnite jogo", "valorant jogo",
      "fifa jogo videogame", "ea fc jogo", "pes jogo videogame", "jogo de tabuleiro",
      "board game jogo", "jogo cartas baralho", "baralho jogo", "uno jogo cartas",
      "cartas pokemon colecao jogo", "pokemon cartas jogo", "magic the gathering cartas",
      "rpg jogo mesa", "dados rpg jogo", "loteria", "mega sena", "mega-sena", "lotofacil",
      "quina loteria", "lotomania", "timemania loteria", "raspadinha loteria", "bilhete loteria",
      "rifa", "bingo jogo", "bolao loteria", "instrumento musical", "violao instrumento",
      "guitarra instrumento", "teclado musical instrumento", "bateria instrumento musical",
      "ukulele instrumento", "flauta instrumento", "aula de violao hobby", "aula de musica hobby",
      "aula de desenho hobby", "material desenho hobby", "tinta pintura hobby", "tela pintura hobby",
      "pincel pintura hobby", "aquarela hobby", "artesanato hobby material", "croche hobby material",
      "trico hobby material", "linha croche hobby", "fotografia hobby camera filme",
      "filme camera analogica hobby", "colecionavel hobby", "miniatura colecionavel",
      "funko pop colecionavel", "futebol society quadra", "quadra society aluguel",
      "quadra futebol aluguel", "quadra tenis aluguel lazer", "beach tennis quadra",
      "futevolei aula lazer", "corrida de rua inscricao", "inscricao corrida rua",
      "maratona inscricao corrida", "skate parque lazer", "patins passeio lazer", "boliche lazer",
      "sinuca bar lazer", "bilhar lazer", "karaoke lazer", "escape room lazer", "airsoft lazer jogo",
      "paintball lazer jogo", "kart lazer corrida", "clube social lazer",
    ],
  },

  "Assinaturas": {
    "streaming": [
      "netflix", "netflix assinatura", "assinatura netflix", "spotify", "spotify premium",
      "assinatura spotify", "amazon prime", "prime video", "amazon prime video", "assinatura prime",
      "disney", "disney+", "disney plus", "disneyplus", "assinatura disney", "hbo", "hbo max",
      "hbo/max", "max streaming", "assinatura hbo", "assinatura max", "globoplay",
      "assinatura globoplay", "youtube", "youtube premium", "youtube music premium",
      "assinatura youtube", "apple assinatura", "assinatura apple", "apple tv", "apple tv+",
      "apple music", "icloud", "icloud+", "assinatura icloud", "deezer", "assinatura deezer", "tidal",
      "paramount", "paramount+", "paramount plus", "star+", "star plus", "discovery", "discovery+",
      "discovery plus", "crunchyroll", "funimation", "mubi", "telecine play", "premiere play",
      "premiere futebol", "dazn", "espn assinatura", "assinatura espn", "bandplay",
      "sbt videos assinatura", "playplus", "looke", "oldflix", "kindle unlimited", "audible", "scribd",
      "assinatura streaming", "streaming assinatura", "servico de streaming", "tv a cabo",
      "tv por assinatura", "claro tv", "vivo tv", "sky tv", "sky assinatura", "oi tv",
    ],
    "apps e clubes": [
      "assinatura", "assinatura mensal", "mensalidade assinatura", "assinatura servico",
      "servico por assinatura", "plano mensal servico", "google one", "google drive assinatura",
      "assinatura google", "microsoft 365", "office 365", "assinatura microsoft", "adobe assinatura",
      "creative cloud", "assinatura adobe", "canva pro", "assinatura canva", "notion assinatura",
      "chatgpt plus", "assinatura chatgpt", "openai assinatura", "claude assinatura",
      "assinatura claude", "dropbox assinatura", "zoom assinatura", "antivirus assinatura",
      "norton antivirus", "mcafee", "kaspersky", "vpn assinatura", "nordvpn", "expressvpn",
      "surfshark", "assinatura jornal", "assinatura revista", "uol assinatura", "folha assinatura",
      "estadao assinatura", "globo assinatura", "veja assinatura", "exame assinatura",
      "valor economico assinatura", "assinatura clube", "clube assinatura", "mensalidade clube",
      "mensalidade associacao", "associacao mensalidade", "sindicato mensalidade",
      "contribuicao sindical", "mensalidade", "conta mensal", "contas da casa", "despesas fixas",
      "servico mensal", "plano mensal", "mensalidade servico", "clube do vinho",
      "assinatura vinho clube", "playstation plus assinatura jogo", "xbox game pass", "game pass xbox",
      "assinatura app", "app assinatura", "software de trabalho assinatura",
    ],
  },

  "Compras": {
    "compras online e varejo": [
      "amazon", "amazon compra", "mercado livre", "mercadolivre", "ml", "compra mercado livre",
      "shopee", "compra shopee", "shein", "compra shein", "aliexpress", "ali express", "temu",
      "compra temu", "wish compra online", "ebay compra", "etsy compra", "magazine luiza", "magalu",
      "americanas", "lojas americanas", "americanas compra", "extra.com.br compra online", "netshoes",
      "centauro loja esporte", "decathlon loja esporte", "havan loja", "leader magazine loja",
      "torra loja roupas", "besni loja roupas", "caedu loja roupas", "youcom loja roupas",
      "gang loja roupas", "dafiti loja calcados", "zattini loja calcados", "posthaus loja roupas",
      "compra online", "compras online", "compra internet loja", "pedido online loja", "compra",
      "compras loja", "loja departamento compra", "shopping compra loja", "compra shopping",
      "feira artesanato compra", "artesanato compra feira", "presente compra loja",
    ],
    "eletronicos e tecnologia": [
      "celular", "smartphone", "iphone", "samsung galaxy celular", "motorola celular",
      "xiaomi celular", "redmi celular", "poco celular", "realme celular", "infinix celular",
      "tecno celular", "telefone celular compra", "notebook", "laptop computador", "macbook",
      "computador", "pc gamer", "monitor computador", "teclado computador", "mouse computador",
      "headset gamer", "fone de ouvido", "fone bluetooth", "airpods", "earbuds fone", "smartwatch",
      "relogio inteligente", "tablet", "ipad", "kindle aparelho", "tv", "televisao", "smart tv",
      "console videogame compra", "console playstation compra", "playstation console compra",
      "xbox series console compra", "nintendo switch console compra", "camera fotografica compra",
      "gopro camera", "drone compra", "impressora compra", "roteador compra",
      "modem compra internet aparelho", "carregador celular", "cabo usb celular", "capinha celular",
      "pelicula celular", "assistencia celular conserto", "conserto celular", "troca tela celular",
      "bateria celular troca", "memoria ram computador", "ssd computador", "hd externo computador",
      "pendrive computador", "placa de video computador", "processador computador",
      "fonte computador pc", "gabinete pc computador", "cadeira gamer compra", "mesa gamer compra",
      "kabum loja tecnologia", "pichau loja tecnologia", "terabyte shop tecnologia",
      "fast shop eletronicos", "iplace apple loja", "apple store compra", "apple compra aparelho",
      "apple", "samsung store compra", "xiaomi store compra", "multilaser eletronicos",
      "positivo computador", "dell notebook compra", "lenovo notebook compra", "hp notebook compra",
      "acer notebook compra", "asus notebook compra", "lg eletronicos compra",
      "philips eletronicos compra", "sony eletronicos compra", "jbl caixa som",
      "caixa de som bluetooth", "logitech teclado mouse", "razer gamer periferico",
      "hyperx gamer periferico", "corsair gamer periferico", "chip celular compra",
      "chip pre pago compra aparelho", "relogio pulso compra", "relogio compra acessorio",
      "epi trabalho equipamento", "equipamento trabalho compra", "computador trabalho compra",
      "celular trabalho compra",
    ],
    "roupa e calcados": [
      "roupa", "roupas compra", "camiseta roupa", "camisa roupa", "calca roupa", "bermuda roupa",
      "shorts roupa", "vestido roupa", "saia roupa", "blusa roupa", "casaco roupa", "jaqueta roupa",
      "moletom roupa", "pijama roupa", "cueca roupa intima", "calcinha roupa intima",
      "sutia roupa intima", "meia roupa", "roupa infantil compra", "roupa academia compra vestuario",
      "tenis calcado", "tenis compra", "sapato calcado", "sandalia calcado", "chinelo calcado",
      "bota calcado", "sapatilha calcado", "salto alto calcado", "bolsa de couro acessorio",
      "bolsa feminina acessorio", "bolsa acessorio compra", "mochila compra acessorio",
      "carteira acessorio compra", "cinto acessorio roupa", "bone acessorio roupa",
      "chapeu acessorio roupa", "oculos de sol acessorio", "joia compra acessorio", "bijuteria compra",
      "brinco bijuteria compra", "colar bijuteria compra", "pulseira bijuteria compra",
      "anel joia compra", "alianca joia compra", "renner loja roupas", "lojas renner",
      "riachuelo loja roupas", "cea loja roupas", "c&a loja roupas", "zara loja roupas",
      "hering loja roupas", "marisa loja roupas", "pernambucanas loja roupas", "nike tenis roupa",
      "adidas tenis roupa", "puma tenis roupa", "new balance tenis", "vans tenis", "converse tenis",
      "all star tenis", "olympikus tenis", "mizuno tenis", "asics tenis", "fila tenis calcado",
      "melissa calcado", "havaianas chinelo", "arezzo calcado", "schutz calcado",
      "santa lolla calcado", "anacapri calcado", "via mia calcado", "democrata calcados",
      "ferracini calcado", "usaflex calcado", "piccadilly calcado", "beira rio calcado",
      "moleca calcado", "vizzano calcado", "costureira roupa ajuste", "ajuste roupa costureira",
      "bainha calca costureira", "sapateiro conserto calcado", "conserto sapato sapateiro", "tenis",
      "camiseta", "uniforme", "uniforme trabalho compra", "roupa trabalho uniforme",
    ],
    "moveis e decoracao": [
      "moveis", "movel casa", "sofa", "sofa cama", "poltrona sala", "mesa jantar", "mesa cozinha",
      "mesa centro sala", "cadeira jantar", "cadeiras casa", "banco cozinha casa", "banqueta cozinha",
      "cama box", "cama casal movel", "cama solteiro movel", "beliche cama", "colchao",
      "colchao casal", "colchao solteiro", "guarda roupa", "guarda-roupa", "comoda quarto",
      "criado mudo", "cabeceira cama", "estante sala", "prateleira parede", "rack tv sala",
      "painel tv sala", "escrivaninha casa", "mesa escritorio casa", "moveis escritorio casa",
      "armario cozinha", "armario banheiro casa", "gabinete banheiro casa", "sapateira casa",
      "cabideiro casa", "tok stok", "tok&stok", "etna moveis", "mobly", "madeira madeira",
      "madeiramadeira", "casas bahia moveis", "ponto frio eletro moveis", "marabraz moveis",
      "esplanada moveis", "moveis gazin", "gazin moveis", "lojas cem moveis", "simonetti moveis",
      "colombo lojas moveis", "berlanda moveis", "taqi moveis", "benoit moveis", "eletrozema moveis",
      "camicado casa decoracao", "vestcasa", "decoracao casa", "quadro decorativo",
      "espelho decorativo", "cortina casa", "persiana janela", "tapete sala", "almofada sofa",
      "luminaria casa", "abajur casa", "planta casa decoracao", "vaso de planta",
      "vaso planta decoracao", "floreira casa", "jardim casa plantas", "muda planta jardim",
      "terra adubada jardim", "adubo planta jardim", "relogio parede casa", "porta retrato casa",
      "enfeite casa decoracao", "natal decoracao casa", "arvore natal casa", "pisca pisca natal casa",
      "guirlanda natal casa", "movel",
    ],
    "eletrodomesticos": [
      "geladeira", "geladeira frost free", "freezer casa", "fogao", "fogao cooktop", "cooktop cozinha",
      "forno eletrico cozinha", "microondas", "micro ondas", "micro-ondas", "air fryer",
      "fritadeira eletrica air fryer", "maquina de lavar", "lava e seca", "lavadora roupas casa",
      "secadora roupas casa", "lava loucas", "lava-loucas", "aspirador de po", "aspirador robo",
      "robo aspirador", "ventilador casa", "climatizador casa", "ar condicionado casa",
      "ar-condicionado casa", "umidificador casa", "purificador de agua casa", "filtro de agua casa",
      "bebedouro casa", "cafeteira casa", "cafeteira espresso casa", "liquidificador",
      "batedeira cozinha", "sanduicheira cozinha", "torradeira cozinha", "panela eletrica",
      "panela pressao eletrica", "churrasqueira casa", "churrasqueira eletrica", "ferro de passar",
      "vaporizador roupa casa", "aquecedor casa", "chuveiro eletrico casa", "torneira eletrica casa",
      "depurador cozinha", "coifa cozinha", "exaustor cozinha", "brastemp eletro", "consul eletro",
      "electrolux eletro", "philco eletro", "mondial eletro", "britania eletro", "arno eletro",
      "oster eletro cozinha", "tramontina cozinha casa", "tupperware pote cozinha", "eletrodomestico",
      "eletrodomesticos", "eletroportatil cozinha", "chuveiro",
    ],
    "utilidades da casa": [
      "panela", "jogo de panelas", "frigideira cozinha", "panela pressao", "talher cozinha",
      "jogo talheres", "prato cozinha", "jogo pratos", "copo cozinha", "jogo copos", "xicara cozinha",
      "caneca cozinha", "garrafa termica casa", "pote plastico cozinha", "pote vidro cozinha",
      "tigela cozinha", "assadeira cozinha", "forma bolo cozinha", "tabua corte cozinha",
      "faca cozinha", "jogo facas cozinha", "abridor lata cozinha", "ralador cozinha",
      "escorredor louca cozinha", "lixeira casa", "vassoura casa", "rodo casa", "balde limpeza casa",
      "pano de chao casa", "pano de prato casa", "varal casa", "pregador roupa casa",
      "tabua de passar casa", "cesto roupa suja casa", "organizador armario casa",
      "caixa organizadora casa", "cabide roupa casa", "lencol cama", "jogo de cama lencol",
      "fronha travesseiro casa", "cobertor cama", "edredom cama", "travesseiro cama",
      "manta sofa casa", "toalha de banho casa", "toalha de rosto casa", "jogo toalhas banho casa",
      "roupa de cama casa", "roupa de banho casa", "colcha cama casa", "protetor colchao casa",
      "lampada", "lampada led casa", "lampada casa", "fita led casa", "pilha casa",
      "bateria pilha casa", "vela casa decoracao", "isqueiro casa cozinha", "fosforo casa cozinha",
    ],
    "ferramentas": [
      "furadeira ferramenta casa", "parafusadeira ferramenta casa", "ferramenta casa",
      "ferramentas casa", "martelo ferramenta casa", "chave fenda ferramenta casa",
      "alicate ferramenta casa", "trena ferramenta casa", "escada casa ferramenta", "ferramenta",
      "ferramentas", "ferramentas trabalho compra",
    ],
    "presentes e papelaria": [
      "presente", "presente aniversario compra", "lembrancinha festa compra", "papelaria compra",
      "caderno papelaria", "caneta papelaria", "lapis papelaria", "brinquedo compra",
      "boneca brinquedo", "carrinho brinquedo", "lego brinquedo", "pelucia brinquedo",
      "flores presente compra", "buque flores presente", "cesta presente compra",
      "cartao presente compra", "gift card compra", "vale presente compra", "embrulho presente compra",
      "sacola presente compra", "kalunga papelaria", "papelaria kalunga", "gimba papelaria",
      "staples papelaria compra", "material de escritorio", "material de escritorio trabalho",
      "material escritorio trabalho",
    ],
    "esporte": [
      "bicicleta compra esporte", "bike compra esporte", "patinete compra", "skate compra esporte",
      "prancha surf compra", "raquete esporte compra", "bola futebol compra esporte",
      "chuteira compra esporte",
    ],
  },

  "Pet": {
    "racao e pet shop": [
      "pet shop", "petshop", "racao", "racao cachorro", "racao gato", "racao pet",
      "comida de cachorro pet", "comida de gato pet", "petisco pet", "petisco cachorro",
      "petisco gato", "petisco gatos", "sache gato racao", "sache cachorro racao", "sache gatos",
      "sache gato", "racao gatos", "racao cachorros", "comida gatos pet", "comida cachorros pet",
      "coleira pet", "guia pet passeio", "peitoral pet coleira", "brinquedo pet", "caminha pet",
      "casinha pet", "comedouro pet", "bebedouro pet", "aquario peixe pet", "racao peixe aquario",
      "gaiola passaro pet", "racao passaro pet", "racao hamster pet", "petz", "cobasi", "petlove",
      "petland", "mundo pet loja", "zee dog pet", "premier pet racao", "racao golden pet",
      "golden racao pet", "pedigree racao", "whiskas racao", "royal canin racao", "hills pet racao",
      "farmina racao pet", "granplus racao pet", "special dog racao", "origens racao pet",
      "formula natural racao pet", "tapete higienico pet", "fralda pet cachorro", "saco cata caca pet",
      "arranhador gato pet", "fonte agua gato pet", "transporte pet caixa", "caixa transporte pet",
      "pet",
    ],
    "areia e caixa": [
      "areia de gato", "areia gato caixa", "caixa de areia gato", "areia gatos", "areia gato",
      "areia para gato", "areia para gatos", "areia higienica", "areia higienica gato",
      "areia sanitaria gato", "granulado higienico gato", "silica gato areia", "areia pet",
    ],
    "veterinario e banho": [
      "veterinario", "clinica veterinaria", "consulta veterinaria pet", "hospital veterinario pet",
      "vacina pet", "vacina cachorro pet", "vacina gato pet", "castracao pet", "exame pet veterinario",
      "remedio pet veterinario", "antipulgas pet", "vermifugo pet", "shampoo pet banho",
      "banho e tosa pet", "banho pet shop", "tosa pet", "hospedagem pet", "hotel pet hospedagem",
      "dog walker passeio pet", "passeador cachorro pet", "adestrador cachorro pet",
      "adestramento pet", "creche pet cachorro", "plano saude pet", "seguro pet",
    ],
  },

  "Outros": {
    "banco e tarifas": [
      "fatura", "fatura cartao", "fatura do cartao", "fatura cartao credito",
      "fatura cartao de credito", "pagamento fatura", "boleto fatura", "fatura nubank",
      "nubank fatura", "fatura itau", "fatura bradesco", "fatura santander", "fatura banco do brasil",
      "fatura bb", "fatura caixa", "fatura caixa economica", "fatura inter", "fatura c6",
      "fatura c6 bank", "fatura picpay", "fatura mercado pago", "fatura mp", "fatura pagbank",
      "fatura neon", "fatura next", "fatura original", "fatura safra", "fatura btg", "fatura xp",
      "fatura will bank", "fatura pan", "fatura bv", "fatura porto bank", "anuidade",
      "anuidade cartao", "anuidade do cartao", "anuidade cartao credito", "tarifa", "tarifa bancaria",
      "tarifa banco", "tarifa conta", "tarifa conta corrente", "tarifa manutencao conta",
      "mensalidade conta bancaria", "pacote de servicos banco", "pacote servicos conta",
      "juros cartao", "juros do cartao", "juros cheque especial", "juros rotativo", "encargos fatura",
      "multa atraso conta", "multa atraso boleto", "boleto", "boleto bancario", "boleto mensal",
      "debito automatico", "prestacao", "parcelamento fatura", "parcelamento cartao",
      "financiamento fatura", "emprestimo prestacao", "prestacao emprestimo", "prestacao consignado",
      "consignado prestacao", "banco", "agencia bancaria servico", "caixa eletronico saque",
      "saque banco", "saque caixa eletronico", "transferencia bancaria generica", "transferencia",
      "pix", "pix generico transferencia", "ted transferencia bancaria", "doc transferencia bancaria",
      "chave pix transferencia", "emprestimo banco generico", "emprestimo",
      "financiamento generico banco", "financiamento", "consignado emprestimo banco",
      "cheque especial banco", "limite cartao credito banco", "cartao credito compra generica",
      "nubank", "itau banco", "bradesco banco", "santander banco", "banco do brasil",
      "caixa economica banco", "inter banco", "c6 bank banco", "picpay banco carteira",
      "pagbank banco", "neon banco", "next banco", "banco original", "safra banco", "btg banco",
      "xp banco investimento", "will bank banco", "banco pan", "bv banco", "porto bank banco",
      "taxa generica servico", "taxa",
    ],
    "seguros e impostos": [
      "seguro", "seguro vida", "seguro de vida", "seguro celular", "seguro aparelho",
      "seguro prestamista", "previdencia privada", "previdencia", "contribuicao previdencia",
      "consorcio", "parcela consorcio", "imposto", "imposto de renda", "irpf",
      "imposto renda pessoa fisica", "darf", "guia darf", "imposto territorial", "taxa municipal",
      "taxa estadual", "contribuicao inss", "inss contribuicao", "gps inss", "carne inss",
      "licenca funcionamento", "alvara funcionamento", "mei imposto trabalho", "das mei",
      "das imposto mei", "imposto mei trabalho",
    ],
    "servicos gerais": [
      "correios envio encomenda", "sedex correios envio", "pac correios envio",
      "postagem encomenda correios", "envio pelo correio encomenda", "loggi envio encomenda",
      "jadlog envio encomenda", "total express envio encomenda", "sequoia envio encomenda",
      "azul cargo envio encomenda", "latam cargo envio encomenda", "cartorio servico documento",
      "reconhecimento firma cartorio", "autenticacao documento cartorio",
      "traducao juramentada documento", "advogado servico juridico", "consulta juridica advogado",
      "processo judicial custas", "custas judiciais processo", "honorarios advocaticios advogado",
      "coworking trabalho", "escritorio compartilhado trabalho", "contador trabalho empresa",
      "contabilidade empresa trabalho", "certificado digital trabalho", "viagem trabalho despesa",
      "marketing trabalho negocio", "anuncio negocio marketing", "publicidade negocio trabalho",
      "trafego pago negocio marketing", "google ads negocio marketing", "meta ads negocio marketing",
      "embalagem venda negocio", "caixa envio venda negocio", "etiqueta envio venda negocio",
      "estoque loja negocio compra", "mercadoria loja negocio compra",
      "fornecedor loja negocio pagamento", "coworking",
    ],
    "doacoes": [
      "doacao caridade", "doacao ong", "dizimo igreja doacao", "oferta igreja doacao",
      "caridade doacao", "vaquinha doacao online", "contribuicao ong doacao",
      "apadrinhamento crianca doacao", "doacao", "contribuicao vaquinha",
    ],
  },

  "Salário": {
    "salario e beneficios": [
      "salario", "salario mensal", "pagamento salario", "salario recebido", "holerite salario",
      "contracheque salario", "adiantamento salarial", "adiantamento salario", "vale alimentacao",
      "vale refeicao", "vr beneficio refeicao", "va beneficio alimentacao", "vale transporte recebido",
      "beneficio vale refeicao", "beneficio vale alimentacao", "alelo beneficio", "sodexo beneficio",
      "pluxee beneficio", "ticket beneficio refeicao", "vr vale refeicao", "va vale alimentacao",
      "bonus salario", "bonus empresa trabalho", "decimo terceiro", "decimo terceiro salario",
      "13 salario", "13o salario", "decimo terceiro recebido", "ferias salario",
      "terco de ferias salario", "ferias recebidas salario", "fgts", "saque fgts",
      "fgts saque aniversario", "pis salario abono", "pasep abono", "abono salarial",
      "participacao lucros empresa", "plr empresa", "participacao nos lucros", "hora extra salario",
      "horas extras salario", "adicional noturno salario", "adicional insalubridade salario",
      "adicional periculosidade salario", "aposentadoria", "aposentadoria inss",
      "pensao inss beneficio", "beneficio inss", "inss beneficio recebido", "bolsa familia beneficio",
      "auxilio brasil beneficio", "bpc beneficio", "loas beneficio", "seguro desemprego",
      "auxilio doenca beneficio", "licenca maternidade beneficio", "salario maternidade",
      "auxilio emergencial beneficio", "bolsa de estudos", "bolsa pesquisa", "bolsa estagio",
      "salario estagio", "estagio remunerado bolsa", "monitoria remunerada bolsa",
      "pensao alimenticia recebida", "rescisao trabalhista", "verbas rescisorias",
      "aviso previo rescisao", "acordo trabalhista recebido", "indenizacao trabalhista", "bonus",
      "bonus recebido", "plr recebido", "hora extra recebida", "pensao recebida",
      "aposentadoria recebida", "beneficio recebido",
    ],
  },

  "Renda extra": {
    "freela e servicos": [
      "freela", "freelance", "freelancer", "projeto freelance", "freela recebido", "pagamento freela",
      "consultoria trabalho", "consultoria recebida cliente", "prestacao de servico trabalho",
      "servico prestado cliente", "servicos prestados recebimento", "diaria de trabalho",
      "diaria trabalho recebido", "cache trabalho", "cache show trabalho", "job trabalho recebido",
      "trabalho extra renda", "bico trabalho renda", "renda extra trabalho", "cliente pagou trabalho",
      "pagamento do cliente trabalho", "pagamento cliente servico", "honorarios recebidos trabalho",
      "honorarios profissionais recebidos", "nota fiscal emitida trabalho", "nf emitida trabalho",
      "recibo emitido trabalho", "rpa trabalho recebimento", "projeto cliente trabalho",
      "entrega projeto cliente pagamento", "atendimento cliente trabalho",
      "cliente trabalho pagamento", "reuniao trabalho cliente",
      "trabalho recebido pagamento", "repasse ifood", "repasse uber",
      "repasse ifood entregador trabalho", "repasse uber motorista trabalho", "repasse 99",
      "repasse 99 motorista trabalho", "ganhos uber motorista", "ganhos 99 motorista",
      "ganhos ifood entregador", "pagamento entregador aplicativo trabalho",
      "pagamento motorista aplicativo trabalho", "cliente pagou",
    ],
    "vendas": [
      "venda", "vendi", "vendas negocio", "venda online negocio", "venda produto negocio",
      "venda shopee", "venda mercado livre", "venda shopee negocio", "venda mercado livre negocio",
      "venda olx negocio", "olx venda produto", "loja virtual vendas", "ecommerce vendas negocio",
      "e-commerce vendas negocio", "encomenda cliente venda", "pedido cliente venda",
      "faturamento negocio", "receita negocio vendas", "lucro negocio", "pro labore socio",
      "retirada socio empresa", "distribuicao lucro empresa", "dividendos empresa socio",
      "venda no cartao negocio", "recebimento cartao venda negocio", "repasse venda negocio",
      "repasse marketplace venda", "comissao afiliado venda", "afiliado vendas comissao",
      "hotmart venda comissao", "kiwify venda comissao", "eduzz venda comissao",
      "monetizze venda comissao", "venda curso online negocio", "venda ebook negocio",
      "venda artesanal negocio", "venda bolo encomenda negocio", "venda marmita negocio",
      "venda roupas negocio loja", "aluguel recebido", "aluguel imovel recebido",
      "renda de aluguel recebido", "aluguel recebido inquilino", "rendimento aluguel imovel",
      "recebi aluguel", "recebi o aluguel", "pagamento do inquilino", "inquilino pagou",
      "comissao", "comissao vendas trabalho", "comissao recebida", "faturamento recebido",
      "lucro recebido", "pro labore recebido", "comissao de vendas", "recebido pix trabalho",
      "recebimento trabalho", "pagseguro recebimento venda", "pagseguro", "mercado pago recebimento",
      "mercado pago", "mp recebimento venda", "mp", "pagbank recebimento venda",
      "stone recebimento venda", "cielo recebimento venda", "maquininha cartao venda recebimento",
      "sumup maquininha venda", "infinitepay venda recebimento", "ton maquininha venda",
      "getnet venda recebimento", "safrapay venda recebimento", "vero maquininha venda recebimento",
      "rede adquirente venda recebimento", "conta pj recebimento cliente", "recebimento conta pj",
    ],
  },

  "Reembolso": {
    "reembolso e estorno": [
      "reembolso", "reembolso empresa trabalho", "reembolso plano saude recebido",
      "reembolso despesa trabalho", "reembolso viagem trabalho", "estorno", "estorno cartao recebido",
      "estorno compra recebido", "devolucao dinheiro recebido", "devolucao compra reembolso",
      "cashback recebido", "cashback", "ressarcimento recebido", "reembolso recebido",
      "pix recebido reembolso", "devolucao pix recebido", "estorno recebido",
    ],
  },

  "Investimentos": {
    "rendimentos": [
      "rendimento investimento", "rendimentos investimento", "dividendos investimento recebido",
      "jcp investimento recebido", "juros recebidos investimento", "rendimento cdb",
      "rendimento tesouro direto", "rendimento poupanca", "lucro investimento recebido", "rendimento",
      "rendimento recebido", "rendimentos recebidos", "dividendos", "dividendos recebidos",
      "juros recebidos",
    ],
  },

  "Outras entradas": {
    "outros recebimentos": [
      "pix recebido", "transferencia recebida", "deposito recebido", "credito recebido conta",
      "recebi pix", "pagamento recebido", "recebi pagamento", "premio sorteio recebido",
      "premio recebido concurso", "restituicao imposto renda", "restituicao irpf",
      "restituicao imposto recebido", "indenizacao recebida", "mesada recebida",
      "ajuda financeira recebida", "presente recebido", "presente em dinheiro recebido",
      "doacao recebida", "premio recebido", "restituicao recebida",
    ],
  },

};

export const SUBCATEGORY_TERMS: Record<string, SubcategoryTerms> =
  Object.fromEntries(
    Object.entries(RAW_SUBCATEGORY_TERMS).flatMap(([category, subcategories]) =>
      Object.entries(subcategories).map(([subcategory, terms]) => [
        subcategory,
        {
          category,
          subcategory,
                    terms: [...new Set([
            ...terms,
            ...(EXTRA_SUBCATEGORY_TERMS_V24[subcategory] ?? []),
            ...(EXTRA_SUBCATEGORY_TERMS_PET[subcategory] ?? []),
          ])],
        },
      ]),
    ),
  );

export const CATEGORY_TERMS: Record<string, string[]> = Object.fromEntries(
  categoriesForKind("gasto").concat(categoriesForKind("entrada") as never).map((category) => [
    category,
    [...new Set(
      Object.values(SUBCATEGORY_TERMS)
        .filter((def) => def.category === category)
        .flatMap((def) => def.terms),
    )],
  ]),
);

export function subcategoriesForCategory(category: string): string[] {
  return Object.values(SUBCATEGORY_TERMS)
    .filter((def) => def.category === category)
    .map((def) => def.subcategory);
}

export const LEGACY_CATEGORIES = [
  "Contas Fixas",
  "Mercado",
  "Saúde",
  "Transporte",
  "Lazer",
  "Casa",
  "Trabalho",
  "Outros",
  "Freela",
  "Vendas",
] as const;

export type LegacyCategory = (typeof LEGACY_CATEGORIES)[number];

export const LEGACY_CATEGORY_MAP: Record<
  LegacyCategory,
  Record<FinanceKind, FinanceCategory>
> = {
  "Contas Fixas": { gasto: "Moradia", entrada: "Outras entradas" },
  Mercado: { gasto: "Mercado", entrada: "Outras entradas" },
  "Saúde": { gasto: "Saúde", entrada: "Outras entradas" },
  Transporte: { gasto: "Transporte", entrada: "Outras entradas" },
  Lazer: { gasto: "Lazer", entrada: "Outras entradas" },
  Casa: { gasto: "Moradia", entrada: "Outras entradas" },
  Trabalho: { gasto: "Outros", entrada: "Salário" },
  Outros: { gasto: "Outros", entrada: "Outras entradas" },
  Freela: { gasto: "Outros", entrada: "Renda extra" },
  Vendas: { gasto: "Outros", entrada: "Renda extra" },
};

function normalizeCategoryText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function canonicalCategory(category: string): FinanceCategory | LegacyCategory | null {
  const wanted = normalizeCategoryText(category);
  if (!wanted) return null;
  for (const known of [...CATEGORIES, ...LEGACY_CATEGORIES]) {
    if (normalizeCategoryText(known) === wanted) return known;
  }
  return null;
}

export interface DictionaryCategoryHit {
  category: FinanceCategory;
  subcategory: string;
  matchedTerm: string;
}

const GENERIC_CATEGORY_TERMS = new Set([
  "mensalidade", "assinatura", "compra", "compras", "fatura", "boleto",
  "prestacao", "parcela", "pagamento", "conta", "plano", "servico",
  "taxa", "banco", "pix", "transferencia", "deposito", "pedido",
  "encomenda", "reserva", "consulta", "mensal", "anual", "valor",
  "dinheiro", "cartao", "credito", "debito",
]);

export function inferCategoryFromDescription(
  description: string,
  kind?: FinanceKind | null,
): DictionaryCategoryHit | null {
  const n = normalizeCategoryText(description ?? "");
  if (!n) return null;
  const padded = ` ${n} `;
  const tokens = n.split(/[^a-z0-9]+/).filter(Boolean);
  const allowed = kind ? categoriesForKind(kind) : CATEGORIES;
  let best: (DictionaryCategoryHit & { score: number }) | null = null;
  for (const def of Object.values(SUBCATEGORY_TERMS)) {
    if (!(allowed as readonly string[]).includes(def.category)) continue;
    for (const raw of def.terms) {
      const term = normalizeCategoryText(raw);
      if (!term) continue;
      let score = -1;
      if (term.includes(" ")) {
        if (padded.includes(term)) score = 40 + term.length * 2 + term.split(" ").length * 10;
      } else if (tokens.includes(term)) {
        score = GENERIC_CATEGORY_TERMS.has(term) ? 6 : term.length * 2;
      } else if (
        term.length >= 5 &&
        tokens.some((t) => t.startsWith(term) && t.length - term.length <= 3)
      ) {
        score = term.length * 2 - 4;
      }
      if (score < 0) continue;
      const candidate = {
        category: def.category as FinanceCategory,
        subcategory: def.subcategory,
        matchedTerm: term,
        score,
      };
      if (
        !best ||
        candidate.score > best.score ||
        (candidate.score === best.score &&
          (candidate.matchedTerm.length > best.matchedTerm.length ||
            (candidate.matchedTerm.length === best.matchedTerm.length &&
              ((CATEGORIES as readonly string[]).indexOf(candidate.category) <
                (CATEGORIES as readonly string[]).indexOf(best.category) ||
                (candidate.category === best.category &&
                  candidate.subcategory < best.subcategory)))))
      ) {
        best = candidate;
      }
    }
  }
  if (!best) return null;
  const { category, subcategory, matchedTerm } = best;
  return { category, subcategory, matchedTerm };
}

// rótulo desconhecido é preservado; migração é idempotente
export function migrateCategory(
  category: string | null | undefined,
  kind?: FinanceKind | null,
  description?: string | null,
): string {
  const raw = (category ?? "").trim();
  const canonical = raw ? canonicalCategory(raw) : null;
  if (!canonical) {
    return raw || defaultCategoryForKind(kind ?? "gasto");
  }
  const isLegacyOnly = !(CATEGORIES as readonly string[]).includes(canonical);
  const validForKind = kind
    ? (categoriesForKind(kind) as readonly string[]).includes(canonical)
    : !isLegacyOnly;
  const legacyUmbrella = canonical === "Lazer" || canonical === "Outros";
  if (validForKind && !legacyUmbrella) return canonical;
  if (description) {
    const hit = inferCategoryFromDescription(description, kind ?? null);
    if (hit) return hit.category;
  }
  if (validForKind) return canonical;
  if (isLegacyOnly || (LEGACY_CATEGORIES as readonly string[]).includes(canonical)) {
    const map = LEGACY_CATEGORY_MAP[canonical as LegacyCategory];
    if (map) return map[kind ?? (canonical === "Trabalho" || canonical === "Freela" || canonical === "Vendas" ? "entrada" : "gasto")];
  }
  return defaultCategoryForKind(kind ?? "gasto");
}

export type FinanceIconKey = string;

export const CATEGORY_ICON_KEYS: Record<FinanceCategory, FinanceIconKey> = {
  Moradia: "home",
  Mercado: "corn",
  "Alimentação": "cupcake",
  Transporte: "car",
  "Saúde": "heart",
  "Educação": "book-open",
  Lazer: "star",
  Assinaturas: "play",
  Compras: "tag",
  Pet: "paw-print",
  Outros: "ellipsis",
  "Salário": "streamline-money-bag",
  "Renda extra": "streamline-coins",
  Reembolso: "undo",
  Investimentos: "streamline-chart-line",
  "Outras entradas": "streamline-wallet",
};

export const SUBCATEGORY_ICON_KEYS: Record<string, FinanceIconKey> = {
  "aluguel e condominio": "home",
  "contas da casa": "bolt",
  "internet e celular": "clouds",
  "reparos e manutencao": "gear",
  "servicos da casa": "brush",
  supermercado: "corn",
  "feira e hortifruti": "leaf",
  padaria: "cupcake",
  "acougue e peixaria": "fish",
  alimentos: "corn",
  conveniencia: "receipt",
  "limpeza da casa": "sparkle-heart",
  delivery: "map-pin",
  "restaurante e lanche": "cupcake",
  "bar e bebidas": "balloons",
  "app de transporte": "map-pin",
  "transporte publico": "car",
  "combustivel e posto": "flame",
  "veiculo e manutencao": "gear",
  "estacionamento e pedagio": "pin",
  farmacia: "plus",
  "medico e exames": "heart",
  dentista: "smile",
  academia: "flame",
  "beleza e higiene": "flower",
  "escola e faculdade": "book-open",
  cursos: "bulb",
  "livros e leitura": "book",
  "material escolar": "pencil",
  "cinema e shows": "play",
  "viagem e hospedagem": "camera",
  "jogos e hobbies": "gamepad",
  streaming: "play",
  "apps e clubes": "layout-grid",
  "compras online e varejo": "archive",
  "eletronicos e tecnologia": "streamline-keyboard",
  "roupa e calcados": "tag",
  "moveis e decoracao": "potted-plant",
  eletrodomesticos: "bolt",
  "utilidades da casa": "home",
  ferramentas: "gear",
  "presentes e papelaria": "love-letter",
  esporte: "star-medal",
  "racao e pet shop": "paw-print",
  "areia e caixa": "paw-print",
  "veterinario e banho": "heart",
  "banco e tarifas": "streamline-credit-card",
  "seguros e impostos": "shield-check",
  "servicos gerais": "gear",
  doacoes: "heart",
  "salario e beneficios": "streamline-money-bag",
  "freela e servicos": "pencil",
  vendas: "tag",
  "reembolso e estorno": "undo",
  rendimentos: "streamline-chart-line",
  "outros recebimentos": "streamline-wallet",
};

const iconKeyCache = new Map<string, FinanceIconKey>();

export function iconKeyForCategory(
  category: string | null | undefined,
  subcategory?: string | null,
  description?: string | null,
): FinanceIconKey {
  if (subcategory && Object.hasOwn(SUBCATEGORY_ICON_KEYS, subcategory)) {
    return SUBCATEGORY_ICON_KEYS[subcategory];
  }
  const cacheKey = `${category ?? ""}|${description ?? ""}`;
  const cached = iconKeyCache.get(cacheKey);
  if (cached) return cached;
  const migrated = migrateCategory(category, null, description ?? subcategory);
  let key = CATEGORY_ICON_KEYS[migrated as FinanceCategory] ?? "ellipsis";
  // ícone infere da descrição só se concordar com a categoria salva
  if (description) {
    const hit = inferCategoryFromDescription(description, null);
    if (hit && hit.category === migrated && SUBCATEGORY_ICON_KEYS[hit.subcategory]) {
      key = SUBCATEGORY_ICON_KEYS[hit.subcategory];
    }
  }
  iconKeyCache.set(cacheKey, key);
  return key;
}

// entrada de dinheiro: frase específica ("pix recebido") testa
// antes do termo genérico de saída ("pix")
export const INCOME_TERMS: string[] = [
  "recebi", "recebido", "recebida", "recebimento", "receber pagamento",
  "pix recebido", "recebi pix", "transferencia recebida",
  "deposito recebido", "deposito em conta recebido", "credito recebido",
  "credito em conta recebido", "pagamento recebido", "pagamento cliente recebido",
  "salario", "salario recebido", "pagamento salario", "adiantamento salarial",
  "decimo terceiro", "13 salario", "ferias salario recebido",
  "bonus recebido", "comissao recebida", "comissao", "hora extra recebida",
  "plr recebido", "participacao lucros recebido", "vale alimentacao recebido",
  "vale refeicao recebido", "vale transporte recebido", "beneficio recebido",
  "aposentadoria recebida", "pensao recebida", "bolsa recebida",
  "bolsa de estudos recebida", "bolsa familia recebido", "seguro desemprego recebido",
  "fgts saque", "saque fgts recebido", "abono salarial recebido",
  "freela recebido", "freelance recebido", "pagamento freela recebido",
  "cliente pagou", "honorarios recebidos", "cache recebido",
  "venda", "vendi", "vendas recebidas", "venda recebida",
  "faturamento recebido", "lucro recebido", "pro labore recebido",
  "repasse recebido", "repasse venda recebido", "comissao afiliado recebida",
  "aluguel recebido", "renda aluguel recebida", "reembolso", "reembolso recebido",
  "estorno", "estorno recebido", "devolucao dinheiro recebido",
  "cashback recebido", "cashback", "restituicao imposto recebido",
  "ressarcimento recebido", "indenizacao recebida", "rescisao recebida",
  "rendimento recebido", "rendimentos recebidos", "dividendos recebidos",
  "juros recebidos", "premio recebido", "sorteio premio recebido",
  "mesada recebida", "ajuda financeira recebida", "doacao recebida",
  "entrada dinheiro", "entrada conta", "caiu na conta", "caiu pix",
  "pix caiu conta", "transferencia caiu conta", "credito salario conta",
  "entrou na conta", "foi depositado", "depositou na conta", "creditou na conta",
  "creditaram na conta", "estornou cartao", "reembolsou despesa", "devolveu dinheiro",
  "me transferiu pix", "transferiu pra mim", "fui pago trabalho", "fui paga trabalho",
  "pagaram freela cliente", "lucrei venda negocio", "recebemos pagamento cliente",
  "ganhamos bonus empresa", "vendemos produto negocio", "faturamos negocio mes",
  "pingou na conta", "caiu salario conta", "caiu beneficio conta", "caiu aposentadoria conta",
  "caiu pensao conta", "caiu bolsa familia conta", "caiu vr conta", "caiu va conta",
  "repasse recebido marketplace venda", "repasse recebido aplicativo trabalho",
  "comissao recebida afiliado venda", "cashback caiu conta cartao", "estorno caiu conta cartao",
  "reembolso caiu conta empresa", "dividendos caiu conta investimento",
  "rendimento caiu conta investimento", "proventos caiu conta investimento",
  "aluguel caiu conta inquilino", "cliente depositou pagamento projeto",
  "empresa depositou salario conta", "governo depositou beneficio conta", "monetizacao youtube", "adsense youtube", "proventos fii", "jcp recebido",
];

export const EXPENSE_TERMS: string[] = [
  "paguei", "pagar", "pagamento", "pagamento conta", "pagamento boleto",
  "pagamento fatura", "comprei", "compra", "compras", "gastei", "gasto",
  "gastos", "despesa", "despesas", "custo", "custos", "conta a pagar",
  "boleto", "boleto pago", "fatura", "fatura paga", "debito automatico",
  "debito conta", "debitado conta", "pix enviado", "enviei pix",
  "transferencia enviada", "ted enviada", "doc enviado",
  "saque", "saquei dinheiro", "retirada dinheiro caixa",
  "cartao de credito compra", "compra cartao credito", "parcelamento compra",
  "prestacao paga", "parcela paga", "mensalidade paga", "assinatura paga",
  "aluguel pago", "condominio pago", "conta de luz paga",
  "conta de agua paga", "imposto pago", "taxa paga", "tarifa paga",
  "anuidade paga", "juros pagos", "multa paga", "emprestimo pago prestacao",
  "financiamento pago prestacao", "consorcio parcela paga",
  "pedido pago delivery", "encomenda paga compra", "reserva paga viagem",
  "ingresso pago evento", "servico pago prestador", "diaria paga servico",
  "contratei servico pago", "assinei servico pago", "renovei assinatura paga",
  "saiu da conta dinheiro", "debito pix enviado", "pagamento pix enviado",
  "descontou da conta", "descontaram da conta", "foi debitado da conta",
  "debitaram da conta", "parcelei compra cartao", "dividi no cartao compra",
  "passei no cartao compra", "passei o cartao compra", "dei entrada compra financiamento",
  "contratei servico pagamento", "aluguei imovel pagamento mensal", "reservei hotel pagamento viagem",
  "encomendei produto pagamento compra", "gastamos mercado compras", "pagamos condominio conta",
  "compramos mercado compras mes", "assinamos streaming servico mensal",
  "debito automatico conta pagamento", "pagamento pix pra pessoa", "pix pra pessoa enviado",
  "transferencia pix enviada pessoa", "saque caixa eletronico dinheiro",
  "retirada caixa eletronico dinheiro", "pagamento cartao credito fatura",
  "compra cartao debito pagamento", "compra pix pagamento loja", "pagamento boleto conta vencimento",
  "pagamento aluguel imovel mensal", "pagamento condominio mensal taxa",
  "pagamento escola mensalidade filho", "pagamento faculdade mensalidade aluno",
  "pagamento academia mensalidade treino", "pagamento plano saude mensalidade",
  "pagamento internet fibra mensalidade", "pagamento celular plano mensalidade",
];
