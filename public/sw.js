/*
 * Service worker de DAR AL-TAYSIR (PWA).
 *
 * Règles de sécurité :
 *  - AUCUNE page, donnée, réponse Supabase, action serveur ni PDF n'est mis en cache :
 *    les pages contiennent des données privées (stocks, ventes, bibliothèques).
 *  - Seuls les fichiers statiques publics sont mis en cache : /_next/static/ (fichiers
 *    versionnés, immuables), les icônes et la page hors connexion.
 *  - Hors connexion, une navigation affiche /offline.html ; les ventes, achats et
 *    opérations de stock (actions serveur, POST) ne sont jamais interceptées ni
 *    mises en attente : elles échouent normalement et rien n'est enregistré.
 */
const VERSION = "v1";
const CACHE_STATIQUE = `dar-taysir-statique-${VERSION}`;
const PAGE_HORS_LIGNE = "/offline.html";
const PRECHARGE = [PAGE_HORS_LIGNE, "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_STATIQUE).then((cache) => cache.addAll(PRECHARGE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((c) => c.startsWith("dar-taysir-") && c !== CACHE_STATIQUE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

const estStatique = (url) => url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/");

self.addEventListener("fetch", (event) => {
  const requete = event.request;
  if (requete.method !== "GET") return; // actions serveur, envois : jamais touchés
  const url = new URL(requete.url);
  if (url.origin !== self.location.origin) return; // Supabase, images distantes : jamais touchés

  // Navigation : toujours le réseau (aucune page n'est gardée) ; page de secours si hors connexion
  if (requete.mode === "navigate") {
    event.respondWith(fetch(requete).catch(() => caches.match(PAGE_HORS_LIGNE)));
    return;
  }

  // Fichiers statiques versionnés : cache d'abord, puis réseau
  if (estStatique(url)) {
    event.respondWith(
      caches.match(requete).then((trouve) => trouve || fetch(requete).then((reponse) => {
        if (reponse.ok && reponse.type === "basic") {
          const copie = reponse.clone();
          caches.open(CACHE_STATIQUE).then((cache) => cache.put(requete, copie));
        }
        return reponse;
      })),
    );
  }
  // Tout le reste (données RSC, PDF, routes) : comportement normal du navigateur, sans cache
});
