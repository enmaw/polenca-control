// trava contada: fechar fora de ordem não destrava com modal aberto
let travas = 0;
let overflowAntes: string | null = null;

export function travarRolagem(): () => void {
  if (travas === 0) {
    overflowAntes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  travas += 1;
  let liberou = false;
  return () => {
    if (liberou) return;
    liberou = true;
    travas = Math.max(0, travas - 1);
    if (travas === 0) {
      document.body.style.overflow = overflowAntes ?? "";
      overflowAntes = null;
    }
  };
}
