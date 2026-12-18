// só URL de repositório mesmo vale
export function urlNovaIssue(bruta: string | null | undefined): string | null {
  if (!bruta?.trim()) return null;
  let url: URL;
  try {
    url = new URL(bruta.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.hostname !== "github.com" && url.hostname !== "www.github.com") return null;
  if (url.username || url.password || url.search || url.hash) return null;
  const partes = url.pathname.split("/").filter(Boolean);
  if (partes.length !== 2) return null;
  const [dono, repoBruto] = partes;
  const repo = repoBruto.endsWith(".git") ? repoBruto.slice(0, -4) : repoBruto;
  const nomeOk = (nome: string) =>
    /^[A-Za-z0-9_.-]+$/.test(nome) && nome !== "." && nome !== "..";
  if (!nomeOk(dono) || !nomeOk(repo)) return null;
  return `https://github.com/${dono}/${repo}/issues/new`;
}

export function linkReportarProblema(): string | null {
  return urlNovaIssue(process.env.NEXT_PUBLIC_GITHUB_REPO_URL);
}

export function emailSuporte(
  bruta: string | null | undefined = process.env.NEXT_PUBLIC_SUPORTE_EMAIL,
): string | null {
  const email = bruta?.trim().toLowerCase();
  if (!email || email.length > 254) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : null;
}
