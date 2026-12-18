import type { Metadata } from "next";
import { connection } from "next/server";
import { Dashboard } from "@/components/Dashboard";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
};

// dinâmico por request pro nonce do CSP casar com os scripts inline
export default async function Home() {
  await connection();
  return <Dashboard />;
}
