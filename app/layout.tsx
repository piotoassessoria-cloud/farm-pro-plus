import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { AcessoGate } from "@/components/acesso-gate";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Farm Pro + | Gestão Rural, Fiscal & Frota",
  description:
    "Farm Pro + — gestão rural, emissão fiscal (NF-e, CT-e, MDF-e) e controle de frota para o produtor.",
  applicationName: "Farm Pro +",
  appleWebApp: {
    capable: true,
    title: "Farm Pro +",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#059669",
};

/** Shell autenticado no cliente: navegação não é instantânea até a sessão resolver. */
export const instant = false;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-background text-foreground">
        <AcessoGate>
          <Suspense fallback={<div className="min-h-dvh bg-background" />}>
            {children}
          </Suspense>
        </AcessoGate>
      </body>
    </html>
  );
}
