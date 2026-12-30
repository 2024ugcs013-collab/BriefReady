import type { Metadata } from "next";
import ParticleDissolveLayer from "@/components/ParticleDissolveLayer";
import "./globals.css";
import "./workbench.css";

export const metadata: Metadata = {
  title: "BriefReady — Anti-Hallucination Scope Auditor",
  description:
    "Turn unclear client briefs into quote-grounded project plans, verified deliverables, and sharp clarification questions — zero assumptions dressed up as facts.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        {children}
        <ParticleDissolveLayer />
      </body>
    </html>
  );
}
