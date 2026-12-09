/** Dossier des PDF de vente par groupe de Ma librairie (par défaut). */
export const CHEMIN_PDF_LIBRAIRIE = "/librairie/paiements";

/** Adresses du PDF d'une vente par groupe (servi par l'application : le bucket est privé). */
export const urlPdf = (id: number, base: string = CHEMIN_PDF_LIBRAIRIE) => `${base}/${id}/pdf`;
export const urlTelechargement = (id: number, base: string = CHEMIN_PDF_LIBRAIRIE) => `${urlPdf(id, base)}?telecharger=1`;

/**
 * Imprime un PDF sans quitter la page : il est chargé dans un cadre caché
 * (même origine) puis la boîte d'impression du navigateur s'ouvre.
 * Si le navigateur refuse, le PDF s'ouvre dans un nouvel onglet.
 */
export function imprimerPdf(url: string) {
  document.querySelector("iframe[data-impression-pdf]")?.remove();
  const cadre = document.createElement("iframe");
  cadre.dataset.impressionPdf = "";
  cadre.title = "PDF";
  cadre.style.cssText = "position:fixed;inset-inline-end:0;bottom:0;width:1px;height:1px;border:0;opacity:0;";
  cadre.onload = () => {
    try {
      cadre.contentWindow?.focus();
      cadre.contentWindow?.print();
    } catch {
      window.open(url, "_blank", "noopener");
    }
  };
  cadre.src = url;
  document.body.appendChild(cadre);
}
