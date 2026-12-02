import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Холодильник — сроки годности",
    short_name: "Холодильник",
    description: "Виртуальный холодильник для контроля сроков годности продуктов",
    lang: "ru",
    dir: "ltr",
    start_url: "/fridge",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: "#f5f5f2",
    theme_color: "#f5f5f2",
    categories: ["food", "lifestyle", "utilities"],
    icons: [
      {
        src: "/fridge192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/fridge512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/fridge192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/fridge512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Открыть холодильник",
        short_name: "Холодильник",
        url: "/fridge",
        icons: [
          {
            src: "/fridge192.png",
            sizes: "192x192",
            type: "image/png",
          },
        ],
      },
      {
        name: "Настройки",
        short_name: "Настройки",
        url: "/settings",
        icons: [
          {
            src: "/fridge192.png",
            sizes: "192x192",
            type: "image/png",
          },
        ],
      },
    ],
  };
}
