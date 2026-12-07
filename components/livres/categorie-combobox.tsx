"use client";

import { useId, useMemo, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import Spinner from "react-bootstrap/Spinner";
import { Check, ChevronDown, Plus } from "lucide-react";
import type { ResultatCategorie } from "@/app/librairie/actions";
import { cleRecherche, nomCategorie, normaliserNom, trouverCategorie } from "@/lib/livres/categories";
import type { Categorie, CleErreur } from "@/lib/livres/types";

type CategorieComboboxProps = {
  /** id du champ de saisie (pour le <label>) */
  id: string;
  /** nom du champ caché envoyé avec le formulaire (id de la catégorie) */
  name: string;
  categories: Categorie[];
  defaultValue?: number;
  invalid?: boolean;
  describedBy?: string;
  /** Server Action de l'espace concerné (chaque espace a ses catégories) */
  creerCategorie: (nomAr: string, nomFr: string) => Promise<ResultatCategorie>;
};

type Creation = { nomAr: string; nomFr: string };

/**
 * Select intelligent : recherche pendant la saisie (noms arabe et français),
 * ajout d'une catégorie absente puis sélection automatique, sans doublon.
 */
export function CategorieCombobox({ id, name, categories, defaultValue, invalid, describedBy, creerCategorie }: CategorieComboboxProps) {
  const t = useTranslations("librairie.form");
  const tErreurs = useTranslations("librairie.errors");
  const locale = useLocale();
  const listeId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const autreNomRef = useRef<HTMLInputElement>(null);

  const [liste, setListe] = useState(categories);
  const [selection, setSelection] = useState<number | null>(defaultValue ?? null);
  const [saisie, setSaisie] = useState<string | null>(null); // null = afficher la catégorie choisie
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(-1);
  const [creation, setCreation] = useState<Creation | null>(null);
  const [erreurCreation, setErreurCreation] = useState<CleErreur | null>(null);
  const [info, setInfo] = useState<"existait" | "creee" | null>(null);
  const [enCreation, startTransition] = useTransition();

  const choisie = liste.find((c) => c.id === selection);
  const texte = saisie ?? (choisie ? nomCategorie(choisie, locale) : "");

  const resultats = useMemo(() => {
    const q = cleRecherche(saisie ?? "");
    const filtres = q ? liste.filter((c) => [c.nomAr, c.nomFr].some((n) => n && cleRecherche(n).includes(q))) : liste;
    return [...filtres].sort((a, b) => nomCategorie(a, locale).localeCompare(nomCategorie(b, locale), locale));
  }, [liste, saisie, locale]);

  const saisieNormalisee = normaliserNom(saisie ?? "");
  const peutAjouter = saisieNormalisee !== "" && !trouverCategorie(liste, saisieNormalisee);
  const nbOptions = resultats.length + (peutAjouter ? 1 : 0);
  const optionId = (i: number) => `${listeId}-option-${i}`;

  const ouvrir = () => setOuvert(true);
  const fermer = () => { setOuvert(false); setActif(-1); };

  const choisir = (categorie: Categorie) => {
    setSelection(categorie.id);
    setSaisie(null);
    setCreation(null);
    setErreurCreation(null);
    fermer();
  };

  const demarrerCreation = () => {
    setCreation(locale === "ar" ? { nomAr: saisieNormalisee, nomFr: "" } : { nomAr: "", nomFr: saisieNormalisee });
    setErreurCreation(null);
    fermer();
    setTimeout(() => autreNomRef.current?.focus(), 0); // compléter le nom dans l'autre langue
  };

  const activer = (i: number) => (i < resultats.length ? choisir(resultats[i]) : demarrerCreation());

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!ouvert) ouvrir();
      setActif((i) => Math.min(i + 1, nbOptions - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActif((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      if (ouvert || saisie !== null) e.preventDefault(); // ne pas soumettre le formulaire du livre
      if (ouvert && actif >= 0 && actif < nbOptions) activer(actif);
      else if (ouvert && resultats.length === 1 && !peutAjouter) choisir(resultats[0]);
    } else if (e.key === "Escape" && ouvert) {
      e.stopPropagation(); // fermer la liste, pas la modale
      setSaisie(null);
      fermer();
    }
  };

  const onBlur = () => {
    // Saisie exacte d'une catégorie existante : la sélectionner ; sinon revenir au choix précédent
    const correspondance = saisie !== null ? trouverCategorie(liste, saisie) : undefined;
    if (correspondance) setSelection(correspondance.id);
    if (!creation) setSaisie(null);
    fermer();
  };

  const confirmerCreation = () => {
    if (!creation) return;
    if (!normaliserNom(creation.nomAr) || !normaliserNom(creation.nomFr)) {
      setErreurCreation("categoryNamesRequired");
      return;
    }
    startTransition(async () => {
      const resultat = await creerCategorie(creation.nomAr, creation.nomFr);
      if (resultat.statut === "erreur") { setErreurCreation(resultat.erreur); return; }
      const { categorie, existait } = resultat;
      setListe((l) => (l.some((c) => c.id === categorie.id) ? l : [...l, categorie]));
      choisir(categorie);
      setInfo(existait ? "existait" : "creee");
      inputRef.current?.focus();
    });
  };

  const champCreation = (langue: "ar" | "fr") => {
    const cle = langue === "ar" ? "nomAr" : "nomFr";
    const estAutreLangue = langue !== locale;
    return (
      <div>
        <label htmlFor={`${id}-${langue}`} className="form-label mb-1 text-xs font-medium">
          {langue === "ar" ? t("nameAr") : t("nameFr")}
        </label>
        <input
          id={`${id}-${langue}`}
          ref={estAutreLangue ? autreNomRef : undefined}
          lang={langue}
          dir={langue === "ar" ? "rtl" : "ltr"}
          maxLength={100}
          value={creation?.[cle] ?? ""}
          onChange={(e) => setCreation((c) => (c ? { ...c, [cle]: e.target.value } : c))}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); confirmerCreation(); } }}
          className={`form-control form-control-sm ${erreurCreation && !normaliserNom(creation?.[cle] ?? "") ? "is-invalid" : ""}`}
          disabled={enCreation}
        />
      </div>
    );
  };

  return (
    <div>
      <input type="hidden" name={name} value={selection ?? ""} />
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={ouvert}
          aria-controls={listeId}
          aria-autocomplete="list"
          aria-activedescendant={ouvert && actif >= 0 ? optionId(actif) : undefined}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          autoComplete="off"
          placeholder={t("categorySearch")}
          value={texte}
          onChange={(e) => { setSaisie(e.target.value); setInfo(null); ouvrir(); setActif(0); }}
          onFocus={ouvrir}
          onClick={ouvrir}
          onBlur={onBlur}
          onKeyDown={onKeyDown}
          className={`form-control bg-none pe-10 ${invalid ? "is-invalid" : ""}`}
        />
        <ChevronDown
          className={`pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-page-muted transition-transform ${ouvert ? "rotate-180" : ""}`}
          aria-hidden="true"
        />

        {ouvert && (
          <ul
            id={listeId}
            role="listbox"
            className="absolute inset-x-0 top-full z-20 m-0 mt-1 max-h-64 list-none overflow-auto rounded-lg border border-card-border bg-white p-1 shadow-lg"
            onMouseDown={(e) => e.preventDefault()} // garder le focus dans le champ
          >
            {resultats.map((c, i) => {
              const autreNom = locale === "ar" ? c.nomFr : c.nomAr;
              const estChoisie = c.id === selection;
              return (
                <li
                  key={c.id}
                  id={optionId(i)}
                  role="option"
                  aria-selected={estChoisie}
                  onClick={() => choisir(c)}
                  onMouseEnter={() => setActif(i)}
                  className={`flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm ${i === actif ? "bg-[#eef6f1]" : ""}`}
                >
                  <Check className={`size-4 shrink-0 text-[#22804f] ${estChoisie ? "" : "invisible"}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-page-fg">{nomCategorie(c, locale)}</span>
                  {autreNom && (
                    <span className="truncate text-xs text-page-subtle" lang={locale === "ar" ? "fr" : "ar"} dir="auto">{autreNom}</span>
                  )}
                </li>
              );
            })}
            {resultats.length === 0 && !peutAjouter && (
              <li className="px-3 py-2 text-sm text-page-muted" role="presentation">{t("noResults")}</li>
            )}
            {peutAjouter && (
              <li
                id={optionId(resultats.length)}
                role="option"
                aria-selected={false}
                onClick={demarrerCreation}
                onMouseEnter={() => setActif(resultats.length)}
                className={`flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-[#1d6b43] ${
                  actif === resultats.length ? "bg-[#eef6f1]" : ""
                } ${resultats.length ? "mt-1 border-t border-card-border" : ""}`}
              >
                <Plus className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{t("addCategory", { name: saisieNormalisee })}</span>
              </li>
            )}
          </ul>
        )}
      </div>

      {creation && (
        <div className="mt-2 space-y-3 rounded-lg border border-card-border bg-[#f8faf9] p-3" role="group" aria-label={t("newCategory")}>
          <p className="m-0 text-sm font-semibold text-page-fg">{t("newCategory")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {champCreation("ar")}
            {champCreation("fr")}
          </div>
          {erreurCreation && <p className="m-0 text-sm text-red-700" role="alert">{tErreurs(erreurCreation)}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" disabled={enCreation}
              onClick={() => { setCreation(null); setErreurCreation(null); setSaisie(null); inputRef.current?.focus(); }}>
              {t("cancelCategory")}
            </button>
            <button type="button" className="btn btn-primary btn-sm inline-flex items-center gap-1.5" disabled={enCreation} onClick={confirmerCreation}>
              {enCreation ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
              {enCreation ? t("creatingCategory") : t("createCategory")}
            </button>
          </div>
        </div>
      )}

      {info && (
        <p className="m-0 mt-1 text-xs text-[#1d6b43]" role="status">
          {info === "existait" ? t("existingSelected") : t("categoryCreated")}
        </p>
      )}
    </div>
  );
}
