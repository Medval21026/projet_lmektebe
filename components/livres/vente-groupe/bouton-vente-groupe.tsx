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
  /** Adresse des PDF et message « PDF enregistré » (Entrepôt) ; par défaut : Ma librairie */
  cheminPdf?: string;
  textePdfEnregistre?: string;
  /** Entrepôt : « rapport » de vente par groupe */
  modeleDocument?: "facture" | "rapport";
};

/** Bouton « Vendu par groupe » de Ma librairie ; la modale repart vierge à chaque ouverture. */
export function BoutonVenteGroupe({ livres, vendre, enregistrerPdf, compact, cheminPdf, textePdfEnregistre, modeleDocument }: BoutonVenteGroupeProps) {
  const t = useTranslations("groupSale");
  const [ouvertures, setOuvertures] = useState(0);
  const [ouvert, setOuvert] = useState(false);

  return (
    <>
      <button type="button"
        className={compact
          // En-tête de la page Livres : vert plein (action de vente, comme « Vendre »), même taille que les autres boutons
          ? "btn btn-primary inline-flex h-10 shrink-0 items-center gap-2 px-3 sm:px-4"
          : "btn btn-outline-primary inline-flex shrink-0 items-center gap-2"}
        onClick={() => { setOuvertures((n) => n + 1); setOuvert(true); }} title={compact ? t("button") : undefined} data-ouvrir-vente-groupe>
        <ShoppingBag className="size-4" aria-hidden="true" />
        {compact ? (
          <>
            <span className="hidden sm:inline">{t("button")}</span>
            <span className="sr-only sm:hidden">{t("button")}</span>
          </>
        ) : t("button")}
      </button>
      {ouvert && (
        <VenteGroupeModal key={ouvertures} livres={livres} vendre={vendre} enregistrerPdf={enregistrerPdf} onHide={() => setOuvert(false)}
          cheminPdf={cheminPdf} textePdfEnregistre={textePdfEnregistre} modeleDocument={modeleDocument} />
      )}
    </>
  );
}
