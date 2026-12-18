import type { MetadataRoute } from "next";
import { PUBLIC_SLUGS } from "../lib/v20";
import { linkReportarProblema } from "../lib/reportar";
import { ROTAS_ISCA } from "../lib/honeypot";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: [
        "/",
        ...(linkReportarProblema() ? ["/reportar"] : []),
        "/privacidade",
        "/termos",
      ],
      disallow: [
        "/api/",
        "/widget",
        "/login",
        ...PUBLIC_SLUGS.map((slug) => `/${slug}`),
        ...ROTAS_ISCA,
      ],
    },
    sitemap: "https://polenca-control.vercel.app/sitemap.xml",
  };
}
