/** Adresses du PDF d'un rapport (servi par l'application : le bucket est privé). */
export const urlRapport = (id: number) => `/rapports/${id}/pdf`;
export const urlTelechargementRapport = (id: number) => `${urlRapport(id)}?telecharger=1`;
