/*
 * PDF « Rapport des ventes » de Ma librairie, généré dans le navigateur
 * (pages A4 dessinées sur canvas : voir ../pdf/pdf-canvas).
 * Contenu : en-tête Dar Al-Tayseer, période, résumé, tableau des livres vendus.
 */

import type { Rapport } from "@/lib/livres/rapports-types";
import { dessinerLogo } from "@/lib/marque/logo";
import { couper, ENCRE, GRIS, H, L, MARGE, OR, pageBlanche, pagesEnPdf, police, pt, sensTexte, TRAIT, VERT, VERT_CLAIR } from "../pdf/pdf-canvas";

export type LibellesRapport = {
  marque: string;
  /** Seconde ligne sous le nom (null : aucune) */
  marqueSecondaire: string | null;
  titre: string;
  /** « Du 01/11/2026 au 30/11/2026 » */
  periode: string;
  /** « Généré le … » */
  generation: string;
  resume: string;
  chiffreAffaires: string;
  transactions: string;
  quantite: string;
  livresDifferents: string;
  prixMoyen: string;
  benefice: string;
  /** Valeur affichée quand le bénéfice n'est pas calculé */
  beneficeNonCalcule: string;
  /** Explication sous le résumé (coûts inconnus), ou null */
  noteBenefice: string | null;
  detail: string;
  numero: string;
  livre: string;
  quantiteTotale: string;
  prixMoyenColonne: string;
  chiffreAffairesColonne: string;
  aucuneVente: string;
  pied: string;
  page: (n: number, total: number) => string;
};

type Options = {
  rapport: Rapport;
  libelles: LibellesRapport;
  rtl: boolean;
  /** Mise en forme des montants (MRU) et des quantités */
  montant: (n: number) => string;
  nombre: (n: number) => string;
};

