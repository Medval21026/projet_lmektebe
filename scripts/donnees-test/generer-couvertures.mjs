// Génère des couvertures fictives ORIGINALES (dessins géométriques + titre, mention « Couverture de test »)
// pour les livres « [TEST] » de l'Entrepôt. Aucune image externe ni couverture réelle n'est utilisée.
// Usage : node scripts/donnees-test/generer-couvertures.mjs <dossier>
//   <dossier>/livres.json : [{ "id", "nom", "type" }, ...] des livres [TEST] du Supabase local, par exemple :
//   psql <db locale> -Atc "select json_agg(json_build_object('id',id,'nom',nom,'type',type) order by id) from livres_entrepot where nom like '[TEST]%'"
//   Produit <dossier>/jpg/<id>.jpg (600×800, rapport 3:4 des cartes), à envoyer avec envoyer-couvertures.mjs.
// Nécessite Microsoft Edge (rendu sans fenêtre).
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
const DIR = process.argv[2];
const livres = JSON.parse(readFileSync(`${DIR}/livres.json`, "utf8"));
mkdirSync(`${DIR}/jpg`, { recursive: true });

const ar = (s) => /[\u0600-\u06FF]/.test(s);
const titre = (n) => n.replace(/^\[TEST\]\s*/, "");
const has = (n, ...m) => m.some((x) => n.includes(x));

