// 40 livres de TEST de l'Entrepôt (titres fictifs, préfixe « [TEST] ») avec leur couverture.
//
// Modes :
//   node scripts/donnees-test/entrepot-40-livres.mjs                     -> PRÉPARATION (lecture seule) : cible, plan, contrôles
//   node scripts/donnees-test/entrepot-40-livres.mjs --exporter <dossier> -> écrit <dossier>/livres.json pour generer-couvertures.mjs
//   node scripts/donnees-test/entrepot-40-livres.mjs --appliquer --confirmer=<ref> --couvertures <dossier-jpg>
//        -> CRÉE les 40 livres, leur stock (mouvements d'ajustement, comme l'application) et leurs couvertures
//           (bucket « livres », entrepot/test/<id>.jpg). <ref> = premier mot de l'adresse Supabase (ex. abcd1234) :
//           confirmation explicite de la base visée.
//        Ajouter --reprendre après une interruption : complète les livres [TEST] du catalogue déjà créés
//        (stock jusqu'à la valeur prévue, couverture manquante) puis crée les suivants, sans doublon.
//   node scripts/donnees-test/entrepot-40-livres.mjs --verifier          -> contrôle (lecture seule) après création
//
// Variables : NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY (lues dans .env.local si absentes ; jamais affichées).
// Garde-fous : ne touche qu'aux livres « [TEST] » ; refuse s'il en existe déjà (aucun doublon) ;
// n'écrit rien sans --appliquer ET --confirmer égal à la base visée.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";

// Seuils de l'Entrepôt (lib/livres/entrepot-types.ts) : rupture <= 30, stock faible 31 à 70, normal > 70
const SEUIL_RUPTURE = 30, SEUIL_FAIBLE = 70;
const etat = (q) => (q <= SEUIL_RUPTURE ? "rupture" : q <= SEUIL_FAIBLE ? "faible" : "normal");

const TITRES = [
  "تفسير ميسر لسور الرحمة", "دروس في التجويد للمبتدئين", "الأربعون في آداب طالب العلم", "رياض الأذكار اليومية",
  "حصن الصباح والمساء", "فقه المعاملات المبسط", "أصول الفهم في مسائل العبادة", "تاريخ القوافل في بلاد شنقيط",
  "Chroniques imaginaires de Chinguetti", "ديوان نسيم الواحات", "البيان في فنون الكتابة", "قواعد العربية في عشرين درسا",
  "الإملاء الممتع للصغار", "Grammaire facile pour débutants", "Le français au quotidien — niveau 1", "Atlas des oasis imaginaires",
  "Sahara : carnets d'un voyageur", "الرياضيات الممتعة — المستوى الأول", "علوم الطبيعة في حديقتي", "Mathématiques en s'amusant — CM1",
  "Physique pour curieux", "Sciences de la terre et du ciel", "Premiers pas en informatique", "Python pour les jeunes codeurs",
  "Comptabilité de la petite boutique", "Notions d'économie familiale", "Cuisine des saveurs d'Adrar", "Petit guide de la santé à la maison",
  "مغامرات سندباد الصغير في الجزيرة", "Le Tour du monde de Lina", "حكايات جدتي تحت النخلة", "تعلم الحساب مع الأرنب",
  "Contes de la lune et du chameau", "Les animaux de l'oasis", "Mon imagier des couleurs", "Sami et le cerf-volant bleu",
  "Le Jardin des promesses", "Les Lanternes de Nouakchott", "رواية ظلال النخيل", "Le Dernier Caravanier",
];
// États répartis sur les 40 livres (motif R F N N F N R N F N) : 8 ruptures, 12 stocks faibles, 20 normaux,
// avec les valeurs limites 0, 1, 30 | 31, 70 | 71.
const STOCKS = { R: [0, 1, 30, 12, 5, 0, 20, 29], F: [31, 70, 45, 38, 52, 60, 33, 66, 41, 58, 49, 64], N: [71, 120, 95, 200, 150, 88, 310, 75, 140, 99, 180, 260, 72, 110, 135, 90, 400, 165, 80, 125] };
const MOTIF = "RFNNFNRNFN";
const PRIX = [150, 250, 300, 450, 600, 750, 900, 1200, 1500, 2000, 2500, 3200, 4500];
const curseurs = { R: 0, F: 0, N: 0 };
export const CATALOGUE = TITRES.map((t, i) => {
  const classe = MOTIF[i % MOTIF.length];
  return { position: i + 1, nom: `[TEST] ${t}`, type: ["petit", "moyen", "grand"][i % 3], prix: PRIX[(i * 5) % PRIX.length], stock: STOCKS[classe][curseurs[classe]++] };
});

