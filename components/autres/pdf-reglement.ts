/*
 * PDF « Règlement » d'une bibliothèque des autres, généré dans le navigateur
 * (pages A4 dessinées sur canvas : voir ../livres/pdf/pdf-canvas).
 * Contenu : en-tête Dar Al-Tayseer, bibliothèque, période (dates, nombre de
 * jours), date de génération, résumé des totaux, tableau par livre
 * (Livre | Quantité vendue | Prix unitaire | Total des ventes |
 * Commission DAR AL-TAYSIR | Part bibliothèque) et ligne Total.
 */

import type { Reglement } from "@/lib/livres/reglements-types";
import { dessinerLogo } from "@/lib/marque/logo";
import { couper, ENCRE, GRIS, H, L, MARGE, OR, pageBlanche, pagesEnPdf, police, pt, sensTexte, TRAIT, VERT, VERT_CLAIR } from "../livres/pdf/pdf-canvas";

export type LibellesReglement = {
  marque: string;
  marqueSecondaire: string | null;
  titre: string;
  /** « Bibliothèque : … » */
  bibliotheque: string;
  /** « Du 20/11/2026 au 08/12/2026 » */
  periode: string;
  /** « 18 jours depuis le dernier règlement » */
  jours: string;
  /** « Règlement n° 12 · généré le … » */
  generation: string;
  resume: string;
  quantite: string;
  totalVentes: string;
  commission: string;
  part: string;
  detail: string;
  numero: string;
  livre: string;
  quantiteColonne: string;
  prixColonne: string;
  totalVentesColonne: string;
  commissionColonne: string;
  partColonne: string;
  total: string;
  pied: string;
  page: (n: number, total: number) => string;
};

type Options = {
  reglement: Reglement;
  libelles: LibellesReglement;
  rtl: boolean;
  montant: (n: number) => string;
  nombre: (n: number) => string;
};