// ---- Catégorie de chaque titre ----
function categorie(n) {
  if (has(n, "الرياضيات", "الفيزياء", "علوم الطبيعة")) return "sciences";
  if (has(n, "تفسير", "التجويد", "تحفة الأطفال", "الشاطبية")) return "coran";
  if (has(n, "رياض", "الأربعون", "صحيح", "بلوغ", "عمدة", "الأدب المفرد", "حصن")) return "hadith";
  if (has(n, "فقه", "زاد المعاد", "إحياء", "أصول", "خليل", "الرسالة", "ابن عاشر", "الأخضري")) return "fiqh";
  if (has(n, "السيرة", "الرحيق", "نور اليقين", "قصص الأنبياء", "البداية", "ابن خلدون", "تاريخ", "Chinguetti", "Ouadane")) return "histoire";
  if (has(n, "ديوان", "المعلقات", "كليلة", "البيان")) return "poesie";
  if (has(n, "الآجرومية", "ألفية", "قطر", "ابن عقيل", "معجم", "لسان", "القاموس", "قواعد", "الإملاء", "النحو", "Larousse", "Bescherelle", "Grammaire", "français au")) return "langue";
  if (has(n, "أطلس", "Atlas", "Sahara", "Géographie")) return "geo";
  if (has(n, "الرياضيات", "الفيزياء", "علوم", "Mathématiques", "Physique", "Sciences", "calcul")) return "sciences";
  if (has(n, "informatique", "Python")) return "tech";
  if (has(n, "Comptabilité", "économie", "Droit")) return "pro";
  if (has(n, "santé", "Cuisine", "corps humain")) return "pratique";
  if (has(n, "سندباد", "Vingt mille", "Tour du monde")) return "aventure";
  if (has(n, "الأطفال", "جدتي", "التلوين", "الحساب", "Contes", "jungle", "Fables", "Alice", "Nicolas", "imagier", "Sami", "animaux", "histoires du soir")) return "jeunesse";
  return "roman";
}
const LIB = {
  coran: ["علوم القرآن", "Sciences coraniques"], hadith: ["الحديث الشريف", "Hadith"], fiqh: ["الفقه", "Jurisprudence"],
  histoire: ["التاريخ والسيرة", "Histoire"], poesie: ["الأدب العربي", "Littérature arabe"], langue: ["اللغة", "Langue"],
  geo: ["الجغرافيا", "Géographie"], sciences: ["العلوم", "Sciences"], tech: ["المعلوميات", "Informatique"], pro: ["الاقتصاد والقانون", "Économie & droit"],
  pratique: ["الحياة اليومية", "Vie pratique"], aventure: ["مغامرات", "Aventure"], jeunesse: ["للأطفال", "Jeunesse"], roman: ["رواية", "Roman"],
};
// Palettes [fond, fond2, accent, texte] — plusieurs par catégorie, choisies selon l'id
const PAL = {
  coran: [["#0d2b4e", "#14406e", "#d8b25a", "#f7efd8"], ["#123a3a", "#1b5555", "#e0c06e", "#f5f0e0"], ["#3a1c4a", "#55306b", "#e8c97a", "#f7f0ff"]],
  hadith: [["#11402c", "#1a5c3f", "#d9b65c", "#f8f1dc"], ["#0f3324", "#245c43", "#c9a34a", "#fbf5e4"], ["#2a4a1e", "#3d6a2c", "#e3c26c", "#f9f3df"], ["#1c3550", "#2b4f75", "#e2c27a", "#f6f1e3"], ["#4a2c1a", "#6d4327", "#e9c98a", "#fbf3e4"], ["#2f3b45", "#44535f", "#d8bb79", "#f5f2ea"], ["#0f4a4a", "#176b6b", "#f0cf7a", "#f3faf6"]],
  fiqh: [["#5a1626", "#7a2236", "#dcb867", "#fbf1e1"], ["#3e1f3a", "#5b2d55", "#d6b46a", "#f8efe4"], ["#24364f", "#33507a", "#e4c47e", "#f4efe2"], ["#4d3b16", "#6e5623", "#efd28f", "#fbf5e6"]],
  histoire: [["#7a4a1f", "#a0662d", "#f2d49a", "#fff6e6"], ["#4b3621", "#6f5131", "#e8c78c", "#fdf5e6"]],
  poesie: [["#2b1d5c", "#43308a", "#e6c46f", "#f6f0ff"], ["#1d2a5c", "#2f4290", "#f0c879", "#eef3ff"]],
  langue: [["#0f5257", "#167077", "#f6c85f", "#f2fbfb"], ["#1d4e6e", "#2a6d96", "#ffd27a", "#f1f8fd"], ["#5b3a8c", "#7653b0", "#ffd58a", "#f7f2ff"]],
  geo: [["#c9772c", "#e39a4e", "#2d4f6c", "#fffaf2"], ["#2d6a8a", "#3f8fb5", "#f2d28c", "#f4fbff"]],
  sciences: [["#1f6fb2", "#2f8fdc", "#ffd23f", "#ffffff"], ["#0e7c66", "#16a085", "#ffe066", "#ffffff"], ["#c0392b", "#e05a47", "#ffe7a3", "#ffffff"], ["#6c3fb5", "#8a5ad6", "#ffd166", "#ffffff"]],
  tech: [["#101826", "#1c2a40", "#38d39f", "#e9f1ff"], ["#18122b", "#2b2152", "#5bc0eb", "#f0f4ff"]],
  pro: [["#1e2b3a", "#2f4357", "#c8a24a", "#f4f6f8"], ["#2c3e2f", "#40594a", "#d0b06a", "#f3f6f2"]],
  pratique: [["#d35400", "#e67e22", "#fff1c1", "#ffffff"], ["#2e8b57", "#3cb371", "#fff3b0", "#ffffff"]],
  aventure: [["#0b3d5c", "#145f8c", "#ffcf70", "#f2fbff"], ["#08324a", "#0f5c7a", "#ffb347", "#f2fbff"]],
  jeunesse: [["#ff8a3d", "#ffb35c", "#3b82f6", "#ffffff"], ["#3fb68b", "#71d1a8", "#ff6b6b", "#ffffff"], ["#5b8def", "#8bb0ff", "#ffd23f", "#ffffff"], ["#e8577e", "#f58aa6", "#ffe066", "#ffffff"], ["#8e5bd9", "#b28af0", "#ffd166", "#ffffff"]],
  roman: [["#f1e9da", "#e5d8c0", "#8b2e2e", "#2b211a"], ["#1f3b4d", "#2c5470", "#e8c07d", "#f6f1e7"], ["#3b2f2f", "#5a4646", "#d9a441", "#f5ede0"], ["#e9efe6", "#d5e0cf", "#2f5d50", "#1d2b25"], ["#6b1f1f", "#8c2b2b", "#f0d9a8", "#fbf3e6"], ["#22304a", "#334a70", "#f2b880", "#f4f1ea"]],
};

