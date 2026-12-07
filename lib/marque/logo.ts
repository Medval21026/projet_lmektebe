/*
 * Logo de Dar Al-Tayseer (دار التيسير للنشر والتوزيع), redessiné en vectoriel
 * d'après le logo de la maison : cercle vert, livre ouvert et plume dorés, petit
 * cercle central. Une seule définition, utilisée par le composant SVG de
 * l'application et par le PDF (canvas, via Path2D).
 */

/** Couleurs relevées sur le logo */
export const VERT_LOGO = "#008038";
export const OR_LOGO = "#c8a858";

/** Cercle en tracé SVG (Path2D ne connaît pas <circle>) */
const cercle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;

export type FormeLogo = { d: string; fond?: string; trait?: string; epaisseur?: number; opacite?: number };

export const LOGO = {
  largeur: 100,
  hauteur: 104,
  formes: [
    // Cercle (fond clair, bord vert)
    { d: cercle(50, 69, 30), fond: "#f3f6f4", trait: VERT_LOGO, epaisseur: 5.5 },
    // Plume
    { d: "M47 41 C42 27 52 11 67 4 C71 19 62 34 47 41 Z", fond: OR_LOGO },
    { d: "M48 39 L64 9", trait: "#ffffff", epaisseur: 1, opacite: 0.6 },
    // Livre ouvert : pages et couvertures
    { d: "M44 73 L18 60 L18 39 L48 57 M56 73 L82 60 L82 39 L52 57", trait: OR_LOGO, epaisseur: 3.6 },
    { d: "M12 43 L12 63 M88 43 L88 63", trait: OR_LOGO, epaisseur: 3.2 },
    // Petit cercle central et son chevron
    { d: cercle(50, 77, 9), fond: "#ffffff", trait: "#8aa79a", epaisseur: 1.8 },
    { d: "M45 73 L50 79 L55 73", trait: OR_LOGO, epaisseur: 2.2 },
  ] satisfies FormeLogo[],
};

/** Dessine le logo sur un canvas : coin haut-gauche (x, y), largeur `taille`. */
export function dessinerLogo(ctx: CanvasRenderingContext2D, x: number, y: number, taille: number) {
  const k = taille / LOGO.largeur;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const f of LOGO.formes as FormeLogo[]) {
    const chemin = new Path2D(f.d);
    ctx.globalAlpha = f.opacite ?? 1;
    if (f.fond) { ctx.fillStyle = f.fond; ctx.fill(chemin); }
    if (f.trait) { ctx.strokeStyle = f.trait; ctx.lineWidth = f.epaisseur ?? 1; ctx.stroke(chemin); }
  }
  ctx.restore();
}
