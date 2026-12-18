import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Dashboard } from "@/components/Dashboard";
import { PUBLIC_SLUGS } from "@/lib/v20";

const TITULOS: Record<string, string> = {
  hoje: "Hoje", tarefas: "Tarefas", calendario: "Calendário",
  habitos: "Hábitos", humor: "Humor", metas: "Metas",
  projetos: "Projetos", foco: "Foco", notas: "Notas",
  financas: "Finanças", ajustes: "Ajustes",
  widget: "Hoje", login: "Entrar",
};

type Props = {
  params: Promise<{ rota: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { rota } = await params;
  const titulo = TITULOS[rota[0]];
  return {
    title: titulo ?? "Página não encontrada",
    robots: { index: false, follow: false, nocache: true },
  };
}

export default async function RotaApp({ params, searchParams }: Props) {
  const { rota } = await params;
  const [slug, ...resto] = rota;
  if (slug === "estudos") {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(await searchParams)) {
      if (Array.isArray(v)) v.forEach((x) => query.append(k, x));
      else if (v !== undefined) query.set(k, v);
    }
    const qs = query.toString();
    redirect(`/foco${resto.length ? `/${resto.join("/")}` : ""}${qs ? `?${qs}` : ""}`);
  }
  if (!PUBLIC_SLUGS.includes(slug) && slug !== "widget" && slug !== "login") {
    notFound();
  }
  // dinâmico por request pro nonce do CSP casar com os scripts inline
  await connection();
  return <Dashboard />;
}