function dessiner({ rapport, libelles, rtl, montant, nombre }: Options): HTMLCanvasElement[] {
  const famille = police();
  const pages: HTMLCanvasElement[] = [];
  let ctx!: CanvasRenderingContext2D;
  let y = 0;

  // x « logique » : mesuré depuis le début de ligne (droite en arabe, gauche en français)
  const X = (x: number) => (rtl ? L - x : x);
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

  const utile = L - 2 * MARGE;
  const xFin = MARGE + utile;
  const pad = pt(8);
  // Colonnes : N° | Livre | Quantité totale | Prix moyen | Chiffre d'affaires
  const cols = { num: pt(30), qte: pt(80), pm: pt(100), ca: pt(115) };
  const livreL = utile - cols.num - cols.qte - cols.pm - cols.ca;
  const xNum = MARGE, xLivre = xNum + cols.num, xQte = xLivre + livreL, xPm = xQte + cols.qte, xCa = xPm + cols.pm;

  const titreSection = (texte: string) => {
    ecrire(texte, MARGE, y + pt(12), { taille: 12.5, gras: true, couleur: VERT });
    y += pt(22);
  };

  const enTeteTableau = () => {
    rect(MARGE, y, utile, pt(28), VERT);
    const yy = y + pt(18);
    const blanc = { taille: 9.5, gras: true, couleur: "#fff" } as const;
    ecrire(libelles.numero, xNum + pad, yy, blanc);
    ecrire(libelles.livre, xLivre + pad, yy, blanc);
    ecrire(libelles.quantiteTotale, xPm - pad, yy, { ...blanc, align: "fin" });
    ecrire(libelles.prixMoyenColonne, xCa - pad, yy, { ...blanc, align: "fin" });
    ecrire(libelles.chiffreAffairesColonne, xFin - pad, yy, { ...blanc, align: "fin" });
    y += pt(28);
  };

  const nouvellePage = () => {
    const page = pageBlanche();
    ctx = page.ctx;
    pages.push(page.canvas);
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
  };

  const basDePage = H - MARGE - pt(40);
  nouvellePage();

  // Période et date de génération
  rect(MARGE, y, utile, pt(46), "#f6f8fa");
  ecrire(libelles.periode, MARGE + pt(14), y + pt(20), { taille: 12, gras: true });
  ecrire(libelles.generation, MARGE + pt(14), y + pt(36), { taille: 9.5, couleur: GRIS });
  y += pt(46) + pt(22);

  // Résumé : 6 cases (3 × 2)
  titreSection(libelles.resume);
  const cases: { libelle: string; valeur: string; fort?: boolean; discret?: boolean }[] = [
    { libelle: libelles.chiffreAffaires, valeur: montant(rapport.chiffreAffaires), fort: true },
    { libelle: libelles.transactions, valeur: nombre(rapport.transactions) },
    { libelle: libelles.quantite, valeur: nombre(rapport.quantite) },
    { libelle: libelles.livresDifferents, valeur: nombre(rapport.livresDifferents) },
    { libelle: libelles.prixMoyen, valeur: rapport.prixMoyen === null ? "—" : montant(rapport.prixMoyen) },
    rapport.benefice === null
      ? { libelle: libelles.benefice, valeur: libelles.beneficeNonCalcule, discret: true }
      : { libelle: libelles.benefice, valeur: montant(rapport.benefice) },
  ];
  const ecart = pt(10);
  const caseL = (utile - 2 * ecart) / 3, caseH = pt(58);
  cases.forEach((c, i) => {
    const x = MARGE + (i % 3) * (caseL + ecart);
    const yc = y + Math.floor(i / 3) * (caseH + ecart);
    rect(x, yc, caseL, caseH, c.fort ? VERT_CLAIR : "#f6f8fa");
    if (c.fort) rect(x, yc, pt(3), caseH, VERT);
    ctx.font = `400 ${pt(9.5)}px ${famille}`;
    ecrire(couper(ctx, c.libelle, caseL - pt(24), 1)[0], x + pt(12), yc + pt(20), { taille: 9.5, couleur: GRIS });
    const taille = c.discret ? 11 : 15;
    ctx.font = `700 ${pt(taille)}px ${famille}`;
    ecrire(couper(ctx, c.valeur, caseL - pt(24), 1)[0], x + pt(12), yc + pt(44), { taille, gras: true, couleur: c.fort ? VERT : c.discret ? GRIS : ENCRE });
  });
  y += 2 * caseH + ecart;
  if (libelles.noteBenefice) {
    y += pt(16);
    ctx.font = `400 ${pt(9)}px ${famille}`;
    for (const ligne of couper(ctx, libelles.noteBenefice, utile, 3)) {
      ecrire(ligne, MARGE, y, { taille: 9, couleur: GRIS });
      y += pt(13);
    }
  }
  y += pt(22);

  // Tableau détaillé : une ligne par livre
  titreSection(libelles.detail);
  if (rapport.livres.length === 0) {
    rect(MARGE, y, utile, pt(50), "#f6f8fa");
    ecrire(libelles.aucuneVente, MARGE + utile / 2, y + pt(30), { taille: 11, couleur: GRIS, align: "centre" });
  } else {
    if (y + pt(28) + pt(26) > basDePage) nouvellePage();
    enTeteTableau();
    rapport.livres.forEach((livre, i) => {
      ctx.font = `400 ${pt(10.5)}px ${famille}`;
      const nomLignes = couper(ctx, livre.nom, livreL - 2 * pad);
      const hauteur = Math.max(pt(26), nomLignes.length * pt(14) + pt(12));
      if (y + hauteur > basDePage) { nouvellePage(); enTeteTableau(); }
      if (i % 2 === 1) rect(MARGE, y, utile, hauteur, "#fafbfc");
      const yTexte = y + pt(17);
      ecrire(nombre(i + 1), xNum + pad, yTexte, { taille: 10, couleur: GRIS });
      const sensNom = sensTexte(livre.nom, rtl ? "rtl" : "ltr");
      nomLignes.forEach((t, k) => ecrire(t, xLivre + pad, yTexte + k * pt(14), { taille: 10.5, sens: sensNom }));
      ecrire(nombre(livre.quantite), xPm - pad, yTexte, { taille: 10.5, align: "fin" });
      ecrire(montant(livre.prixMoyen), xCa - pad, yTexte, { taille: 10.5, align: "fin" });
      ecrire(montant(livre.chiffreAffaires), xFin - pad, yTexte, { taille: 10.5, gras: true, align: "fin" });
      y += hauteur;
      trait(MARGE, xFin, y);
    });
  }

  // Pied de page : rappel du rapport et numéro de page
  pages.forEach((canvas, n) => {
    ctx = canvas.getContext("2d")!;
    trait(MARGE, xFin, H - MARGE - pt(16));
    ecrire(libelles.pied, MARGE, H - MARGE, { taille: 9, couleur: GRIS });
    ecrire(libelles.page(n + 1, pages.length), xFin, H - MARGE, { taille: 9, couleur: GRIS, align: "fin" });
  });
  return pages;
}

/** Génère le PDF du rapport (A4, prêt à imprimer). */
export async function genererPdfRapport(options: Options): Promise<Blob> {
  await document.fonts?.ready;
  return pagesEnPdf(dessiner(options), `${options.rapport.debut} - ${options.rapport.fin}`);
}
