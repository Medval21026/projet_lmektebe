"use client";

import { startTransition, useActionState, useEffect, useId } from "react";
import { useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import {
  ETAT_ASSOCIEE_INITIAL,
  NOM_ASSOCIEE_MAX,
  TELEPHONE_ASSOCIEE_MAX,
  type BibliothequeAssociee,
  type EtatAssociee,
} from "@/lib/livres/associees-types";

type Props = {
  /** Bibliothèque à modifier ; absente = création */
  bibliotheque?: BibliothequeAssociee;
  action: (etat: EtatAssociee, form: FormData) => Promise<EtatAssociee>;
  onHide: () => void;
  onSuccess: (nom: string, id: number) => void;
};

/** Aujourd'hui (AAAA-MM-JJ) à l'heure de Nouakchott : date de création proposée. */
const aujourdhui = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nouakchott", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/** Fiche d'une bibliothèque associée : nom, téléphone, commission (%), date de création. */
export function FicheAssocieeModal({ bibliotheque, action, onHide, onSuccess }: Props) {
  const t = useTranslations("associees");
  const [etat, soumettre, enCours] = useActionState(action, ETAT_ASSOCIEE_INITIAL);
  const id = useId();
  const champ = (n: string) => `${id}-${n}`;

  useEffect(() => {
    if (etat.statut === "succes") onSuccess(etat.nom, etat.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etat]);

  const erreurs = etat.statut === "erreur" ? etat.champs ?? {} : {};
  const message = (c: keyof typeof erreurs) => (erreurs[c] ? t(`errors.${erreurs[c]}`) : null);

  return (
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true} aria-labelledby={champ("titre")} data-modale-associee>
      <form noValidate onSubmit={(e) => {
        e.preventDefault();
        if (enCours) return;
        const donnees = new FormData(e.currentTarget);
        startTransition(() => soumettre(donnees));
      }}>
        <Modal.Header closeButton={!enCours} closeLabel={t("cancel")}>
          <Modal.Title id={champ("titre")} className="text-lg font-semibold">{bibliotheque ? t("form.editTitle") : t("form.addTitle")}</Modal.Title>
        </Modal.Header>
        <Modal.Body className="space-y-4">
          {etat.statut === "erreur" && etat.erreur && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert" data-erreur-fiche>{t(`errors.${etat.erreur}`)}</div>
          )}
          <div>
            <label htmlFor={champ("nom")} className="form-label">{t("form.name")}</label>
            <input id={champ("nom")} name="nom" required maxLength={NOM_ASSOCIEE_MAX} defaultValue={bibliotheque?.nom} dir="auto" autoFocus
              className={`form-control ${erreurs.nom ? "is-invalid" : ""}`} data-champ-nom />
            {message("nom") && <div className="invalid-feedback">{message("nom")}</div>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={champ("tel")} className="form-label">{t("form.phone")}</label>
              <input id={champ("tel")} name="telephone" type="tel" inputMode="tel" dir="ltr" maxLength={TELEPHONE_ASSOCIEE_MAX} defaultValue={bibliotheque?.telephone ?? ""}
                className={`form-control ${erreurs.telephone ? "is-invalid" : ""}`} data-champ-telephone />
              {message("telephone") && <div className="invalid-feedback">{message("telephone")}</div>}
            </div>
            <div>
              <label htmlFor={champ("date")} className="form-label">{t("form.date")}</label>
              <input id={champ("date")} name="dateCreation" type="date" required dir="ltr" defaultValue={bibliotheque?.dateCreation ?? aujourdhui()}
                className={`form-control ${erreurs.dateCreation ? "is-invalid" : ""}`} data-champ-date />
              {message("dateCreation") && <div className="invalid-feedback">{message("dateCreation")}</div>}
            </div>
          </div>
          <div>
            <label htmlFor={champ("commission")} className="form-label">{t("form.commission")}</label>
            <div className="relative" dir="ltr">
              <input id={champ("commission")} name="commission" type="text" inputMode="decimal" required defaultValue={bibliotheque ? String(bibliotheque.commission) : ""}
                placeholder="20" className={`form-control pe-8 ${erreurs.commission ? "is-invalid bg-none!" : ""}`} aria-describedby={champ("commission-aide")} data-champ-commission />
              <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-sm text-page-subtle">%</span>
            </div>
            {message("commission")
              ? <div className="mt-1 text-sm text-[#c2413a]">{message("commission")}</div>
              : <div id={champ("commission-aide")} className="form-text">{t("form.commissionHint")}</div>}
          </div>
        </Modal.Body>
        <Modal.Footer>
          <button type="button" className="btn btn-outline-secondary" onClick={onHide} disabled={enCours}>{t("cancel")}</button>
          <button type="submit" className="btn btn-primary inline-flex items-center gap-2" disabled={enCours} data-enregistrer-associee>
            {enCours && <Spinner animation="border" size="sm" aria-hidden="true" />}
            {enCours ? t("form.saving") : t("form.save")}
          </button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
