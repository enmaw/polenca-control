import type { MetadataRoute } from "next";
import { linkReportarProblema } from "../lib/reportar";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://polenca-control.vercel.app";
  return [
    { url: `${base}/`, changeFrequency: "monthly", priority: 1 },
    ...(linkReportarProblema()
      ? [{ url: `${base}/reportar`, changeFrequency: "yearly" as const, priority: 0.6 }]
      : []),
    { url: `${base}/privacidade`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${base}/termos`, changeFrequency: "yearly", priority: 0.5 },
  ];
}