function dessiner({ reglement, libelles, rtl, montant, nombre }: Options): HTMLCanvasElement[] {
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
  const pad = pt(6);
  // Colonnes : N° | Livre | Quantité | Prix unitaire | Total des ventes | Commission | Part bibliothèque
  const cols = { num: pt(32), qte: pt(54), prix: pt(68), ventes: pt(78), commission: pt(78), part: pt(82) };
  const livreL = utile - cols.num - cols.qte - cols.prix - cols.ventes - cols.commission - cols.part;
  const xNum = MARGE, xLivre = xNum + cols.num, xQte = xLivre + livreL, xPrix = xQte + cols.qte;
  const xVentes = xPrix + cols.prix, xCom = xVentes + cols.ventes, xPart = xCom + cols.commission;
  // Bord de fin de chaque colonne chiffrée (texte aligné à la fin)
  const finQte = xPrix, finPrix = xVentes, finVentes = xCom, finCom = xPart, finPart = xFin;

  const titreSection = (texte: string) => {
    ecrire(texte, MARGE, y + pt(12), { taille: 12.5, gras: true, couleur: VERT });
    y += pt(22);
  };

  const hauteurEntete = pt(36);
  const enTeteTableau = () => {
    rect(MARGE, y, utile, hauteurEntete, VERT);
    const blanc = { taille: 8.5, gras: true, couleur: "#fff" } as const;
    // Intitulés sur deux lignes au plus, centrés verticalement
    const colonne = (texte: string, x: number, largeur: number, align: "debut" | "fin") => {
      ctx.font = `700 ${pt(8.5)}px ${famille}`;
      const lignes = couper(ctx, texte, largeur - 2 * pad, 2);
      const y0 = y + hauteurEntete / 2 + pt(3) - ((lignes.length - 1) * pt(11)) / 2;
      lignes.forEach((t, k) => ecrire(t, align === "fin" ? x + largeur - pad : x + pad, y0 + k * pt(11), { ...blanc, align }));
    };
    colonne(libelles.numero, xNum, cols.num, "debut");
    colonne(libelles.livre, xLivre, livreL, "debut");
    colonne(libelles.quantiteColonne, xQte, cols.qte, "fin");
    colonne(libelles.prixColonne, xPrix, cols.prix, "fin");
    colonne(libelles.totalVentesColonne, xVentes, cols.ventes, "fin");
    colonne(libelles.commissionColonne, xCom, cols.commission, "fin");
    colonne(libelles.partColonne, xPart, cols.part, "fin");
    y += hauteurEntete;
  };

  const nouvellePage = () => {
    const page = pageBlanche();
    ctx = page.ctx;
    pages.push(page.canvas);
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

  // Bibliothèque, période, nombre de jours, génération
  rect(MARGE, y, utile, pt(78), "#f6f8fa");
  rect(MARGE, y, pt(3), pt(78), OR);
  ecrire(libelles.bibliotheque, MARGE + pt(14), y + pt(20), { taille: 12.5, gras: true, sens: "auto" });
  ecrire(libelles.periode, MARGE + pt(14), y + pt(38), { taille: 11 });
  ecrire(libelles.jours, MARGE + pt(14), y + pt(54), { taille: 10, couleur: GRIS });
  ecrire(libelles.generation, MARGE + pt(14), y + pt(69), { taille: 9, couleur: GRIS });
  y += pt(78) + pt(22);

  // Résumé : 4 cases
  titreSection(libelles.resume);
  const cases: { libelle: string; valeur: string; fort?: boolean }[] = [
    { libelle: libelles.quantite, valeur: nombre(reglement.quantite) },
    { libelle: libelles.totalVentes, valeur: montant(reglement.totalVentes) },
    { libelle: libelles.commission, valeur: montant(reglement.commission) },
    { libelle: libelles.part, valeur: montant(reglement.partBibliotheque), fort: true },
  ];
  const ecart = pt(8);
  const caseL = (utile - 3 * ecart) / 4, caseH = pt(68);
  cases.forEach((c, i) => {
    const x = MARGE + i * (caseL + ecart);
    rect(x, y, caseL, caseH, c.fort ? VERT_CLAIR : "#f6f8fa");
    if (c.fort) rect(x, y, pt(3), caseH, VERT);
    // Libellé sur deux lignes au plus (« Commission DAR AL-TAYSIR » en entier)
    ctx.font = `400 ${pt(8.5)}px ${famille}`;
    couper(ctx, c.libelle, caseL - pt(20), 2).forEach((t, k) => ecrire(t, x + pt(10), y + pt(18) + k * pt(11), { taille: 8.5, couleur: GRIS }));
    ctx.font = `700 ${pt(13)}px ${famille}`;
    ecrire(couper(ctx, c.valeur, caseL - pt(20), 1)[0], x + pt(10), y + pt(56), { taille: 13, gras: true, couleur: c.fort ? VERT : ENCRE });
  });
  y += caseH + pt(28);

  // Tableau : une ligne par livre (et par prix), puis la ligne Total
  titreSection(libelles.detail);
  if (y + hauteurEntete + pt(26) > basDePage) nouvellePage();
  enTeteTableau();
  const chiffres = (l: { quantite: number; prixUnitaire?: number; totalVentes: number; commission: number; partBibliotheque: number }, yTexte: number, gras: boolean) => {
    const o = { taille: 9.5, align: "fin" as const, gras };
    ecrire(nombre(l.quantite), finQte - pad, yTexte, o);
    if (l.prixUnitaire !== undefined) ecrire(montant(l.prixUnitaire), finPrix - pad, yTexte, o);
    ecrire(montant(l.totalVentes), finVentes - pad, yTexte, o);
    ecrire(montant(l.commission), finCom - pad, yTexte, o);
    ecrire(montant(l.partBibliotheque), finPart - pad, yTexte, { ...o, gras: true });
  };
  reglement.lignes.forEach((ligne, i) => {
    ctx.font = `400 ${pt(10)}px ${famille}`;
    const nomLignes = couper(ctx, ligne.nom, livreL - 2 * pad);
    const hauteur = Math.max(pt(26), nomLignes.length * pt(13) + pt(12));
    if (y + hauteur > basDePage) { nouvellePage(); enTeteTableau(); }
    if (i % 2 === 1) rect(MARGE, y, utile, hauteur, "#fafbfc");
    const yTexte = y + pt(17);
    ecrire(nombre(i + 1), xNum + pad, yTexte, { taille: 9.5, couleur: GRIS });
    const sensNom = sensTexte(ligne.nom, rtl ? "rtl" : "ltr");
    nomLignes.forEach((t, k) => ecrire(t, xLivre + pad, yTexte + k * pt(13), { taille: 10, sens: sensNom }));
    chiffres(ligne, yTexte, false);
    y += hauteur;
    trait(MARGE, xFin, y);
  });
  // Ligne Total
  const hTotal = pt(30);
  if (y + hTotal > basDePage) { nouvellePage(); enTeteTableau(); }
  rect(MARGE, y, utile, hTotal, VERT_CLAIR);
  trait(MARGE, xFin, y, VERT, 1.2);
  ecrire(libelles.total, xLivre + pad, y + pt(19), { taille: 10.5, gras: true, couleur: VERT });
  chiffres({ quantite: reglement.quantite, totalVentes: reglement.totalVentes, commission: reglement.commission, partBibliotheque: reglement.partBibliotheque }, y + pt(19), true);
  y += hTotal;
  trait(MARGE, xFin, y, VERT, 1.2);

  // Pied de page
  pages.forEach((canvas, n) => {
    ctx = canvas.getContext("2d")!;
    trait(MARGE, xFin, H - MARGE - pt(16));
    ecrire(libelles.pied, MARGE, H - MARGE, { taille: 9, couleur: GRIS, sens: "auto" });
    ecrire(libelles.page(n + 1, pages.length), xFin, H - MARGE, { taille: 9, couleur: GRIS, align: "fin" });
  });
  return pages;
}

/** Génère le PDF du règlement (A4, prêt à imprimer). */
export async function genererPdfReglement(options: Options, titre: string): Promise<Blob> {
  await document.fonts?.ready;
  return pagesEnPdf(dessiner(options), titre, 0.8);
}
