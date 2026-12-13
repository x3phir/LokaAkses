import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";
import { currentProfile } from "@/lib/auth";
import { AppProvider } from "@/components/providers";
import AppShell from "@/components/app-shell";
import "leaflet/dist/leaflet.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });

const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem("lokaakses-theme");var d=s==="dark"||(s!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light";}catch(e){}})();`;

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "LokaAkses",
  description: "Informasi konektivitas dan akses wilayah",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1a1a1a" },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const profile = await currentProfile();
  return (
    <html lang="id" className={cn("font-sans", geist.variable)} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <AppProvider profile={profile}>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
