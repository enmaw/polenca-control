// só erro que impede e exclusão com Desfazer ganham barrinha
const IMPORTANTE =
  /excluid|descartad|desativad|restaurad|removid|regra apagada|limpas? da lista|erro|falhou|bloquead|nada foi|ja exist|ja virou|menos de|nao achei|nao deu|nao sincronizou/;

export function avisoMereceAparecer(message: string): boolean {
  const texto = message
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return IMPORTANTE.test(texto);
}
