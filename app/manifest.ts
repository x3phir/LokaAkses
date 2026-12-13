import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LokaAkses — Koordinasi Akses Wilayah",
    short_name: "LokaAkses",
    description: "Pemantauan konektivitas desa, pelaporan gangguan jalan, dan prioritas pemulihan akses Koridor Cisarua.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#18181b",
    lang: "id",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/logo.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
