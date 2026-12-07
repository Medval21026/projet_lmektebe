/*
 * PDF d'une vente par groupe, généré dans le navigateur, sans dépendance.
 *
 * Chaque page A4 est dessinée sur un canvas : le navigateur gère correctement
 * l'arabe (liaison des lettres, sens RTL) et les textes mixtes, ce que les
 * bibliothèques PDF courantes font mal. Les pages sont ensuite assemblées en
 * un PDF A4 (une image JPEG haute résolution par page), adapté à l'impression.
 */

import type { VenteGroupeEnregistree } from "@/lib/livres/vente-groupe-types";
import { dessinerLogo, OR_LOGO, VERT_LOGO } from "@/lib/marque/logo";

export type LibellesPdf = {
  marque: string;
  /** Seconde ligne sous le nom (null : aucune) */
  marqueSecondaire: string | null;
  titre: string;
  date: string;
  client: string;
  telephone: string;
  numero: string;
  livre: string;
  quantite: string;
  prixUnitaire: string;
  total: string;
  totalGeneral: string;
  merci: string;
  page: (n: number, total: number) => string;
};

type Options = {
  vente: VenteGroupeEnregistree;
  libelles: LibellesPdf;
  rtl: boolean;
  /** Mise en forme des montants (MRU) et des quantités */
  montant: (n: number) => string;
  nombre: (n: number) => string;
  dateTexte: string;
};

// A4 en points PDF ; rendu à ~180 dpi (net à l'impression)
const A4_L = 595.28, A4_H = 841.89;
const ECHELLE = 2.5;
const L = Math.round(A4_L * ECHELLE), H = Math.round(A4_H * ECHELLE);
const MARGE = 40 * ECHELLE;
const VERT = VERT_LOGO, OR = OR_LOGO, VERT_CLAIR = "#e8f5ee", GRIS = "#5b6675", TRAIT = "#d5dbe3", ENCRE = "#1b2430";

const pt = (n: number) => n * ECHELLE;

