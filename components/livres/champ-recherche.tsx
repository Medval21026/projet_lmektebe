"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Spinner from "react-bootstrap/Spinner";
import { Search, X } from "lucide-react";
import { RECHERCHE_LONGUEUR_MAX } from "@/lib/livres/recherche";

type ChampRechercheProps = {
  /** Recherche actuelle (paramètre ?q= de l'URL) */
  valeurInitiale: string;
  /** Page de la liste (ex. /librairie/livres) */
  chemin: string;
  /** Autres paramètres de l'URL à conserver pendant la recherche (section, type, état…) */
  parametres?: Record<string, string>;
  /** Textes déjà traduits */
  libelle: string;
  placeholder: string;
  libelleEffacer: string;
};

const DELAI = 300; // ms après la dernière frappe

/** URL de la liste avec ses paramètres, puis la recherche (q) si elle n'est pas vide. */
function construireUrl(chemin: string, parametres: Record<string, string>, recherche: string): string {
  const params = new URLSearchParams(parametres);
  const q = recherche.trim();
  if (q) params.set("q", q);
  const requete = params.toString();
  return requete ? `${chemin}?${requete}` : chemin;
}

/**
 * Champ de recherche d'une liste. La recherche est mise dans l'URL (?q=) :
 * elle se combine avec les autres filtres et survit au rafraîchissement.
 */
export function ChampRecherche({ valeurInitiale, chemin, parametres = {}, libelle, placeholder, libelleEffacer }: ChampRechercheProps) {
  const router = useRouter();
  const [texte, setTexte] = useState(valeurInitiale);
  const [enCours, startTransition] = useTransition();
  const minuteur = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(minuteur.current), []);

  const appliquer = (valeur: string) => {
    clearTimeout(minuteur.current);
    startTransition(() => router.replace(construireUrl(chemin, parametres, valeur), { scroll: false }));
  };

  const changer = (valeur: string) => {
    setTexte(valeur);
    clearTimeout(minuteur.current);
    minuteur.current = setTimeout(() => appliquer(valeur), DELAI);
  };

  const effacer = () => { setTexte(""); appliquer(""); };

  return (
    <form role="search" className="relative w-full sm:ms-auto sm:w-80" onSubmit={(e) => { e.preventDefault(); appliquer(texte); }}>
      <label htmlFor="recherche-livres" className="sr-only">{libelle}</label>
      <span className="pointer-events-none absolute start-3.5 top-1/2 flex -translate-y-1/2 text-page-subtle" aria-hidden="true">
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
        placeholder={placeholder}
        className="form-control h-11 rounded-xl border-transparent bg-field ps-10 pe-9 text-sm focus:bg-white [&::-webkit-search-cancel-button]:appearance-none"
        data-recherche
      />
      {texte && (
        <button type="button" onClick={effacer} aria-label={libelleEffacer} title={libelleEffacer} data-recherche-effacer
          className="absolute end-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-page-muted transition-colors hover:bg-[#f2f5f2] hover:text-page-fg">
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </form>
  );
}
