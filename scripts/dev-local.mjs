// Lance l'application (next dev) sur le Supabase LOCAL (Docker) au lieu de la production.
// Usage : npm run dev:local   (Docker Desktop et `supabase start` doivent tourner)
// Les adresse et clé locales sont lues dans `supabase status -o env` et passées seulement au
// processus Next : rien n'est écrit sur le disque, .env.local (production) n'est pas modifié.
// Next donne la priorité aux variables déjà définies sur celles de .env.local.
import { execSync, spawn } from "node:child_process";

let sortie;
try {
  sortie = execSync("npx --no-install supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
} catch {
  console.error("Supabase local introuvable : démarrez Docker Desktop puis `npx supabase start`.");
  process.exit(1);
}
const vars = Object.fromEntries(sortie.split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l))
  .map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^"|"$/g, "")]; }));
const url = vars.API_URL, cle = vars.SECRET_KEY || vars.SERVICE_ROLE_KEY;
if (!url || !cle || !["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
  console.error("Adresse du Supabase local invalide : arrêt (la production n'est jamais utilisée par ce script).");
  process.exit(1);
}
console.log(`Application sur le Supabase LOCAL : ${url}`);
const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: cle },
});
next.on("exit", (code) => process.exit(code ?? 0));