const args = process.argv.slice(2);
const valeur = (nom) => { const i = args.indexOf(nom); if (i >= 0) return args[i + 1]; const a = args.find((x) => x.startsWith(nom + "=")); return a?.slice(nom.length + 1); };

// Contrôles du catalogue (hors base)
const compte = (f) => CATALOGUE.filter(f).length;
const controles = [
  ["40 livres", CATALOGUE.length === 40],
  ["titres uniques et préfixés [TEST]", new Set(CATALOGUE.map((l) => l.nom)).size === 40 && CATALOGUE.every((l) => l.nom.startsWith("[TEST] "))],
  ["types : 14 petits, 13 moyens, 13 grands", compte((l) => l.type === "petit") === 14 && compte((l) => l.type === "moyen") === 13 && compte((l) => l.type === "grand") === 13],
  ["états : 8 ruptures, 12 stocks faibles, 20 normaux", compte((l) => etat(l.stock) === "rupture") === 8 && compte((l) => etat(l.stock) === "faible") === 12 && compte((l) => etat(l.stock) === "normal") === 20],
  ["valeurs limites 0, 1, 30, 31, 70, 71", [0, 1, 30, 31, 70, 71].every((q) => CATALOGUE.some((l) => l.stock === q))],
];
if (controles.some(([, ok]) => !ok)) { console.error("Catalogue invalide :", controles.filter(([, ok]) => !ok).map(([n]) => n)); process.exit(1); }

if (args.includes("--exporter")) {
  const dossier = valeur("--exporter");
  mkdirSync(dossier, { recursive: true });
  writeFileSync(`${dossier}/livres.json`, JSON.stringify(CATALOGUE.map((l) => ({ id: l.position, nom: l.nom, type: l.type }))));
  console.log(`${dossier}/livres.json écrit (40 livres, id = position 1..40 pour les couvertures).`);
  process.exit(0);
}

