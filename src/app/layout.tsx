import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BriefReady | Clearer project briefs",
  description:
    "Turn messy client messages into a quote-grounded project scope, clearer questions, and a brief you can stand behind.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}