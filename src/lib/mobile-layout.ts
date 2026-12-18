export function precisaRespiroFab(alturaConteudo: number, alturaTela: number) {
  const topoFab = 138; // bottom 5,4rem + altura 3,25rem, arredondado
  const respiroTopo = 16;
  // folga pro safe-area/sombra do FAB não cobrir o último valor
  const folga = 44;
  return alturaConteudo + respiroTopo + folga > alturaTela - topoFab;
}
