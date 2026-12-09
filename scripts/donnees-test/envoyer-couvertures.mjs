// Envoie les couvertures de test (dossier <jpg>/<id>.jpg) dans le Supabase LOCAL et les associe aux livres « [TEST] » de l'Entrepôt.
// Usage : node scripts/donnees-test/envoyer-couvertures.mjs <dossier-jpg>
//   avec NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY du Supabase local (`supabase status -o env`).
// Garde-fous : refuse toute adresse qui n'est pas locale ; ne touche qu'aux livres dont le nom commence par « [TEST] »
// et qui n'ont pas encore d'image (les livres réels et leurs images ne sont jamais modifiés).
import { readFileSync, existsSync } from "node:fs";

const [dossier] = process.argv.slice(2);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, cle = process.env.SUPABASE_SECRET_KEY;
if (!dossier || !url || !cle) { console.error("Usage : node envoyer-couvertures.mjs <dossier-jpg> (variables du Supabase local requises)"); process.exit(1); }
const hote = new URL(url).hostname;
if (!["127.0.0.1", "localhost"].includes(hote)) { console.error(`Refusé : ${hote} n'est pas un Supabase local.`); process.exit(1); }

const BUCKET = "livres", DOSSIER = "entrepot/test";
const entetes = { apikey: cle, Authorization: `Bearer ${cle}` };

const rep = await fetch(`${url}/rest/v1/livres_entrepot?select=id,nom,image_url&nom=like.${encodeURIComponent("[TEST]*")}&order=id`, { headers: entetes });
if (!rep.ok) throw new Error(`Lecture des livres : ${rep.status} ${await rep.text()}`);
const livres = await rep.json();
let envoyees = 0, ignorees = 0, manquantes = 0;
for (const l of livres) {
  if (l.image_url) { ignorees++; continue; }
  const fichier = `${dossier}/${l.id}.jpg`;
  if (!existsSync(fichier)) { manquantes++; console.warn("Pas de couverture pour", l.id); continue; }
  const chemin = `${DOSSIER}/${l.id}.jpg`;
  const envoi = await fetch(`${url}/storage/v1/object/${BUCKET}/${chemin}`, {
    method: "POST", headers: { ...entetes, "Content-Type": "image/jpeg", "x-upsert": "true" }, body: readFileSync(fichier),
  });
  if (!envoi.ok) throw new Error(`Envoi ${chemin} : ${envoi.status} ${await envoi.text()}`);
  const maj = await fetch(`${url}/rest/v1/livres_entrepot?id=eq.${l.id}&image_url=is.null&nom=like.${encodeURIComponent("[TEST]*")}`, {
    method: "PATCH", headers: { ...entetes, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ image_url: chemin }),
  });
  if (!maj.ok) throw new Error(`Mise à jour du livre ${l.id} : ${maj.status} ${await maj.text()}`);
  envoyees++;
}
console.log(`Livres [TEST] : ${livres.length} — couvertures envoyées : ${envoyees}, déjà illustrés : ${ignorees}, sans fichier : ${manquantes}`);
