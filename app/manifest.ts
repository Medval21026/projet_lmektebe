import type { MetadataRoute } from "next";

/*
 * Manifeste de l'application installable (PWA) : ouverture en plein écran
 * (« standalone », sans barre d'adresse) depuis l'icône de l'écran d'accueil.
 * Couleurs : vert de la barre latérale.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "DAR AL-TAYSIR",
    short_name: "DAR TAYSIR",
    description: "Dar Al-Tayseer — دار التيسير : entrepôt, librairie, bibliothèques partenaires, mouvements et rapports.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#0f2a20",
    theme_color: "#0f2a20",
    dir: "auto",
    categories: ["business", "productivity", "books"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
