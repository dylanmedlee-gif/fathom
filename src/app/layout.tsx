import type { Metadata, Viewport } from "next";
import "@fontsource/press-start-2p/400.css";
import "@fontsource-variable/inter";
import "./globals.css";
import { ClientEffects } from "@/components/ClientEffects";
import { MarineSnow } from "@/components/MarineSnow";

export const metadata: Metadata = {
  title: "Fathom · the daily dive",
  description: "A daily rarity-trivia dive. Seven prompts, 25 seconds each. Rarer answers sink deeper.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#06303a",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-cyan focus:px-3 focus:py-2 focus:text-deep"
        >
          Skip to content
        </a>
        <ClientEffects />
        <MarineSnow />
        {children}
      </body>
    </html>
  );
}
