/*
 * PDF d'une vente par groupe, généré dans le navigateur, sans dépendance
 * (pages A4 dessinées sur canvas : voir ../pdf/pdf-canvas).
 */

import type { VenteGroupeEnregistree } from "@/lib/livres/vente-groupe-types";
import { dessinerLogo } from "@/lib/marque/logo";
import { couper, ENCRE, GRIS, H, L, MARGE, OR, pageBlanche, pagesEnPdf, police, pt, sensTexte, TRAIT, VERT, VERT_CLAIR } from "../pdf/pdf-canvas";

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

/** Génère le PDF de la vente (A4, prêt à imprimer). */
export async function genererPdfVenteGroupe(options: Options): Promise<Blob> {
  await document.fonts?.ready;
  return pagesEnPdf(dessiner(options), `${options.libelles.titre} ${options.vente.reference}`);
}
