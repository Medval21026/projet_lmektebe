"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { Check, ClipboardList } from "lucide-react";
import type { SaisieDemande } from "@/app/librairie/demandes-clients/actions";
import { NOM_LIVRE_LONGUEUR_MAX, TELEPHONE_LONGUEUR_MAX, type ChampDemande, type CleErreurDemande, type ResultatDemande } from "@/lib/livres/demandes-types";
import { QUANTITE_MAX } from "@/lib/livres/types";
import { Compteur } from "../compteur";

type DemandeFormModalProps = {
  creer: (saisie: SaisieDemande) => Promise<ResultatDemande>;
  onHide: () => void;
  onSuccess: (nomLivre: string) => void;
};

/** Nouvelle demande d'un client (modale compacte). Seuls le nom du livre et la quantité sont obligatoires. */
export function DemandeFormModal({ creer, onHide, onSuccess }: DemandeFormModalProps) {
  const t = useTranslations("clientOrders");
  const tc = useTranslations("common");
  const [saisie, setSaisie] = useState<SaisieDemande>({ telephone: "", nomLivre: "", quantite: "1", prixConvenu: "" });
  const [champs, setChamps] = useState<Partial<Record<ChampDemande, CleErreurDemande>>>({});
  const [erreur, setErreur] = useState<CleErreurDemande | null>(null);
  const [enCours, startTransition] = useTransition();

  const changer = (champ: keyof SaisieDemande, valeur: string) => {
    setSaisie((s) => ({ ...s, [champ]: valeur }));
    setChamps((c) => ({ ...c, [champ === "nomLivre" ? "nomLivre" : champ]: undefined }));
  };
  const messageChamp = (champ: ChampDemande) => (champs[champ] ? t(`errors.${champs[champ]}`) : null);

  const soumettre = (e: React.FormEvent) => {
    e.preventDefault();
    if (enCours) return;
    setErreur(null);
    startTransition(async () => {
      const r = await creer(saisie);
      if (r.statut === "succes") { onSuccess(r.nomLivre); return; }
      setChamps(r.champs ?? {});
      setErreur(r.erreur ?? null);
    });
  };

  return (
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true} dialogClassName="sm:max-w-[26rem]" aria-labelledby="demande-titre">
      <form noValidate onSubmit={soumettre}>
        <Modal.Header closeButton={!enCours} closeLabel={tc("close")} className="px-4 py-3">
          <Modal.Title id="demande-titre" className="flex items-center gap-2.5 text-base font-semibold">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#e8f5ee] text-[#22804f]">
              <ClipboardList className="size-4" aria-hidden="true" />
            </span>
            {t("form.title")}
          </Modal.Title>
        </Modal.Header>

        <Modal.Body className="space-y-3 px-4 py-3">
          {erreur && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{t(`errors.${erreur}`)}</div>}

          <div>
            <label htmlFor="demande-livre" className="form-label mb-1 text-sm">{t("form.bookName")}</label>
            <input id="demande-livre" name="nomLivre" dir="auto" autoComplete="off" autoFocus maxLength={NOM_LIVRE_LONGUEUR_MAX}
              value={saisie.nomLivre} onChange={(e) => changer("nomLivre", e.target.value)} disabled={enCours}
              aria-invalid={!!champs.nomLivre || undefined} className={`form-control ${champs.nomLivre ? "is-invalid" : ""}`} />
            {messageChamp("nomLivre") && <div className="invalid-feedback">{messageChamp("nomLivre")}</div>}
          </div>

          <div>
            <label htmlFor="demande-telephone" className="form-label mb-1 text-sm">
              {t("form.phone")} <span className="text-page-muted">({t("form.optional")})</span>
            </label>
            {/* Numéro toujours de gauche à droite, même en arabe */}
            <input id="demande-telephone" name="telephone" type="tel" inputMode="tel" dir="ltr" autoComplete="off" maxLength={TELEPHONE_LONGUEUR_MAX}
              placeholder={t("form.phonePlaceholder")} value={saisie.telephone} onChange={(e) => changer("telephone", e.target.value)} disabled={enCours}
              aria-invalid={!!champs.telephone || undefined} className={`form-control text-start rtl:text-end ${champs.telephone ? "is-invalid" : ""}`} />
            {messageChamp("telephone") && <div className="invalid-feedback">{messageChamp("telephone")}</div>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="demande-quantite" className="form-label mb-1 text-sm">{t("form.quantity")}</label>
              <Compteur id="demande-quantite" compact valeur={saisie.quantite} min={1} max={QUANTITE_MAX}
                onChange={(v) => changer("quantite", v)} invalide={!!champs.quantite}
                libelleMoins={t("form.decrease")} libellePlus={t("form.increase")} disabled={enCours} />
              {messageChamp("quantite") && <div className="mt-1 text-sm text-[#c2413a]">{messageChamp("quantite")}</div>}
            </div>
            <div>
              <label htmlFor="demande-prix" className="form-label mb-1 text-sm">
                {t("form.agreedPrice")}
              </label>
              <div dir="ltr" className="relative">
                <input id="demande-prix" name="prixConvenu" type="text" inputMode="decimal" autoComplete="off" value={saisie.prixConvenu}
                  onChange={(e) => changer("prixConvenu", e.target.value.replace(/[^\d.,]/g, ""))} disabled={enCours}
                  placeholder={t("form.optional")} aria-invalid={!!champs.prixConvenu || undefined}
                  className={`form-control h-10 pe-12 tabular-nums ${champs.prixConvenu ? "is-invalid" : ""}`} />
                <span className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 text-xs text-page-muted">MRU</span>
              </div>
              {messageChamp("prixConvenu") && <div className="mt-1 text-sm text-[#c2413a]">{messageChamp("prixConvenu")}</div>}
            </div>
          </div>

          <p className="m-0 text-xs text-page-muted">{t("form.hint")}</p>
        </Modal.Body>

        <Modal.Footer className="px-4 py-2.5">
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onHide} disabled={enCours}>{tc("cancel")}</button>
          <button type="submit" className="btn btn-primary btn-sm inline-flex items-center gap-1.5" disabled={enCours}>
            {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
            {enCours ? t("form.saving") : t("form.save")}
          </button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