/** Sens d'un texte d'après sa première lettre « forte » (arabe -> rtl), pour bien placer la ponctuation. */
const sensTexte = (texte: string, defaut: "rtl" | "ltr"): "rtl" | "ltr" => {
  const m = texte.match(/[A-Za-z\u00C0-\u024F]|[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/);
  return m ? (/[A-Za-z\u00C0-\u024F]/.test(m[0]) ? "ltr" : "rtl") : defaut;
};

function police(): string {
  if (typeof document === "undefined") return "sans-serif";
  return getComputedStyle(document.body).fontFamily || "sans-serif";
}

/** Coupe un texte en lignes d'au plus `largeur` pixels (mots, puis caractères si un mot est trop long). */
function couper(ctx: CanvasRenderingContext2D, texte: string, largeur: number, maxLignes = 3): string[] {
  const lignes: string[] = [];
  let courante = "";
  for (const mot of texte.split(/\s+/).filter(Boolean)) {
    const essai = courante ? `${courante} ${mot}` : mot;
    if (ctx.measureText(essai).width <= largeur) { courante = essai; continue; }
    if (courante) lignes.push(courante);
    courante = mot;
    while (ctx.measureText(courante).width > largeur && courante.length > 1) {
      let i = courante.length - 1;
      while (i > 1 && ctx.measureText(courante.slice(0, i)).width > largeur) i--;
      lignes.push(courante.slice(0, i));
      courante = courante.slice(i);
    }
  }
  if (courante) lignes.push(courante);
  if (lignes.length > maxLignes) {
    const gardees = lignes.slice(0, maxLignes);
    gardees[maxLignes - 1] = `${gardees[maxLignes - 1].slice(0, -1)}…`;
    return gardees;
  }
  return lignes.length ? lignes : [""];
}

/** Dessine toutes les pages ; retourne les canvas. */
function dessiner({ vente, libelles, rtl, montant, nombre, dateTexte }: Options): HTMLCanvasElement[] {
  const famille = police();
  const pages: HTMLCanvasElement[] = [];
  let ctx!: CanvasRenderingContext2D;
  let y = 0;

  // Coordonnées « logiques » : x mesuré depuis le début de ligne (droite en arabe, gauche en français)
  const X = (x: number) => (rtl ? L - x : x);
  // L'alignement suit la mise en page (début = droite en arabe) ; le sens du texte suit sa langue
  // (sens: "auto") ou est forcé (sens: "ltr" pour un téléphone).
  const ecrire = (texte: string, x: number, yy: number, opts: { taille: number; gras?: boolean; couleur?: string; align?: "debut" | "fin" | "centre"; sens?: "auto" | "ltr" | "rtl" }) => {
    ctx.font = `${opts.gras ? "700" : "400"} ${pt(opts.taille)}px ${famille}`;
    ctx.fillStyle = opts.couleur ?? ENCRE;
    const parDefaut = rtl ? "rtl" : "ltr";
    ctx.direction = opts.sens === "auto" ? sensTexte(texte, parDefaut) : opts.sens ?? parDefaut;
    ctx.textAlign = opts.align === "centre" ? "center" : opts.align === "fin" ? (rtl ? "left" : "right") : (rtl ? "right" : "left");
    ctx.fillText(texte, X(x), yy);
  };
  const rect = (x: number, yy: number, l: number, h: number, couleur: string) => {
    ctx.fillStyle = couleur;
    ctx.fillRect(rtl ? L - x - l : x, yy, l, h);
  };
  const trait = (x1: number, x2: number, yy: number, couleur = TRAIT, epaisseur = 1) => {
    ctx.strokeStyle = couleur; ctx.lineWidth = pt(epaisseur);
    ctx.beginPath(); ctx.moveTo(X(x1), yy); ctx.lineTo(X(x2), yy); ctx.stroke();
  };

  // Colonnes du tableau (largeurs en px) : N° | Livre | Qté | Prix unitaire | Total
  const utile = L - 2 * MARGE;
  const cols = { num: pt(30), qte: pt(60), pu: pt(105), tot: pt(115) };
  const livreL = utile - cols.num - cols.qte - cols.pu - cols.tot;
  const xNum = MARGE, xLivre = xNum + cols.num, xQte = xLivre + livreL, xPu = xQte + cols.qte, xTot = xPu + cols.pu, xFin = MARGE + utile;
  const pad = pt(8);

  const enTeteTableau = () => {
    rect(MARGE, y, utile, pt(26), VERT);
    const yy = y + pt(17.5);
    ecrire(libelles.numero, xNum + pad, yy, { taille: 9.5, gras: true, couleur: "#fff" });
    ecrire(libelles.livre, xLivre + pad, yy, { taille: 9.5, gras: true, couleur: "#fff" });
    ecrire(libelles.quantite, xPu - pad, yy, { taille: 9.5, gras: true, couleur: "#fff", align: "fin" });
    ecrire(libelles.prixUnitaire, xTot - pad, yy, { taille: 9.5, gras: true, couleur: "#fff", align: "fin" });
    ecrire(libelles.total, xFin - pad, yy, { taille: 9.5, gras: true, couleur: "#fff", align: "fin" });
    y += pt(26);
  };

  const nouvellePage = (premiere: boolean) => {
    const canvas = document.createElement("canvas");
    canvas.width = L; canvas.height = H;
    ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, L, H);
    ctx.textBaseline = "alphabetic";
    pages.push(canvas);

    // Bandeau aux couleurs du logo : liseré vert et doré, logo, nom, titre
    rect(0, 0, L, pt(6), VERT);
    rect(0, pt(6), L, pt(2), OR);
    y = MARGE + pt(4);
    const tailleLogo = pt(46);
    dessinerLogo(ctx, rtl ? L - MARGE - tailleLogo : MARGE, y - pt(4), tailleLogo);
    const xNom = MARGE + tailleLogo + pt(12);
    const yNom = libelles.marqueSecondaire ? y + pt(20) : y + pt(28);
    ecrire(libelles.marque, xNom, yNom, { taille: 20, gras: true, couleur: VERT, sens: "auto" });
    if (libelles.marqueSecondaire) ecrire(libelles.marqueSecondaire, xNom, y + pt(38), { taille: 11, couleur: GRIS, sens: "auto" });
    ecrire(libelles.titre, xFin, y + pt(28), { taille: 16, gras: true, align: "fin" });
    y += pt(54);
    trait(MARGE, xFin, y, OR, 1.2);
    y += pt(18);

    if (premiere) {
      // Bloc d'informations : date, client, téléphone
      const infos: [string, string, "auto" | "ltr"][] = [[libelles.date, dateTexte, "auto"], [libelles.client, vente.nomClient, "auto"]];
      if (vente.telephone) infos.push([libelles.telephone, vente.telephone, "ltr"]);
      const hauteur = pt(14) + infos.length * pt(19);
      rect(MARGE, y, utile, hauteur, "#f6f8fa");
      let yi = y + pt(22);
      for (const [cle, valeur, sens] of infos) {
        ecrire(cle, MARGE + pt(14), yi, { taille: 10, couleur: GRIS });
        ecrire(valeur, MARGE + pt(110), yi, { taille: 11, gras: cle === libelles.client, sens });
        yi += pt(19);
      }
      y += hauteur + pt(20);
    }
    enTeteTableau();
  };

  const basDePage = H - MARGE - pt(40);
  nouvellePage(true);

  vente.lignes.forEach((ligne, i) => {
    ctx.font = `400 ${pt(10.5)}px ${famille}`;
    const nomLignes = couper(ctx, ligne.nom, livreL - 2 * pad);
    const hauteur = Math.max(pt(26), nomLignes.length * pt(14) + pt(12));
    if (y + hauteur > basDePage) nouvellePage(false);
    if (i % 2 === 1) rect(MARGE, y, utile, hauteur, "#fafbfc");
    const yTexte = y + pt(17);
    ecrire(nombre(i + 1), xNum + pad, yTexte, { taille: 10, couleur: GRIS });
    const sensNom = sensTexte(ligne.nom, rtl ? "rtl" : "ltr"); // même sens pour toutes les lignes du titre
    nomLignes.forEach((t, k) => ecrire(t, xLivre + pad, yTexte + k * pt(14), { taille: 10.5, sens: sensNom }));
    ecrire(nombre(ligne.quantite), xPu - pad, yTexte, { taille: 10.5, align: "fin" });
    ecrire(montant(ligne.prixUnitaire), xTot - pad, yTexte, { taille: 10.5, align: "fin" });
    ecrire(montant(ligne.total), xFin - pad, yTexte, { taille: 10.5, gras: true, align: "fin" });
    y += hauteur;
    trait(MARGE, xFin, y);
  });

  // Total général (sur la page courante, ou une nouvelle si la place manque)
  if (y + pt(60) > basDePage) nouvellePage(false);
  y += pt(14);
  const largeurTotal = pt(240);
  rect(xFin - largeurTotal, y, largeurTotal, pt(36), VERT_CLAIR);
  ecrire(libelles.totalGeneral, xFin - largeurTotal + pt(12), y + pt(23), { taille: 11, gras: true, couleur: VERT });
  ecrire(montant(vente.total), xFin - pt(12), y + pt(23.5), { taille: 14, gras: true, couleur: VERT, align: "fin" });

  // Pied de page : remerciement et numéro de page
  pages.forEach((canvas, n) => {
    ctx = canvas.getContext("2d")!;
    trait(MARGE, xFin, H - MARGE - pt(16));
    ecrire(libelles.merci, MARGE, H - MARGE, { taille: 9, couleur: GRIS });
    ecrire(libelles.page(n + 1, pages.length), xFin, H - MARGE, { taille: 9, couleur: GRIS, align: "fin" });
  });
  return pages;
}

