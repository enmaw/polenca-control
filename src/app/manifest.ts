import type { MetadataRoute } from "next";

const shortcutIcon = [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }];

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Polenca Control",
    short_name: "Polenca",
    description: "Tarefas, hábitos, finanças, humor, metas e revisão da semana numa tela só.",
    start_url: "/hoje",
    display: "standalone",
    background_color: "#fdf6e9",
    theme_color: "#fdf6e9",
    lang: "pt-BR",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      {
        name: "Hoje",
        short_name: "Hoje",
        description: "Abrir o resumo de hoje",
        url: "/hoje",
        icons: shortcutIcon,
      },
      {
        name: "Nova tarefa",
        short_name: "Tarefa",
        description: "Adicionar uma tarefa",
        url: "/tarefas?atalho=tarefa",
        icons: shortcutIcon,
      },
      {
        name: "Novo gasto",
        short_name: "Gasto",
        description: "Adicionar um gasto",
        url: "/financas?atalho=gasto",
        icons: shortcutIcon,
      },
      {
        name: "Humor",
        short_name: "Humor",
        description: "Registrar como você está hoje",
        url: "/humor?atalho=humor",
        icons: shortcutIcon,
      },
    ],
    share_target: {
      action: "/hoje",
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    },
  };
}
