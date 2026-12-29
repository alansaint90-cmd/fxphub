import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import localFont from "next/font/local";
import "./fxp-visual.css";

const inter = localFont({ src: "./_fonts/inter-latin.woff2", weight: "100 900", variable: "--fxp-font", display: "swap" });

export const metadata: Metadata = {
  title: "fxphub",
  description: "Hub comercial com IA para pre-qualificacao de leads.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