const base64EnOctets = (dataUrl: string) => {
  const binaire = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return octets;
};

/** Assemble un PDF 1.4 minimal : une image JPEG pleine page par page A4. */
function assemblerPdf(jpegs: Uint8Array[], titre: string): Blob {
  const enc = new TextEncoder();
  const morceaux: Uint8Array[] = [];
  const offsets: number[] = [];
  let taille = 0;
  const ajouter = (m: Uint8Array | string) => { const b = typeof m === "string" ? enc.encode(m) : m; morceaux.push(b); taille += b.length; };
  const objet = (n: number, contenu: (string | Uint8Array)[]) => { offsets[n] = taille; ajouter(`${n} 0 obj\n`); contenu.forEach(ajouter); ajouter("\nendobj\n"); };

  const nbPages = jpegs.length;
  // 1 catalogue, 2 pages, 3 infos, puis par page : page, contenu, image
  const numPage = (i: number) => 4 + i * 3;
  ajouter("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  objet(1, ["<< /Type /Catalog /Pages 2 0 R >>"]);
  objet(2, [`<< /Type /Pages /Count ${nbPages} /Kids [${jpegs.map((_, i) => `${numPage(i)} 0 R`).join(" ")}] >>`]);
  const titreAscii = titre.replace(/[^\x20-\x7e]/g, "").replace(/[()\\]/g, "");
  objet(3, [`<< /Title (${titreAscii}) /Producer (Dar Al-Tayseer) >>`]);
  jpegs.forEach((jpeg, i) => {
    const p = numPage(i);
    const flux = `q ${A4_L} 0 0 ${A4_H} 0 0 cm /Im0 Do Q`;
    objet(p, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_L} ${A4_H}] /Resources << /XObject << /Im0 ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`]);
    objet(p + 1, [`<< /Length ${flux.length} >>\nstream\n${flux}\nendstream`]);
    objet(p + 2, [`<< /Type /XObject /Subtype /Image /Width ${L} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, "\nendstream"]);
  });
  const nbObjets = 4 + nbPages * 3;
  const debutXref = taille;
  let xref = `xref\n0 ${nbObjets}\n0000000000 65535 f \n`;
  for (let n = 1; n < nbObjets; n++) xref += `${String(offsets[n]).padStart(10, "0")} 00000 n \n`;
  ajouter(xref);
  ajouter(`trailer\n<< /Size ${nbObjets} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${debutXref}\n%%EOF\n`);
  return new Blob(morceaux as BlobPart[], { type: "application/pdf" });
}

/** Génère le PDF de la vente (A4, prêt à imprimer). */
export async function genererPdfVenteGroupe(options: Options): Promise<Blob> {
  await document.fonts?.ready;
  const pages = dessiner(options);
  const jpegs = pages.map((c) => base64EnOctets(c.toDataURL("image/jpeg", 0.9)));
  return assemblerPdf(jpegs, `${options.libelles.titre} ${options.vente.reference}`);
}