// ---- Motifs SVG (originaux, géométriques) ----
const etoile8 = (cx, cy, r, c, o = 1) => { let p = ""; for (let i = 0; i < 16; i++) { const a = (Math.PI / 8) * i - Math.PI / 2, rr = i % 2 ? r * 0.62 : r; p += `${cx + rr * Math.cos(a)},${cy + rr * Math.sin(a)} `; } return `<polygon points="${p}" fill="none" stroke="${c}" stroke-width="2.2" opacity="${o}"/>`; };
const motifs = {
  islamique: (P, id) => { const v = id % 4, pas = [90, 70, 110, 90][v]; let s = ""; for (let y = -40; y < 860; y += pas) for (let x = Math.round(y / pas) % 2 ? -pas / 2 : 0; x < 660; x += pas) s += etoile8(x, y, pas * 0.38, P[2], 0.16);
    if (v === 1) return s + `<rect x="34" y="34" width="532" height="732" rx="8" fill="none" stroke="${P[2]}" stroke-width="3"/>` + [150, 300, 450].map((x, i) => etoile8(x, 210, i === 1 ? 62 : 38, P[2], 0.95)).join("") + `<path d="M80 320 H520" stroke="${P[2]}" stroke-width="2"/>`;
    if (v === 2) return s + `<circle cx="300" cy="230" r="150" fill="${P[1]}" stroke="${P[2]}" stroke-width="4"/>` + etoile8(300, 230, 120, P[2], 0.95) + etoile8(300, 230, 80, P[2], 0.7) + etoile8(300, 230, 40, P[2], 0.9);
    if (v === 3) return s + `<path d="M300 70 L530 230 L300 390 L70 230Z" fill="${P[1]}" stroke="${P[2]}" stroke-width="4"/>` + etoile8(300, 230, 90, P[2], 0.95) + `<circle cx="300" cy="230" r="22" fill="${P[2]}"/>`; return s + `<rect x="34" y="34" width="532" height="732" rx="8" fill="none" stroke="${P[2]}" stroke-width="3"/><rect x="46" y="46" width="508" height="708" rx="4" fill="none" stroke="${P[2]}" stroke-width="1.2" opacity=".7"/>` + etoile8(300, 200, 70, P[2], 0.95) + etoile8(300, 200, 48, P[2], 0.7) + `<circle cx="300" cy="200" r="14" fill="${P[2]}"/>`; },
  arche: (P) => `<path d="M140 760 V330 Q140 160 300 110 Q460 160 460 330 V760" fill="${P[1]}" stroke="${P[2]}" stroke-width="4"/><path d="M175 760 V345 Q175 200 300 158 Q425 200 425 345 V760" fill="none" stroke="${P[2]}" stroke-width="1.5" opacity=".7"/>` + etoile8(300, 255, 40, P[2], 0.9),
  cadre: (P) => `<rect x="40" y="40" width="520" height="720" fill="none" stroke="${P[2]}" stroke-width="10"/><rect x="62" y="62" width="476" height="676" fill="none" stroke="${P[2]}" stroke-width="2"/>` + [[62, 62], [538, 62], [62, 738], [538, 738]].map(([x, y]) => `<rect x="${x - 14}" y="${y - 14}" width="28" height="28" transform="rotate(45 ${x} ${y})" fill="${P[2]}"/>`).join("") + `<path d="M210 210 h180 M240 228 h120" stroke="${P[2]}" stroke-width="3"/>`,
  dunes: (P) => `<circle cx="430" cy="190" r="70" fill="${P[2]}" opacity=".85"/><path d="M0 560 Q150 470 300 540 T600 510 V800 H0Z" fill="${P[1]}"/><path d="M0 640 Q180 560 360 630 T600 610 V800 H0Z" fill="${P[0]}" opacity=".9"/><path d="M0 720 Q200 660 400 710 T600 700 V800 H0Z" fill="#000" opacity=".15"/>`,
  minaret: (P) => `<circle cx="300" cy="260" r="150" fill="${P[2]}" opacity=".22"/><path d="M280 470 V250 l20 -40 l20 40 V470Z M262 300 h76 v14 h-76z" fill="${P[2]}"/><path d="M120 470 Q120 360 220 340 Q320 360 320 470Z M330 470 Q330 390 410 375 Q490 390 490 470Z" fill="${P[2]}" opacity=".75"/><rect x="80" y="468" width="440" height="6" fill="${P[2]}"/>`,
  calligraphie: (P) => [0, 1, 2, 3, 4].map((i) => `<path d="M${60 + i * 8} ${150 + i * 46} C 200 ${80 + i * 40}, 380 ${260 + i * 30}, ${540 - i * 6} ${130 + i * 50}" fill="none" stroke="${P[2]}" stroke-width="${6 - i}" opacity="${0.9 - i * 0.15}" stroke-linecap="round"/>`).join("") + `<circle cx="470" cy="120" r="10" fill="${P[2]}"/><circle cx="140" cy="390" r="7" fill="${P[2]}"/>`,
  lettres: (P, id, T) => { const L = ar(T) ? ["ا", "ب", "ج", "د", "ع", "ن", "ق", "م"] : ["A", "b", "é", "Ç", "g", "R", "m", "ê"]; let s = ""; for (let i = 0; i < 14; i++) { const x = 60 + ((i * 137 + id * 29) % 480), y = 90 + ((i * 89 + id * 41) % 330); s += `<text x="${x}" y="${y}" font-family="Sakkal Majalla, Georgia" font-weight="700" font-size="${44 + ((i * 23) % 60)}" fill="${i % 3 ? P[3] : P[2]}" opacity="${i % 3 ? 0.18 : 0.75}">${L[(i + id) % L.length]}</text>`; } return s; },
  globe: (P) => `<circle cx="300" cy="250" r="150" fill="${P[1]}" stroke="${P[2]}" stroke-width="5"/><ellipse cx="300" cy="250" rx="60" ry="150" fill="none" stroke="${P[2]}" stroke-width="2.5"/><ellipse cx="300" cy="250" rx="115" ry="150" fill="none" stroke="${P[2]}" stroke-width="1.5" opacity=".7"/><path d="M150 250 H450 M168 180 H432 M168 320 H432" stroke="${P[2]}" stroke-width="2"/><path d="M240 150 q40 30 20 70 q-30 20 -10 60 q30 10 20 50" fill="none" stroke="${P[3]}" stroke-width="7" stroke-linecap="round" opacity=".8"/>`,
  science: (P, id, T) => { const f = has(T, "Math", "calcul", "الرياضيات") ? 0 : has(T, "Physique", "الفيزياء") ? 1 : 2; const fig = f === 0 ? `<text x="300" y="300" text-anchor="middle" font-family="Cambria Math, Georgia" font-size="96" font-style="italic" fill="${P[3]}">∫ x² dx</text><path d="M90 410 Q200 180 300 330 T520 170" fill="none" stroke="${P[2]}" stroke-width="6"/>` : f === 1 ? `<circle cx="300" cy="260" r="26" fill="${P[2]}"/>${[0, 60, 120].map((a) => `<ellipse cx="300" cy="260" rx="150" ry="52" transform="rotate(${a} 300 260)" fill="none" stroke="${P[3]}" stroke-width="5"/>`).join("")}` : `<path d="M250 130 h100 M270 130 v120 l-90 170 q-10 30 20 30 h200 q30 0 20 -30 l-90 -170 v-120" fill="${P[1]}" stroke="${P[3]}" stroke-width="6"/><path d="M215 390 h170 l25 50 h-220z" fill="${P[2]}"/><circle cx="290" cy="360" r="10" fill="${P[3]}"/><circle cx="320" cy="335" r="7" fill="${P[3]}"/>`; let g = ""; for (let x = 0; x <= 600; x += 40) g += `<path d="M${x} 0 V800" stroke="${P[3]}" opacity=".07"/>`; for (let y = 0; y <= 800; y += 40) g += `<path d="M0 ${y} H600" stroke="${P[3]}" opacity=".07"/>`; return g + fig; },
  code: (P) => `<rect x="70" y="110" width="460" height="300" rx="16" fill="${P[1]}" stroke="${P[2]}" stroke-width="3"/><circle cx="100" cy="138" r="7" fill="#ff5f57"/><circle cx="122" cy="138" r="7" fill="#febc2e"/><circle cx="144" cy="138" r="7" fill="#28c840"/>` + [["def", 0.9, 90], ["  for i in", 0.7, 160], ["    print(", 0.6, 200], ["  return", 0.7, 130], ["</>", 1, 60]].map(([t, o, w], i) => `<text x="100" y="${195 + i * 44}" font-family="Consolas, monospace" font-size="28" fill="${i % 2 ? P[3] : P[2]}" opacity="${o}">${t}</text>`).join(""),
  graphique: (P) => `<path d="M90 420 H520 M90 420 V120" stroke="${P[3]}" stroke-width="3"/>` + [140, 210, 180, 280, 250].map((h, i) => `<rect x="${120 + i * 78}" y="${420 - h}" width="48" height="${h}" rx="4" fill="${i === 3 ? P[2] : P[3]}" opacity="${i === 3 ? 1 : 0.35}"/>`).join("") + `<path d="M144 300 L222 230 L300 260 L378 150 L456 180" fill="none" stroke="${P[2]}" stroke-width="5"/>`,
  maison: (P, id, T) => T.includes("Cuisine") ? `<circle cx="300" cy="280" r="150" fill="${P[2]}" opacity=".9"/><circle cx="300" cy="280" r="110" fill="none" stroke="${P[0]}" stroke-width="4"/><path d="M230 280 q70 -80 140 0 q-70 60 -140 0z" fill="${P[0]}" opacity=".7"/><path d="M200 120 q20 -40 0 -70 M300 110 q20 -40 0 -70 M400 120 q20 -40 0 -70" stroke="${P[3]}" stroke-width="6" fill="none" stroke-linecap="round"/>` : `<path d="M300 420 C 120 300, 150 140, 300 210 C 450 140, 480 300, 300 420Z" fill="${P[2]}"/><path d="M175 280 h70 l25 -50 l35 100 l25 -50 h95" fill="none" stroke="${P[0]}" stroke-width="7" stroke-linejoin="round"/>`,
  vagues: (P) => `<circle cx="450" cy="170" r="60" fill="${P[2]}"/>` + [0, 1, 2, 3].map((i) => `<path d="M0 ${430 + i * 60} q75 -40 150 0 t150 0 t150 0 t150 0 V800 H0Z" fill="${P[i % 2 ? 1 : 0]}" opacity="${0.6 + i * 0.1}"/>`).join("") + `<path d="M190 430 h200 l-35 45 h-130z" fill="${P[3]}"/><path d="M290 430 V270 l85 140 h-85" fill="${P[2]}"/><path d="M285 300 l-70 110 h70" fill="${P[3]}" opacity=".85"/>`,
  enfants: (P, id) => { const v = id % 4; let s = `<circle cx="${v % 2 ? 470 : 130}" cy="130" r="62" fill="${P[2]}"/>`; s += `<path d="M0 600 Q150 520 300 590 T600 570 V800 H0Z" fill="#fff" opacity=".35"/>`; for (let i = 0; i < 7; i++) s += `<circle cx="${(i * 97 + id * 31) % 600}" cy="${200 + ((i * 61 + id * 17) % 220)}" r="${10 + ((i * 7) % 16)}" fill="#fff" opacity=".35"/>`;
    const animal = v === 0 ? `<ellipse cx="300" cy="360" rx="95" ry="80" fill="#fff"/><ellipse cx="262" cy="230" rx="22" ry="70" fill="#fff"/><ellipse cx="338" cy="230" rx="22" ry="70" fill="#fff"/><circle cx="272" cy="345" r="9" fill="#333"/><circle cx="328" cy="345" r="9" fill="#333"/><ellipse cx="300" cy="375" rx="12" ry="8" fill="${P[2]}"/>`
      : v === 1 ? `<path d="M300 220 l40 85 l93 10 l-70 62 l20 92 l-83 -47 l-83 47 l20 -92 l-70 -62 l93 -10z" fill="${P[2]}" stroke="#fff" stroke-width="6"/>`
      : v === 2 ? `<rect x="190" y="260" width="220" height="160" rx="10" fill="#fff"/><path d="M170 270 L300 170 L430 270Z" fill="${P[2]}"/><rect x="275" y="330" width="50" height="90" rx="6" fill="${P[0]}"/><rect x="215" y="295" width="40" height="40" rx="4" fill="${P[1]}"/>`
      : `<circle cx="300" cy="330" r="100" fill="#fff"/><circle cx="265" cy="315" r="12" fill="#333"/><circle cx="335" cy="315" r="12" fill="#333"/><path d="M255 360 q45 40 90 0" stroke="#333" stroke-width="7" fill="none" stroke-linecap="round"/><circle cx="240" cy="355" r="12" fill="${P[2]}" opacity=".6"/><circle cx="360" cy="355" r="12" fill="${P[2]}" opacity=".6"/>`;
    return s + animal; },
  roman: (P, id) => { const v = id % 4; return v === 0 ? `<path d="M300 120 C 360 200, 360 300, 300 380 C 240 300, 240 200, 300 120Z" fill="none" stroke="${P[2]}" stroke-width="3"/><circle cx="300" cy="250" r="6" fill="${P[2]}"/><path d="M120 440 H480" stroke="${P[2]}" stroke-width="2"/>`
    : v === 1 ? `<circle cx="300" cy="250" r="140" fill="${P[2]}" opacity=".9"/><path d="M160 330 h280" stroke="${P[0]}" stroke-width="14"/><path d="M190 300 h220" stroke="${P[0]}" stroke-width="8"/>`
    : v === 2 ? [0, 1, 2, 3, 4, 5].map((i) => `<rect x="${110 + i * 65}" y="${150 + (i % 3) * 40}" width="38" height="${260 - (i % 3) * 40}" fill="${P[2]}" opacity="${0.35 + i * 0.1}"/>`).join("")
    : `<path d="M80 140 L520 140 M80 160 L520 160" stroke="${P[2]}" stroke-width="2"/><path d="M300 200 l26 60 l64 6 l-48 42 l14 62 l-56 -32 l-56 32 l14 -62 l-48 -42 l64 -6z" fill="none" stroke="${P[2]}" stroke-width="3"/><path d="M80 420 L520 420 M80 440 L520 440" stroke="${P[2]}" stroke-width="2"/>`; },
};
const MOTIF = { coran: ["arche", "islamique"], hadith: ["islamique"], fiqh: ["cadre", "islamique"], histoire: ["minaret", "dunes"], poesie: ["calligraphie"], langue: ["lettres"], geo: ["globe", "dunes"], sciences: ["science"], tech: ["code"], pro: ["graphique"], pratique: ["maison"], aventure: ["vagues"], jeunesse: ["enfants"], roman: ["roman"] };

