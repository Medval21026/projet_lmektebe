// Vérifie, EN LECTURE SEULE, que la base Supabase visée contient tout ce que le code utilise :
// fonctions RPC (.rpc("…")), tables et vues (.from("…")), tables jointes (alias:table(…)) et buckets.
// À lancer avant chaque déploiement : une migration non appliquée est signalée ici,
// au lieu d'une erreur « Une erreur est survenue » dans l'application.
//
// Usage : node scripts/verifier-schema.mjs [fichier-env]   (par défaut .env.local)
//   lit NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY (jamais affichées) ;
//   les variables d'environnement déjà définies sont prioritaires.
// Seules des requêtes GET sont envoyées (schéma OpenAPI de PostgREST, liste des buckets) : rien n'est écrit.
// Code de sortie : 0 si tout est présent, 1 sinon.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const fichierEnv = process.argv[2] ?? ".env.local";
const env = existsSync(fichierEnv)
  ? Object.fromEntries(readFileSync(fichierEnv, "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l))
      .map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^"|"$/g, "")]; }))
  : {};
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
const cle = process.env.SUPABASE_SECRET_KEY ?? env.SUPABASE_SECRET_KEY;
if (!url || !cle) { console.error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY sont requis."); process.exit(2); }

// 1) Ce que le code utilise
const fichiers = [];
const parcourir = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) parcourir(p); else if (/\.(ts|tsx)$/.test(n)) fichiers.push(p); } };
for (const d of ["app", "lib", "components"]) if (existsSync(d)) parcourir(d);
const rpc = new Set(), tables = new Set(), buckets = new Set();
for (const f of fichiers) {
  const s = readFileSync(f, "utf8");
  for (const m of s.matchAll(/\.rpc\(\s*"([a-z_0-9]+)"/g)) rpc.add(m[1]);
  for (const m of s.matchAll(/\.from\(\s*"([a-z_0-9]+)"\s*\)/g)) tables.add(m[1]);
  for (const m of s.matchAll(/\b[a-z_]+:([a-z_0-9]+)\(/g)) tables.add(m[1]);
  for (const m of s.matchAll(/export const BUCKET_[A-Z_]+\s*=\s*"([a-z0-9-]+)"/g)) buckets.add(m[1]);
}

// 2) Ce que la base expose (lecture seule)
const entetes = { apikey: cle, Authorization: `Bearer ${cle}` };
const api = await fetch(`${url}/rest/v1/`, { headers: { ...entetes, Accept: "application/openapi+json" } });
if (!api.ok) { console.error(`Lecture du schéma impossible : HTTP ${api.status}`); process.exit(2); }
const chemins = Object.keys((await api.json()).paths ?? {});
const rpcBase = new Set(chemins.filter((p) => p.startsWith("/rpc/")).map((p) => p.slice(5)));
const tablesBase = new Set(chemins.filter((p) => p !== "/" && !p.startsWith("/rpc/")).map((p) => p.slice(1)));
const rb = await fetch(`${url}/storage/v1/bucket`, { headers: entetes });
const bucketsBase = new Set(rb.ok ? (await rb.json()).map((b) => b.id) : []);

// 3) Bilan
const manque = [
  ...[...rpc].filter((x) => !rpcBase.has(x)).map((x) => `fonction RPC  ${x}`),
  ...[...tables].filter((x) => !tablesBase.has(x)).map((x) => `table / vue   ${x}`),
  ...[...buckets].filter((x) => !bucketsBase.has(x)).map((x) => `bucket        ${x}`),
];
console.log(`Base : ${new URL(url).hostname}`);
console.log(`Utilisés par le code : ${rpc.size} fonctions RPC, ${tables.size} tables/vues, ${buckets.size} buckets`);
if (manque.length) {
  console.log(`\nABSENTS de la base (${manque.length}) — migration(s) à appliquer :`);
  for (const m of manque.sort()) console.log("  - " + m);
  process.exit(1);
}
console.log("Tout est présent : la base correspond au code.");
