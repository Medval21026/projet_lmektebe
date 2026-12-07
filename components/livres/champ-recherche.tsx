"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import Spinner from "react-bootstrap/Spinner";
import { Search, X } from "lucide-react";
import { RECHERCHE_LONGUEUR_MAX } from "@/lib/livres/recherche";
import type { ProprieteLivre, TypeLivre } from "@/lib/livres/types";
import { cheminLivres } from "./chemins";

type RechercheLivresProps = {
  /** Recherche actuelle (paramètre ?q= de l'URL) */
  valeurInitiale: string;
  /** Section et type affichés : conservés pendant la recherche */
  type: TypeLivre | null;
  propriete: ProprieteLivre;
};

const DELAI = 300; // ms après la dernière frappe

/**
 * Recherche d'un livre par son nom. La recherche est mise dans l'URL (?q=) :
 * elle se combine avec la section et le type, et survit au rafraîchissement.
 */
export function RechercheLivres({ valeurInitiale, type, propriete }: RechercheLivresProps) {
  const t = useTranslations("librairie.books");
  const router = useRouter();
  const [texte, setTexte] = useState(valeurInitiale);
  const [enCours, startTransition] = useTransition();
  const minuteur = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(minuteur.current), []);

  const appliquer = (valeur: string) => {
    clearTimeout(minuteur.current);
    startTransition(() => router.replace(cheminLivres(type, propriete, valeur), { scroll: false }));
  };

  const changer = (valeur: string) => {
    setTexte(valeur);
    clearTimeout(minuteur.current);
    minuteur.current = setTimeout(() => appliquer(valeur), DELAI);
  };

  const effacer = () => { setTexte(""); appliquer(""); };

  return (
    <form role="search" className="relative w-full sm:ms-auto sm:w-72" onSubmit={(e) => { e.preventDefault(); appliquer(texte); }}>
      <label htmlFor="recherche-livres" className="sr-only">{t("searchLabel")}</label>
      <span className="pointer-events-none absolute start-3 top-1/2 flex -translate-y-1/2 text-page-subtle" aria-hidden="true">
        {enCours ? <Spinner animation="border" size="sm" className="size-4 border-2" /> : <Search className="size-4" />}
      </span>
      <input
        id="recherche-livres"
        type="search"
        dir="auto"
        autoComplete="off"
        enterKeyHint="search"
        maxLength={RECHERCHE_LONGUEUR_MAX}
        value={texte}
        onChange={(e) => changer(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape" && texte) { e.preventDefault(); effacer(); } }}
        placeholder={t("searchPlaceholder")}
        className="form-control h-10 ps-9 pe-9 text-sm [&::-webkit-search-cancel-button]:appearance-none"
        data-recherche
      />
      {texte && (
        <button type="button" onClick={effacer} aria-label={t("searchClear")} title={t("searchClear")} data-recherche-effacer
          className="absolute end-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-page-muted transition-colors hover:bg-[#f4f6f9] hover:text-page-fg">
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </form>
  );
}