// Connexion (lecture des variables sans les afficher)
const env = existsSync(".env.local") ? Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l))
  .map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^"|"$/g, "")]; })) : {};
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL, cle = process.env.SUPABASE_SECRET_KEY ?? env.SUPABASE_SECRET_KEY;
if (!url || !cle) { console.error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY sont requis."); process.exit(2); }
const hote = new URL(url).hostname, ref = hote.split(".")[0];
const H = { apikey: cle, Authorization: `Bearer ${cle}` };
const rest = async (chemin, init = {}) => {
  const r = await fetch(`${url}/rest/v1/${chemin}`, { ...init, headers: { ...H, "Content-Type": "application/json", ...init.headers } });
  if (!r.ok) throw new Error(`${init.method ?? "GET"} ${chemin.split("?")[0]} : HTTP ${r.status} ${await r.text()}`);
  const texte = await r.text(); // 201/204 « return=minimal » : corps vide
  return texte ? JSON.parse(texte) : null;
};
const existants = async () => rest(`livres_entrepot?select=id,nom,type,prix_vente,image_url,stock:stocks_entrepot(quantite)&nom=like.${encodeURIComponent("[TEST]*")}&order=id`);

console.log(`Base visée : ${hote}${["127.0.0.1", "localhost"].includes(hote) ? " (locale)" : " (DISTANTE)"}`);
for (const [n] of controles) console.log(`  catalogue OK : ${n}`);

if (args.includes("--verifier")) {
  const l = await existants();
  const parNom = new Map(l.map((x) => [x.nom, x]));
  const ok = [];
  const c = (n, v, d = "") => { ok.push(v); console.log(`${v ? "OK " : "KO "} ${n}${v ? "" : " " + d}`); };
  c("40 livres [TEST] du catalogue présents, sans doublon", CATALOGUE.every((x) => parNom.has(x.nom)) && l.filter((x) => CATALOGUE.some((y) => y.nom === x.nom)).length === 40);
  c("type, prix et stock conformes", CATALOGUE.every((x) => { const b = parNom.get(x.nom); return b && b.type === x.type && Number(b.prix_vente) === x.prix && (b.stock?.quantite ?? 0) === x.stock; }));
  const images = CATALOGUE.map((x) => parNom.get(x.nom)?.image_url);
  c("40 images distinctes enregistrées", images.every(Boolean) && new Set(images).size === 40);
  let accessibles = 0;
  for (const chemin of images.filter(Boolean)) {
    const r = await fetch(`${url}/storage/v1/object/public/livres/${chemin}`, { method: "HEAD" });
    if (r.ok && (r.headers.get("content-type") ?? "").startsWith("image/")) accessibles++;
  }
  c(`images accessibles (${accessibles}/40)`, accessibles === 40);
  process.exit(ok.every(Boolean) ? 0 : 1);
}

if (!args.includes("--appliquer")) {
  // PRÉPARATION : lecture seule
  const l = await existants();
  console.log(`\nLivres [TEST] déjà présents dans l'Entrepôt : ${l.length}${l.length ? " -> --appliquer sera refusé (pas de doublon)" : ""}`);
  console.log("\nPlan (rien n'est écrit dans ce mode) :");
  for (const x of CATALOGUE) console.log(`  ${String(x.position).padStart(2)}. ${x.nom} | ${x.type} | ${x.prix} | stock ${x.stock} (${etat(x.stock)})`);
  console.log(`\nPour créer : --appliquer --confirmer=${ref} --couvertures <dossier-jpg>`);
  process.exit(0);
}

// APPLICATION
if (valeur("--confirmer") !== ref) { console.error(`Refusé : ajoutez --confirmer=${ref} pour confirmer la base visée (${hote}).`); process.exit(1); }
const dossierJpg = valeur("--couvertures");
if (!dossierJpg || !CATALOGUE.every((x) => existsSync(`${dossierJpg}/${x.position}.jpg`))) { console.error("Refusé : --couvertures <dossier> doit contenir 1.jpg … 40.jpg."); process.exit(1); }
const deja = await existants();
const reprendre = args.includes("--reprendre");
if (deja.length && !reprendre) { console.error("Refusé : des livres [TEST] existent déjà dans l'Entrepôt (aucun doublon créé). Après une interruption : --reprendre."); process.exit(1); }
const inconnus = deja.filter((b) => !CATALOGUE.some((x) => x.nom === b.nom));
if (inconnus.length) { console.error(`Refusé : livres [TEST] hors catalogue présents (${inconnus.map((b) => "#" + b.id).join(", ")}) : rien n'est modifié.`); process.exit(1); }
const parNom = new Map(deja.map((b) => [b.nom, b]));

const crees = [];
try {
  for (const x of CATALOGUE) {
    const existant = parNom.get(x.nom);
    if (existant && existant.image_url && (existant.stock?.quantite ?? 0) === x.stock) { console.log(`  déjà complet ${x.position}/40 : #${existant.id}`); continue; }
    let livre = existant;
    if (!livre) {
      [livre] = await rest("livres_entrepot", { method: "POST", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ nom: x.nom, type: x.type, prix_vente: x.prix, edition: "Données de test" }) });
      crees.push({ ...x, id: livre.id });
    }
    const ecart = x.stock - (existant?.stock?.quantite ?? 0);
    if (ecart !== 0) await rest("mouvements_stock", { method: "POST", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ systeme: "entrepot", livre_id: livre.id, type_mouvement: "ajustement", quantite: ecart }) });
    if (existant?.image_url) { console.log(`  complété ${x.position}/40 : #${livre.id}`); continue; }
    const chemin = `entrepot/test/${livre.id}.jpg`;
    const envoi = await fetch(`${url}/storage/v1/object/livres/${chemin}`, { method: "POST", headers: { ...H, "Content-Type": "image/jpeg", "x-upsert": "true" }, body: readFileSync(`${dossierJpg}/${x.position}.jpg`) });
    if (!envoi.ok) throw new Error(`Envoi ${chemin} : HTTP ${envoi.status} ${await envoi.text()}`);
    await rest(`livres_entrepot?id=eq.${livre.id}&nom=like.${encodeURIComponent("[TEST]*")}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ image_url: chemin }) });
    console.log(`  créé ${x.position}/40 : #${livre.id} ${x.nom} (stock ${x.stock})`);
  }
} catch (e) {
  console.error(`\nArrêt : ${e.message}`);
  console.error(`Livres [TEST] créés avant l'erreur : ${crees.map((c) => "#" + c.id).join(", ") || "aucun"}`);
  process.exit(1);
}
console.log(`\n40 livres [TEST] créés avec leur couverture. Contrôle : --verifier`);
