import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MileSky — مايل سكاي",
    short_name: "MileSky",
    description: "Award flight search, alerts and miles wallet. أميالك.. آفاق بلا حدود.",
    id: "/ar",
    start_url: "/ar?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#081C35",
    theme_color: "#081C35",
    lang: "ar",
    dir: "rtl",
    categories: ["travel", "finance"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    shortcuts: [
      { name: "بحث · Search", url: "/ar/search" },
      { name: "الرادار · Radar", url: "/ar/radar" },
      { name: "المحفظة · Wallet", url: "/ar/wallet" },
    ],
  };
}
