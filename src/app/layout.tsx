import type { Metadata, Viewport } from "next";
import { Nunito, Schoolbell } from "next/font/google";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import "./globals.css";

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800", "900"],
  variable: "--font-nunito",
  display: "swap",
});

const schoolbell = Schoolbell({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-schoolbell",
  display: "swap",
});

const DESCRIPTION =
  "Seu Personal OS: projetos, tarefas, hábitos, estudos, notas, finanças, humor e metas numa tela só.";

export const metadata: Metadata = {
  metadataBase: new URL("https://polenca-control.vercel.app"),
  title: { default: "Polenca Control", template: "%s · Polenca Control" },
  description: DESCRIPTION,
  applicationName: "Polenca Control",
  robots: { index: false, follow: false, nocache: true },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "Polenca Control",
    title: "Polenca Control",
    description: DESCRIPTION,
    images: [{ url: "/icon-512.png", width: 512, height: 512, alt: "Caderno aberto do Polenca Control" }],
  },
  twitter: {
    card: "summary",
    title: "Polenca Control",
    description: DESCRIPTION,
    images: [{ url: "/icon-512.png", alt: "Caderno aberto do Polenca Control" }],
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icon-180.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: "Polenca", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  // sem o cover, safe-area vale zero no iPhone.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fdf6e9" },
    { media: "(prefers-color-scheme: dark)", color: "#1e1714" },
  ],
};

// espelha as chaves de lib/theme.ts: mudou lá, muda aqui.
const THEME_SCRIPT = `(function(){try{var mq=window.matchMedia("(prefers-color-scheme: dark)");var paint=function(){var t=localStorage.getItem("polenca-tema");var dark=t==="escuro"||(t==="auto"&&mq.matches);document.documentElement.dataset.theme=dark?"dark":"light";document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute("content",dark?"#1e1714":"#fdf6e9");});};paint();mq.addEventListener("change",function(){if(localStorage.getItem("polenca-tema")==="auto")paint();});var f=localStorage.getItem("polenca-fonte");document.documentElement.dataset.fontScale=f==="grande"||f==="maior"?f:"normal";}catch(e){}})();`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="pt-BR" suppressHydrationWarning className={`${nunito.variable} ${schoolbell.variable}`}>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
