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
  /** Format de l'en-tête de la page Livres (petit, libellé masqué sur téléphone) */
  compact?: boolean;
};

/** Bouton « Vendu par groupe » de Ma librairie ; la modale repart vierge à chaque ouverture. */
export function BoutonVenteGroupe({ livres, vendre, enregistrerPdf, compact }: BoutonVenteGroupeProps) {
  const t = useTranslations("groupSale");
  const [ouvertures, setOuvertures] = useState(0);
  const [ouvert, setOuvert] = useState(false);

  return (
    <>
      <button type="button"
        className={compact
          // En-tête de la page Livres : plus petit et de la couleur des ventes (ambre), pour ne pas ressembler à « Ajouter plusieurs livres »
          ? "btn btn-sm mb-1 inline-flex h-7 shrink-0 items-center gap-1 rounded-full border-0 bg-[#fff1d6] px-2.5 text-xs font-semibold text-[#7a5600] hover:bg-[#ffe6b3] hover:text-[#5f4300] focus-visible:outline-2 focus-visible:outline-[#c8a858]"
          : "btn btn-outline-primary inline-flex shrink-0 items-center gap-2"}
        onClick={() => { setOuvertures((n) => n + 1); setOuvert(true); }} title={compact ? t("button") : undefined} data-ouvrir-vente-groupe>
        <ShoppingBag className={compact ? "size-3.5" : "size-4"} aria-hidden="true" />
        {compact ? (
          <>
            <span className="hidden sm:inline">{t("button")}</span>
            <span className="sr-only sm:hidden">{t("button")}</span>
          </>
        ) : t("button")}
      </button>
      {ouvert && (
        <VenteGroupeModal key={ouvertures} livres={livres} vendre={vendre} enregistrerPdf={enregistrerPdf} onHide={() => setOuvert(false)} />
      )}
    </>
  );
}
