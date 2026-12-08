"use client";

import { startTransition, useActionState, useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { ImageUp, X } from "lucide-react";
import {
  EDITION_LONGUEUR_MAX,
  ETAT_INITIAL,
  IMAGE_TAILLE_MAX,
  IMAGE_TYPES_ACCEPTES,
  PROPRIETES_LIVRE,
  TYPES_LIVRE,
  type CleErreur,
  type EtatAction,
  type Livre,
  type ProprieteLivre,
  type TypeLivre,
} from "@/lib/livres/types";

export type ActionFormulaire = (etat: EtatAction, form: FormData) => Promise<EtatAction>;

/** Aujourd'hui (AAAA-MM-JJ) à l'heure de Nouakchott */
const aujourdhui = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nouakchott", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

type LivreFormModalProps = {
  show: boolean;
  /** Livre à modifier ; absent = ajout. */
  livre?: Livre;
  /** Type présélectionné pour un nouveau livre (filtre actif de la page) */
  typeParDefaut?: TypeLivre;
  /** Affiche le champ « Propriété du livre » (Ma librairie uniquement) */
  avecPropriete?: boolean;
  /** Propriété présélectionnée pour un nouveau livre (section active de la page) */
  proprieteParDefaut?: ProprieteLivre;
  /** Ajout d'un livre d'une bibliothèque des autres : quantité déposée et date de dépôt */
  avecDepot?: boolean;
  action: ActionFormulaire;
  onHide: () => void;
  onSuccess: (nom: string) => void;
};

/** Modale Bootstrap d'ajout / de modification d'un livre. */
export function LivreFormModal({ show, livre, typeParDefaut, avecPropriete, proprieteParDefaut, avecDepot, action, onHide, onSuccess }: LivreFormModalProps) {
  const t = useTranslations();
  const [etat, soumettre, enCours] = useActionState(action, ETAT_INITIAL);
  const [apercu, setApercu] = useState<string | null>(livre?.imageUrl ?? null);
  const [erreurImage, setErreurImage] = useState<CleErreur | null>(null);
  const [nomFichier, setNomFichier] = useState<string | null>(null);
  const [propriete, setPropriete] = useState<ProprieteLivre | null>(livre ? livre.propriete ?? null : proprieteParDefaut ?? null);
  const id = useId();

  useEffect(() => {
    if (etat.statut === "succes") onSuccess(etat.nom);
    // onSuccess change à chaque rendu du parent : on ne réagit qu'au jeton du résultat
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etat]);

  // Libère l'URL d'aperçu locale
  useEffect(() => () => { if (apercu?.startsWith("blob:")) URL.revokeObjectURL(apercu); }, [apercu]);

  const erreurs = etat.statut === "erreur" ? etat.champs ?? {} : {};
  const erreurChamp = (champ: keyof typeof erreurs) => {
    const cle = champ === "image" ? erreurImage ?? erreurs.image : erreurs[champ];
    return cle ? t(`librairie.errors.${cle}`) : null;
  };

  const choisirImage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const fichier = event.target.files?.[0];
    setErreurImage(null);
    setNomFichier(fichier?.name ?? null);
    if (!fichier) { setApercu(livre?.imageUrl ?? null); return; }
    if (!(IMAGE_TYPES_ACCEPTES as readonly string[]).includes(fichier.type)) setErreurImage("imageType");
    else if (fichier.size > IMAGE_TAILLE_MAX) setErreurImage("imageSize");
    setApercu(URL.createObjectURL(fichier));
  };

  const titre = livre ? t("librairie.form.editTitle") : t("librairie.form.addTitle");
  const champ = (nom: string) => `${id}-${nom}`;

  return (
    <Modal show={show} onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true} aria-labelledby={champ("titre")}>
      {/* Soumission manuelle (et non <form action>) : React ne vide pas le formulaire
          quand le serveur renvoie des erreurs. noValidate : messages traduits du serveur
          plutôt que les bulles du navigateur (qui ignorent la langue choisie). */}
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (erreurImage || enCours) return;
          const donnees = new FormData(e.currentTarget);
          startTransition(() => soumettre(donnees));
        }}
      >
        <Modal.Header closeButton={!enCours} closeLabel={t("common.close")}>
          <Modal.Title id={champ("titre")} className="text-lg font-semibold">{titre}</Modal.Title>
        </Modal.Header>

        <Modal.Body className="space-y-4">
          {etat.statut === "erreur" && etat.erreur && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
              {t(`librairie.errors.${etat.erreur}`)}
            </div>
          )}

          <div>
            <label htmlFor={champ("nom")} className="form-label">{t("librairie.form.name")}</label>
            <input id={champ("nom")} name="nom" required maxLength={200} defaultValue={livre?.nom}
              className={`form-control ${erreurs.nom ? "is-invalid" : ""}`} autoFocus />
            {erreurChamp("nom") && <div className="invalid-feedback">{erreurChamp("nom")}</div>}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={champ("type")} className="form-label">{t("librairie.form.type")}</label>
              <select id={champ("type")} name="type" required defaultValue={livre?.type ?? typeParDefaut ?? ""}
                className={`form-select ${erreurs.type ? "is-invalid" : ""}`}>
                <option value="" disabled>{t("librairie.form.typePlaceholder")}</option>
                {TYPES_LIVRE.map((type) => <option key={type} value={type}>{t(`common.bookTypes.${type}`)}</option>)}
              </select>
              {erreurChamp("type") && <div className="invalid-feedback">{erreurChamp("type")}</div>}
            </div>
            <div>
              <label htmlFor={champ("prix")} className="form-label">
                {t("librairie.form.price")} <span className="text-page-muted">({t("common.currency")})</span>
              </label>
              <input id={champ("prix")} name="prixVente" type="number" required min={0} step="0.01" inputMode="decimal" dir="ltr"
                defaultValue={livre?.prixVente} className={`form-control ${erreurs.prixVente ? "is-invalid" : ""}`} />
              {erreurChamp("prixVente") && <div className="invalid-feedback">{erreurChamp("prixVente")}</div>}
            </div>
          </div>

          <div>
            <label htmlFor={champ("edition")} className="form-label">
              {t("librairie.form.edition")} <span className="text-page-muted">({t("librairie.form.optional")})</span>
            </label>
            {/* dir="auto" : le texte saisi (arabe ou français) garde son propre sens d'écriture */}
            <input id={champ("edition")} name="edition" maxLength={EDITION_LONGUEUR_MAX} defaultValue={livre?.edition ?? ""} dir="auto"
              autoComplete="off" placeholder={t("librairie.form.editionPlaceholder")}
              className={`form-control ${erreurs.edition ? "is-invalid" : ""}`} />
            {erreurChamp("edition") && <div className="invalid-feedback">{erreurChamp("edition")}</div>}
          </div>

          {avecDepot && !livre && (
            <div className="grid gap-4 sm:grid-cols-2" data-champs-depot>
              <div>
                <label htmlFor={champ("quantiteDepot")} className="form-label">{t("autres.form.depositQuantity")}</label>
                <input id={champ("quantiteDepot")} name="quantiteDepot" type="number" required min={1} step={1} inputMode="numeric" dir="ltr"
                  className={`form-control ${erreurs.quantiteDepot ? "is-invalid" : ""}`} />
                {erreurChamp("quantiteDepot") && <div className="invalid-feedback">{erreurChamp("quantiteDepot")}</div>}
              </div>
              <div>
                <label htmlFor={champ("dateDepot")} className="form-label">{t("autres.form.depositDate")}</label>
                <input id={champ("dateDepot")} name="dateDepot" type="date" required dir="ltr" defaultValue={aujourdhui()} max={aujourdhui()}
                  className={`form-control ${erreurs.dateDepot ? "is-invalid" : ""}`} />
                {erreurChamp("dateDepot") && <div className="invalid-feedback">{erreurChamp("dateDepot")}</div>}
              </div>
            </div>
          )}

          {avecPropriete && (
            // Choix unique et facultatif : boutons radio, avec « Effacer le choix » pour revenir à « non précisée »
            <fieldset aria-describedby={erreurChamp("propriete") ? champ("propriete-erreur") : undefined}>
              <div className="mb-2 flex items-center justify-between gap-3">
                <legend className="form-label float-none m-0 w-auto p-0 text-base">
                  {t("librairie.form.ownership")} <span className="text-page-muted">({t("librairie.form.optional")})</span>
                </legend>
                {propriete && (
                  <button type="button" onClick={() => setPropriete(null)} data-propriete-effacer
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-page-muted transition-colors hover:bg-[#f4f6f9] hover:text-page-fg">
                    <X className="size-3.5" aria-hidden="true" />
                    {t("librairie.form.ownershipClear")}
                  </button>
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {PROPRIETES_LIVRE.map((valeur) => (
                  <label key={valeur} htmlFor={champ(`propriete-${valeur}`)}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors has-[:focus-visible]:shadow-[0_0_0_0.25rem_rgba(69,164,104,0.25)] ${
                      propriete === valeur ? "border-[#45a468] bg-[#f1faf4] font-medium text-page-fg" : "border-[#dee2e6] text-page-fg hover:bg-[#f8f9fb]"
                    }`}>
                    <input type="radio" id={champ(`propriete-${valeur}`)} name="propriete" value={valeur}
                      checked={propriete === valeur} onChange={() => setPropriete(valeur)} className="form-check-input m-0 shrink-0" />
                    {t(`librairie.ownership.${valeur}`)}
                  </label>
                ))}
              </div>
              {erreurChamp("propriete") && <div id={champ("propriete-erreur")} className="mt-1 text-sm text-[#c2413a]">{erreurChamp("propriete")}</div>}
            </fieldset>
          )}

          <div>
            <label htmlFor={champ("image")} className="form-label">{t("librairie.form.image")}</label>
            {apercu && (
              <div className="mb-2 h-36 rounded-lg border border-card-border bg-cover bg-center"
                style={{ backgroundImage: `url("${apercu}")` }} role="img" aria-label={t("librairie.form.preview")} />
            )}
            {/* Champ natif masqué visuellement (son texte ne suit pas la langue de l'application) */}
            <input id={champ("image")} name="image" type="file" accept={IMAGE_TYPES_ACCEPTES.join(",")} onChange={choisirImage}
              className="peer sr-only" aria-describedby={champ("image-aide")} />
            <label htmlFor={champ("image")}
              className={`form-control flex cursor-pointer items-center gap-3 py-1.5 peer-focus-visible:border-[#45a468] peer-focus-visible:shadow-[0_0_0_0.25rem_rgba(69,164,104,0.25)] ${erreurChamp("image") ? "is-invalid" : ""}`}>
              <span className="btn btn-outline-secondary btn-sm inline-flex shrink-0 items-center gap-1.5">
                <ImageUp className="size-4" aria-hidden="true" />
                {t("librairie.form.chooseFile")}
              </span>
              <span className="truncate text-sm text-page-muted">{nomFichier ?? t("librairie.form.noFile")}</span>
            </label>
            {erreurChamp("image")
              ? <div className="invalid-feedback">{erreurChamp("image")}</div>
              : <div id={champ("image-aide")} className="form-text">{t("librairie.form.imageHint")} {livre?.imageUrl ? t("librairie.form.imageKeep") : ""}</div>}
          </div>
        </Modal.Body>

        <Modal.Footer>
          <button type="button" className="btn btn-outline-secondary" onClick={onHide} disabled={enCours}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="btn btn-primary inline-flex items-center gap-2" disabled={enCours || !!erreurImage}>
            {enCours && <Spinner animation="border" size="sm" aria-hidden="true" />}
            {enCours ? t("librairie.form.saving") : t("librairie.form.save")}
          </button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
