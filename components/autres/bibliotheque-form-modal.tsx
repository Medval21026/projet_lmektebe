"use client";

import { startTransition, useActionState, useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { ImageUp } from "lucide-react";
import { IMAGE_TAILLE_MAX, IMAGE_TYPES_ACCEPTES } from "@/lib/livres/types";
import {
  ETAT_BIBLIOTHEQUE_INITIAL,
  NOM_BIBLIOTHEQUE_MAX,
  TELEPHONE_BIBLIOTHEQUE_MAX,
  type BibliothequeAutre,
  type CleErreurBibliotheque,
  type EtatBibliotheque,
} from "@/lib/livres/autres-types";

type Props = {
  /** Bibliothèque à modifier ; absente = ajout */
  bibliotheque?: BibliothequeAutre;
  action: (etat: EtatBibliotheque, form: FormData) => Promise<EtatBibliotheque>;
  onHide: () => void;
  onSuccess: (nom: string, id: number) => void;
};

/** Ajout / modification d'une bibliothèque : nom, téléphone, commission (%), logo. */
export function BibliothequeFormModal({ bibliotheque, action, onHide, onSuccess }: Props) {
  const t = useTranslations("autres");
  const [etat, soumettre, enCours] = useActionState(action, ETAT_BIBLIOTHEQUE_INITIAL);
  const [apercu, setApercu] = useState<string | null>(bibliotheque?.logoUrl ?? null);
  const [erreurLogo, setErreurLogo] = useState<CleErreurBibliotheque | null>(null);
  const [nomFichier, setNomFichier] = useState<string | null>(null);
  const id = useId();
  const champ = (n: string) => `${id}-${n}`;

  useEffect(() => {
    if (etat.statut === "succes") onSuccess(etat.nom, etat.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etat]);
  useEffect(() => () => { if (apercu?.startsWith("blob:")) URL.revokeObjectURL(apercu); }, [apercu]);

  const erreurs = etat.statut === "erreur" ? etat.champs ?? {} : {};
  const message = (c: keyof typeof erreurs) => {
    const cle = c === "logo" ? erreurLogo ?? erreurs.logo : erreurs[c];
    return cle ? t(`errors.${cle}`) : null;
  };

  const choisirLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    setErreurLogo(null);
    setNomFichier(f?.name ?? null);
    if (!f) { setApercu(bibliotheque?.logoUrl ?? null); return; }
    if (!(IMAGE_TYPES_ACCEPTES as readonly string[]).includes(f.type)) setErreurLogo("imageType");
    else if (f.size > IMAGE_TAILLE_MAX) setErreurLogo("imageSize");
    setApercu(URL.createObjectURL(f));
  };

  return (
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true} aria-labelledby={champ("titre")} data-modale-bibliotheque>
      <form noValidate onSubmit={(e) => {
        e.preventDefault();
        if (erreurLogo || enCours) return;
        const donnees = new FormData(e.currentTarget);
        startTransition(() => soumettre(donnees));
      }}>
        <Modal.Header closeButton={!enCours} closeLabel={t("cancel")}>
          <Modal.Title id={champ("titre")} className="text-lg font-semibold">{bibliotheque ? t("form.editTitle") : t("form.addTitle")}</Modal.Title>
        </Modal.Header>
        <Modal.Body className="space-y-4">
          {etat.statut === "erreur" && etat.erreur && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{t(`errors.${etat.erreur}`)}</div>
          )}
          <div>
            <label htmlFor={champ("nom")} className="form-label">{t("form.name")}</label>
            <input id={champ("nom")} name="nom" required maxLength={NOM_BIBLIOTHEQUE_MAX} defaultValue={bibliotheque?.nom} dir="auto" autoFocus
              className={`form-control ${erreurs.nom ? "is-invalid" : ""}`} data-champ-nom />
            {message("nom") && <div className="invalid-feedback">{message("nom")}</div>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={champ("tel")} className="form-label">{t("form.phone")}</label>
              <input id={champ("tel")} name="telephone" type="tel" inputMode="tel" dir="ltr" maxLength={TELEPHONE_BIBLIOTHEQUE_MAX} defaultValue={bibliotheque?.telephone ?? ""}
                className={`form-control ${erreurs.telephone ? "is-invalid" : ""}`} data-champ-telephone />
              {message("telephone") && <div className="invalid-feedback">{message("telephone")}</div>}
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
                : bibliotheque && <div id={champ("commission-aide")} className="form-text">{t("form.commissionHint")}</div>}
            </div>
          </div>
          <div>
            <label htmlFor={champ("logo")} className="form-label">{t("form.logo")}</label>
            <div className="flex items-center gap-3">
              <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-card-border bg-[#f4f6f3]">
                {apercu ? <img src={apercu} alt="" className="size-full object-contain" /> : <ImageUp className="size-5 text-page-subtle" aria-hidden="true" />}
              </span>
              <div className="min-w-0 flex-1">
                <input id={champ("logo")} name="logo" type="file" accept={IMAGE_TYPES_ACCEPTES.join(",")} onChange={choisirLogo} className="peer sr-only" />
                <label htmlFor={champ("logo")} className={`form-control flex cursor-pointer items-center gap-3 py-1.5 ${message("logo") ? "is-invalid" : ""}`}>
                  <span className="btn btn-outline-secondary btn-sm shrink-0">{t("form.chooseLogo")}</span>
                  <span className="truncate text-sm text-page-muted">{nomFichier ?? t("form.noFile")}</span>
                </label>
                {message("logo") ? <div className="invalid-feedback">{message("logo")}</div> : <div className="form-text">{t("form.logoHint")}</div>}
              </div>
            </div>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <button type="button" className="btn btn-outline-secondary" onClick={onHide} disabled={enCours}>{t("cancel")}</button>
          <button type="submit" className="btn btn-primary inline-flex items-center gap-2" disabled={enCours || !!erreurLogo} data-enregistrer-bibliotheque>
            {enCours && <Spinner animation="border" size="sm" aria-hidden="true" />}
            {enCours ? t("form.saving") : t("form.save")}
          </button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
