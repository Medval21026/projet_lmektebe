/*
 * Entrepôt — « Rapport de vente par groupe » : un PDF A4 par vente, généré dans le
 * navigateur à partir des données ENREGISTRÉES de la vente (prix et quantités des
 * lignes de la vente, jamais les prix actuels des livres).
 * Même technique que le PDF de Ma librairie (pages dessinées sur canvas, voir
 * ../livres/pdf/pdf-canvas), avec une mise en page de rapport propre à l'Entrepôt :
 * en-tête, informations de la vente, tableau (en-tête répété sur chaque page),
 * résumé financier et pied de page (marque, date de génération, page n / N).
 */

import type { VenteGroupeEnregistree } from "@/lib/livres/vente-groupe-types";
import { dessinerLogo } from "@/lib/marque/logo";
import { couper, ENCRE, GRIS, H, L, MARGE, OR, pageBlanche, pagesEnPdf, police, pt, sensTexte, TRAIT, VERT, VERT_CLAIR } from "../livres/pdf/pdf-canvas";

export type LibellesRapport = {
  marque: string;
  marqueSecondaire: string | null;
  titre: string;
  reference: string;
  date: string;
  client: string;
  telephone: string;
  livresDifferents: string;
  quantiteTotale: string;
  montantTotal: string;
  livre: string;
  type: string;
  quantite: string;
  prixUnitaire: string;
  total: string;
  resume: string;
  totalVente: string;
  articles: string;
  devise: string;
  deviseValeur: string;
  piedMarque: string;
  generation: string;
  page: (n: number, total: number) => string;
  /** Libellé du type d'un livre (Petit, Moyen, Grand) */
  libelleType: (type: string | undefined) => string;
};

export type OptionsRapport = {
  vente: VenteGroupeEnregistree;
  libelles: LibellesRapport;
  rtl: boolean;
  montant: (n: number) => string;
  nombre: (n: number) => string;
  /** Date et heure de la vente, déjà mises en forme */
  dateVente: string;
  /** Date et heure de génération du rapport, déjà mises en forme */
  dateGeneration: string;
  /** Lignes ajoutées au bloc d'informations (ex. pourcentage de commission appliqué) */
  infosSupplementaires?: [string, string][];
  /**
   * Résumé personnalisé (ex. règlement : total des ventes, commission, puis montant
   * revenant à la bibliothèque dans le bandeau vert). Absent : résumé de la vente.
   */
  resume?: { lignes: [string, string][]; libelleTotal: string; total: number };
};

const FOND_DOUX = "#f5f8f6";
const LIGNE_PAIRE = "#fafcfb";

/** Chiffres de synthèse de la vente (sur les lignes enregistrées). */
export function syntheseVente(vente: VenteGroupeEnregistree) {
  return {
    livresDifferents: new Set(vente.lignes.map((l) => l.livreId)).size,
    quantiteTotale: vente.lignes.reduce((s, l) => s + l.quantite, 0),
    total: vente.total,
  };
}

