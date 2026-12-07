import { LOGO, type FormeLogo } from "@/lib/marque/logo";

/** Logo de Dar Al-Tayseer (SVG). Décoratif par défaut ; passer `titre` pour l'annoncer. */
export function LogoDarAlTayseer({ className, titre }: { className?: string; titre?: string }) {
  return (
    <svg viewBox={`0 0 ${LOGO.largeur} ${LOGO.hauteur}`} className={className} role={titre ? "img" : undefined}
      aria-hidden={titre ? undefined : true} aria-label={titre} data-logo>
      {(LOGO.formes as FormeLogo[]).map((f, i) => (
        <path key={i} d={f.d} fill={f.fond ?? "none"} stroke={f.trait} strokeWidth={f.epaisseur} opacity={f.opacite}
          strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  );
}
