/*
 * Outils communs des PDF générés dans le navigateur (vente par groupe, rapports).
 *
 * Chaque page A4 est dessinée sur un canvas : le navigateur gère correctement
 * l'arabe (liaison des lettres, sens RTL) et les textes mixtes, ce que les
 * bibliothèques PDF courantes font mal. Les pages sont ensuite assemblées en
 * un PDF A4 (une image JPEG haute résolution par page), adapté à l'impression.
 */

import { OR_LOGO, VERT_LOGO } from "@/lib/marque/logo";

// A4 en points PDF ; rendu à ~180 dpi (net à l'impression)
export const A4_L = 595.28, A4_H = 841.89;
export const ECHELLE = 2.5;
export const L = Math.round(A4_L * ECHELLE), H = Math.round(A4_H * ECHELLE);
export const MARGE = 40 * ECHELLE;
export const VERT = VERT_LOGO, OR = OR_LOGO, VERT_CLAIR = "#e8f5ee", GRIS = "#5b6675", TRAIT = "#d5dbe3", ENCRE = "#1b2430";

export const pt = (n: number) => n * ECHELLE;

/** Sens d'un texte d'après sa première lettre « forte » (arabe -> rtl), pour bien placer la ponctuation. */
export const sensTexte = (texte: string, defaut: "rtl" | "ltr"): "rtl" | "ltr" => {
  const m = texte.match(/[A-Za-zÀ-ɏ]|[֐-ࣿיִ-﷿ﹰ-﻿]/);
  return m ? (/[A-Za-zÀ-ɏ]/.test(m[0]) ? "ltr" : "rtl") : defaut;
};

export function police(): string {
  if (typeof document === "undefined") return "sans-serif";
  return getComputedStyle(document.body).fontFamily || "sans-serif";
}

/** Coupe un texte en lignes d'au plus `largeur` pixels (mots, puis caractères si un mot est trop long). */
export function couper(ctx: CanvasRenderingContext2D, texte: string, largeur: number, maxLignes = 3): string[] {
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

/** Nouvelle page A4 blanche (canvas) prête à dessiner. */
export function pageBlanche(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = L; canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, L, H);
  ctx.textBaseline = "alphabetic";
  return { canvas, ctx };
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

/** Convertit les pages dessinées en un PDF A4 (qualité JPEG : 0.9 par défaut). */
export function pagesEnPdf(pages: HTMLCanvasElement[], titre: string, qualite = 0.9): Blob {
  const jpegs = pages.map((c) => base64EnOctets(c.toDataURL("image/jpeg", qualite)));
  return assemblerPdf(jpegs, titre);
}
