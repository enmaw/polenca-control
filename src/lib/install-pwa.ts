type PromptInstalacao = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

let promptGuardado: PromptInstalacao | null = null;
let instalado = false;
let ouvindo = false;
const ouvintes = new Set<() => void>();

function avisar() {
  ouvintes.forEach((ouvinte) => ouvinte());
}

export function plataformaInstalacao(userAgent: string, maxTouchPoints = 0) {
  if (/iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && maxTouchPoints > 1)) return "ios";
  if (/android/i.test(userAgent)) return "android";
  return "pc";
}

export function jaInstalado(
  standalone: boolean,
  navigatorStandalone: boolean | undefined,
) {
  return standalone || navigatorStandalone === true;
}

function detectarInstalado() {
  if (typeof window === "undefined") return false;
  return jaInstalado(
    window.matchMedia("(display-mode: standalone)").matches,
    (navigator as Navigator & { standalone?: boolean }).standalone,
  );
}

export function ouvirConviteInstalacao() {
  if (typeof window === "undefined" || ouvindo) return;
  ouvindo = true;
  instalado = detectarInstalado();
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    promptGuardado = event as PromptInstalacao;
    avisar();
  });
  window.addEventListener("appinstalled", () => {
    instalado = true;
    promptGuardado = null;
    avisar();
  });
}

export function estadoInstalacao() {
  return {
    instalado: instalado || detectarInstalado(),
    podeInstalar: Boolean(promptGuardado),
    plataforma: typeof navigator === "undefined"
      ? "pc"
      : plataformaInstalacao(navigator.userAgent, navigator.maxTouchPoints),
  } as const;
}

export function assinarInstalacao(ouvinte: () => void) {
  ouvirConviteInstalacao();
  ouvintes.add(ouvinte);
  return () => { ouvintes.delete(ouvinte); };
}

export async function pedirInstalacao() {
  if (!promptGuardado) return "indisponivel" as const;
  const prompt = promptGuardado;
  promptGuardado = null;
  avisar();
  try {
    await prompt.prompt();
    const escolha = await prompt.userChoice;
    if (escolha.outcome === "accepted") instalado = true;
    avisar();
    return escolha.outcome;
  } catch {
    avisar();
    return "indisponivel" as const;
  }
}
