"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ShoppingBag } from "lucide-react";
import type { LivreVendable, ResultatPdf, ResultatVenteGroupe, SaisieVenteGroupe } from "@/lib/livres/vente-groupe-types";
import { VenteGroupeModal } from "./vente-groupe-modal";

type BoutonVenteGroupeProps = {
  livres: LivreVendable[];
  vendre: (saisie: SaisieVenteGroupe) => Promise<ResultatVenteGroupe>;
  enregistrerPdf: (id: number, form: FormData) => Promise<ResultatPdf>;
};

/** Bouton « Vendu par groupe » de Ma librairie ; la modale repart vierge à chaque ouverture. */
export function BoutonVenteGroupe({ livres, vendre, enregistrerPdf }: BoutonVenteGroupeProps) {
  const t = useTranslations("groupSale");
  const [ouvertures, setOuvertures] = useState(0);
  const [ouvert, setOuvert] = useState(false);

  return (
    <>
      <button type="button" className="btn btn-outline-primary inline-flex shrink-0 items-center gap-2"
        onClick={() => { setOuvertures((n) => n + 1); setOuvert(true); }} data-ouvrir-vente-groupe>
        <ShoppingBag className="size-4" aria-hidden="true" />
        {t("button")}
      </button>
      {ouvert && (
        <VenteGroupeModal key={ouvertures} livres={livres} vendre={vendre} enregistrerPdf={enregistrerPdf} onHide={() => setOuvert(false)} />
      )}
    </>
  );
}