function html(l) {
  const T = titre(l.nom), c = categorie(T), isAr = ar(T);
  const pals = PAL[c], P = pals[l.id % pals.length], ms = MOTIF[c], m = has(T, "Sahara", "désert") ? "dunes" : has(T, "Atlas", "أطلس") ? "globe" : ms[l.id % ms.length];
  const motif = motifs[m](P, l.id, T);
  const police = isAr ? "'Sakkal Majalla','Traditional Arabic','Segoe UI',sans-serif" : c === "jeunesse" ? "'Segoe UI','Arial Rounded MT Bold',sans-serif" : c === "roman" || c === "poesie" ? "Georgia,'Times New Roman',serif" : "'Segoe UI',sans-serif";
  const taille = T.length > 34 ? (isAr ? 54 : 40) : T.length > 20 ? (isAr ? 64 : 48) : (isAr ? 78 : 58);
  const fond = c === "roman" && P[0].startsWith("#e") || P[0].startsWith("#f") ? P[0] : `linear-gradient(160deg, ${P[1]}, ${P[0]})`;
  const [labAr, labFr] = LIB[c];
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  *{margin:0;box-sizing:border-box} html,body{width:600px;height:800px;overflow:hidden}
  body{background:${fond};position:relative;font-family:${police};color:${P[3]}}
  svg{position:absolute;inset:0}
  .t{position:absolute;left:70px;right:70px;top:500px;bottom:110px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:14px}
  h1{font-size:${taille}px;line-height:1.15;font-weight:700;text-wrap:balance;text-shadow:0 2px 10px rgba(0,0,0,.18)}
  .k{font:600 17px 'Segoe UI',sans-serif;letter-spacing:.14em;text-transform:uppercase;color:${P[2]};}
  .bas{position:absolute;left:0;right:0;bottom:44px;text-align:center;font:600 14px 'Segoe UI',sans-serif;letter-spacing:.2em;opacity:.75}
  .bas span{display:inline-block;padding:6px 16px;border-top:1.5px solid ${P[2]}}
  </style></head><body><svg width="600" height="800" viewBox="0 0 600 800">${motif}</svg>
  <div class="t"><div class="k">${isAr ? labAr : labFr}</div><h1 dir="${isAr ? "rtl" : "ltr"}">${T.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</h1></div>
  <div class="bas"><span>${isAr ? "غلاف تجريبي" : "COUVERTURE DE TEST"}</span></div></body></html>`;
}

const PORT = 9491, EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
rmSync(`${DIR}/profil`, { recursive: true, force: true }); mkdirSync(`${DIR}/profil`, { recursive: true });
const edge = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${PORT}`, "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${DIR}/profil`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws; for (let i = 0; i < 80 && !ws; i++) { try { ws = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === "page")?.webSocketDebuggerUrl; } catch {} if (!ws) await sleep(250); }
const sock = new WebSocket(ws); await new Promise((r) => sock.onopen = r);
let id = 0; const att = new Map(); sock.onmessage = (m) => { const d = JSON.parse(m.data); att.get(d.id)?.(d); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; att.set(i, r); sock.send(JSON.stringify({ id: i, method, params })); });
await send("Emulation.setDeviceMetricsOverride", { width: 600, height: 800, deviceScaleFactor: 1, mobile: false });
const { result: { frameId } } = await send("Page.getFrameTree").then((r) => ({ result: { frameId: r.result.frameTree.frame.id } }));
const recap = [];
for (const l of livres) {
  await send("Page.setDocumentContent", { frameId, html: html(l) });
  await send("Runtime.evaluate", { expression: "document.fonts.ready.then(()=>1)", awaitPromise: true });
  await sleep(60);
  const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 86, clip: { x: 0, y: 0, width: 600, height: 800, scale: 1 } });
  writeFileSync(`${DIR}/jpg/${l.id}.jpg`, Buffer.from(r.result.data, "base64"));
  recap.push(`${l.id}\t${categorie(titre(l.nom))}`);
}
writeFileSync(`${DIR}/categories.tsv`, recap.join("\n"));
console.log("couvertures :", livres.length);
sock.close(); edge.kill(); process.exit(0);
