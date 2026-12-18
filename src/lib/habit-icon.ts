const ICON_BY_WORD: [string[], string][] = [
  // específico antes do genérico: "beber café" é café, não gota
  [["fruta", "banana", "maca"], "fruta"],
  [["cafe", "cha"], "cafe"],
  [["agua", "beber", "hidratar", "copo", "garrafa"], "gota"],
  [["ler", "leitura", "livro", "pagina"], "livro"],
  [["estudar", "estudo", "revisar", "aula", "curso", "ingles", "prova", "faculdade"], "estudo"],
  [["correr", "corrida", "corro"], "corrida"],
  [["treinar", "treino", "academia", "musculacao", "malhar", "crossfit", "funcional", "haltere", "peso"], "haltere"],
  [["exercicio", "alongar", "alongamento", "flexao", "abdominal"], "exercicio"],
  [["bicicleta", "bike", "pedalar", "ciclismo"], "bicicleta"],
  [["nadar", "natacao"], "natacao"],
  [["piscina"], "piscina"],
  [["corda", "pular"], "corda"],
  [["boxe", "luta", "muay", "jiu"], "boxe"],
  [["skate", "patins", "patinar"], "skate"],
  [["futebol", "bola", "basquete", "volei", "tenis", "esporte"], "bola"],
  [["caminhar", "caminhada", "andar", "passear"], "caminhada"],
  [["passo"], "passos"],
  [["dormir", "sono", "descansar", "deitar"], "dormir"],
  [["cama"], "cama"],
  [["acordar", "manha", "cedo", "sol"], "sol"],
  [["meditar", "meditacao", "respirar", "calma", "mindfulness"], "meditacao"],
  [["yoga", "pilates"], "yoga"],
  [["escrever", "diario", "anotar", "journal"], "lapis"],
  [["programar", "codigo", "codar", "dev"], "codigo"],
  [["desenhar", "pintar", "arte"], "arte"],
  [["fotografar", "foto"], "foto"],
  [["musica", "violao", "piano", "cantar", "tocar"], "musica"],
  [["jogar", "jogo", "game"], "jogo"],
  [["comer", "comida", "almoco", "janta", "jantar", "dieta", "salada", "legume", "cozinhar"], "comida"],
  [["economizar", "guardar", "poupar", "dinheiro"], "cofrinho"],
  [["planta", "regar", "jardim", "horta"], "planta"],
  [["limpar", "limpeza", "arrumar", "faxina", "louca"], "limpeza"],
  [["dente", "escovar", "fio"], "dentes"],
  [["mao", "higiene", "banho"], "maos"],
  [["gato", "gata"], "gato"],
  [["cachorro", "cachorra", "pet", "passeio"], "cachorro"],
  [["coracao", "familia", "ligar", "mae", "pai"], "coracao"],
  [["foco", "focar", "concentrar", "meta", "pomodoro"], "foco"],
  [["ideia", "criar"], "ideia"],
];

export function suggestHabitIcon(name: string): string | null {
  const words = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z]+/)
    .filter(Boolean);
  const forms = new Set(words);
  for (const w of words) {
    if (w.endsWith("oes")) forms.add(`${w.slice(0, -3)}ao`);
    if (w.endsWith("s")) forms.add(w.slice(0, -1));
  }
  for (const [keys, icon] of ICON_BY_WORD) {
    if (keys.some((k) => forms.has(k))) return icon;
  }
  return null;
}