function dessiner({ vente, libelles, rtl, montant, nombre, dateVente, dateGeneration, infosSupplementaires, resume }: OptionsRapport): HTMLCanvasElement[] {
  const famille = police();
  const pages: HTMLCanvasElement[] = [];
  const synthese = syntheseVente(vente);
  let ctx!: CanvasRenderingContext2D;
  let y = 0;

  // x « logique » depuis le début de ligne (droite en arabe, gauche en français)
  const X = (x: number) => (rtl ? L - x : x);
  const ecrire = (texte: string, x: number, yy: number, o: { taille: number; gras?: boolean; couleur?: string; align?: "debut" | "fin" | "centre"; sens?: "auto" | "ltr" }) => {
    ctx.font = `${o.gras ? "700" : "400"} ${pt(o.taille)}px ${famille}`;
    ctx.fillStyle = o.couleur ?? ENCRE;
    const parDefaut = rtl ? "rtl" : "ltr";
    ctx.direction = o.sens === "auto" ? sensTexte(texte, parDefaut) : o.sens ?? parDefaut;
    ctx.textAlign = o.align === "centre" ? "center" : o.align === "fin" ? (rtl ? "left" : "right") : (rtl ? "right" : "left");
    ctx.fillText(texte, X(x), yy);
  };
  const rect = (x: number, yy: number, l: number, h: number, couleur: string, rayon = 0) => {
    ctx.fillStyle = couleur;
    ctx.beginPath();
    ctx.roundRect(rtl ? L - x - l : x, yy, l, h, rayon);
    ctx.fill();
  };
  const cadre = (x: number, yy: number, l: number, h: number, couleur: string, rayon: number) => {
    ctx.strokeStyle = couleur; ctx.lineWidth = pt(0.8);
    ctx.beginPath(); ctx.roundRect(rtl ? L - x - l : x, yy, l, h, rayon); ctx.stroke();
  };
  const trait = (x1: number, x2: number, yy: number, couleur = TRAIT, epaisseur = 0.8) => {
    ctx.strokeStyle = couleur; ctx.lineWidth = pt(epaisseur);
    ctx.beginPath(); ctx.moveTo(X(x1), yy); ctx.lineTo(X(x2), yy); ctx.stroke();
  };

  const utile = L - 2 * MARGE;
  const xFin = MARGE + utile;
  // Colonnes : Livre | Type | Quantité | Prix unitaire | Total
  const cols = { type: pt(70), qte: pt(62), pu: pt(100), tot: pt(108) };
  const livreL = utile - cols.type - cols.qte - cols.pu - cols.tot;
  const xLivre = MARGE, xType = xLivre + livreL, xQte = xType + cols.type, xPu = xQte + cols.qte, xTot = xPu + cols.pu;
  const pad = pt(9);

  const enTeteTableau = () => {
    rect(MARGE, y, utile, pt(28), VERT, pt(5));
    const yy = y + pt(18.5);
    const o = { taille: 9.5, gras: true, couleur: "#fff" } as const;
    ecrire(libelles.livre, xLivre + pad, yy, o);
    ecrire(libelles.type, xType + pad, yy, o);
    ecrire(libelles.quantite, xPu - pad, yy, { ...o, align: "fin" });
    ecrire(libelles.prixUnitaire, xTot - pad, yy, { ...o, align: "fin" });
    ecrire(libelles.total, xFin - pad, yy, { ...o, align: "fin" });
    y += pt(28);
  };

  const nouvellePage = (premiere: boolean) => {
    const page = pageBlanche();
    ctx = page.canvas.getContext("2d")!;
    pages.push(page.canvas);

    // Bandeau : liserés vert et doré, logo, marque, titre et référence
    rect(0, 0, L, pt(7), VERT);
    rect(0, pt(7), L, pt(2.5), OR);
    y = MARGE;
    const tailleLogo = pt(54);
    dessinerLogo(ctx, rtl ? L - MARGE - tailleLogo : MARGE, y - pt(4), tailleLogo);
    const xNom = MARGE + tailleLogo + pt(12);
    ecrire(libelles.marque, xNom, y + pt(libelles.marqueSecondaire ? 20 : 28), { taille: 19, gras: true, couleur: VERT, sens: "auto" });
    if (libelles.marqueSecondaire) ecrire(libelles.marqueSecondaire, xNom, y + pt(37), { taille: 10.5, couleur: GRIS, sens: "auto" });
    ecrire(libelles.titre, xFin, y + pt(18), { taille: 15, gras: true, align: "fin" });
    ecrire(vente.reference, xFin, y + pt(36), { taille: 11, gras: true, couleur: OR, align: "fin", sens: "ltr" });
    y += pt(60);
    trait(MARGE, xFin, y, OR, 1.2);
    y += pt(16);

    if (premiere) {
      // Informations : date et heure, client, téléphone
      const infos: [string, string, "auto" | "ltr"][] = [[libelles.date, dateVente, "auto"], [libelles.client, vente.nomClient, "auto"]];
      if (vente.telephone) infos.push([libelles.telephone, vente.telephone, "ltr"]);
      for (const [cle, valeur] of infosSupplementaires ?? []) infos.push([cle, valeur, "auto"]);
      const hInfos = pt(12) + infos.length * pt(19);
      rect(MARGE, y, utile, hInfos, FOND_DOUX, pt(6));
      let yi = y + pt(20);
      // Colonne des valeurs : 120 pt comme avant, élargie seulement si un libellé est plus long
      ctx.font = `400 ${pt(9.5)}px ${famille}`;
      const xValeurs = Math.max(pt(120), pt(14) + Math.max(...infos.map(([cle]) => ctx.measureText(cle).width)) + pt(16));
      for (const [cle, valeur, sens] of infos) {
        ecrire(cle, MARGE + pt(14), yi, { taille: 9.5, couleur: GRIS });
        ecrire(valeur, MARGE + xValeurs, yi, { taille: 10.5, gras: cle === libelles.client, sens });
        yi += pt(19);
      }
      y += hInfos + pt(14);

      // Trois chiffres clés : livres différents, quantité totale, montant total
      const cartes: [string, string, boolean][] = [
        [libelles.livresDifferents, nombre(synthese.livresDifferents), false],
        [libelles.quantiteTotale, nombre(synthese.quantiteTotale), false],
        [libelles.montantTotal, montant(synthese.total), true],
      ];
      const ecart = pt(10), lCarte = (utile - 2 * ecart) / 3, hCarte = pt(56);
      cartes.forEach(([cle, valeur, fort], i) => {
        const x = MARGE + i * (lCarte + ecart);
        rect(x, y, lCarte, hCarte, fort ? VERT_CLAIR : "#ffffff", pt(6));
        cadre(x, y, lCarte, hCarte, fort ? "#b9dcc7" : TRAIT, pt(6));
        ecrire(cle, x + pt(12), y + pt(20), { taille: 9, couleur: GRIS });
        ecrire(valeur, x + pt(12), y + pt(42), { taille: 16, gras: true, couleur: fort ? VERT : ENCRE });
      });
      y += hCarte + pt(18);
    }
    enTeteTableau();
  };

  const basDePage = H - MARGE - pt(34);
  nouvellePage(true);

  vente.lignes.forEach((ligne, i) => {
    ctx.font = `400 ${pt(10.5)}px ${famille}`;
    const nomLignes = couper(ctx, ligne.nom, livreL - 2 * pad);
    const hauteur = Math.max(pt(27), nomLignes.length * pt(14) + pt(13));
    if (y + hauteur > basDePage) nouvellePage(false);
    if (i % 2 === 1) rect(MARGE, y, utile, hauteur, LIGNE_PAIRE);
    const yTexte = y + pt(17.5);
    const sensNom = sensTexte(ligne.nom, rtl ? "rtl" : "ltr");
    nomLignes.forEach((t, k) => ecrire(t, xLivre + pad, yTexte + k * pt(14), { taille: 10.5, sens: sensNom === "ltr" ? "ltr" : "auto" }));
    ecrire(libelles.libelleType(ligne.type), xType + pad, yTexte, { taille: 10, couleur: GRIS });
    ecrire(nombre(ligne.quantite), xPu - pad, yTexte, { taille: 10.5, align: "fin" });
    ecrire(montant(ligne.prixUnitaire), xTot - pad, yTexte, { taille: 10.5, align: "fin" });
    ecrire(montant(ligne.total), xFin - pad, yTexte, { taille: 10.5, gras: true, align: "fin" });
    y += hauteur;
    trait(MARGE, xFin, y);
  });

  // Résumé financier (sur la page courante, ou une nouvelle si la place manque)
  const lignesResume: [string, string][] = resume?.lignes ?? [[libelles.articles, nombre(synthese.quantiteTotale)], [libelles.devise, libelles.deviseValeur]];
  const hResume = pt(70 + lignesResume.length * 17);
  if (y + pt(20) + hResume > basDePage) nouvellePage(false);
  y += pt(20);
  const lResume = pt(resume ? 300 : 270), xResume = xFin - lResume;
  rect(xResume, y, lResume, hResume, FOND_DOUX, pt(6));
  ecrire(libelles.resume, xResume + pt(14), y + pt(20), { taille: 10, gras: true, couleur: VERT });
  lignesResume.forEach(([cle, valeur], k) => {
    ecrire(cle, xResume + pt(14), y + pt(40 + k * 17), { taille: 9.5, couleur: GRIS });
    ecrire(valeur, xFin - pt(14), y + pt(40 + k * 17), { taille: 10, gras: true, align: "fin", sens: "auto" });
  });
  rect(xResume, y + hResume - pt(36), lResume, pt(36), VERT, pt(6));
  ecrire(resume?.libelleTotal ?? libelles.totalVente, xResume + pt(14), y + hResume - pt(13), { taille: 11, gras: true, couleur: "#fff" });
  ecrire(montant(resume?.total ?? vente.total), xFin - pt(14), y + hResume - pt(12.5), { taille: 15, gras: true, couleur: "#fff", align: "fin" });

  // Pied de page de chaque page : marque, date de génération, numéro de page
  pages.forEach((canvas, n) => {
    ctx = canvas.getContext("2d")!;
    trait(MARGE, xFin, H - MARGE - pt(14), OR, 0.8);
    ecrire(libelles.piedMarque, MARGE, H - MARGE, { taille: 8.5, gras: true, couleur: VERT, sens: "auto" });
    ecrire(`${libelles.generation} ${dateGeneration}`, MARGE + utile / 2, H - MARGE, { taille: 8.5, couleur: GRIS, align: "centre" });
    ecrire(libelles.page(n + 1, pages.length), xFin, H - MARGE, { taille: 8.5, couleur: GRIS, align: "fin" });
  });
  return pages;
}

/** Génère le rapport PDF de la vente (A4, prêt à imprimer). */
export async function genererRapportVenteEntrepot(options: OptionsRapport): Promise<Blob> {
  await document.fonts?.ready;
  return pagesEnPdf(dessiner(options), `${options.libelles.titre} ${options.vente.reference}`);
}
