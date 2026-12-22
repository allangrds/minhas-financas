import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/700.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = { title: "Minhas finanças", robots: { index: false, follow: false } };
// a cor da barra do navegador acompanha o cabeçalho, no tema claro e no escuro
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover", colorScheme: "light dark",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#0f2e2a" }, { media: "(prefers-color-scheme: dark)", color: "#101b18" }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
