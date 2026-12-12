"use client";

import { useEffect, useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { ArrowDown, ArrowUp, BookOpen, Check, Layers, PackagePlus } from "lucide-react";
import { QUANTITE_MAX, type CleErreur, type Livre, type ResultatQuantite } from "@/lib/livres/types";
import { texteVariation } from "@/lib/livres/mouvements-types";
import { Compteur } from "./compteur";

type QuantiteModalProps = {
  livre: Livre;
  /** Server Action de l'espace concerné (chaque espace a son propre stock) */
  ajuster: (id: number, quantiteAttendue: number, nouvelle: string) => Promise<ResultatQuantite>;
  onHide: () => void;
  onSuccess: (resultat: Extract<ResultatQuantite, { statut: "succes" }>, ecart: number) => void;
  /** Variation du dernier mouvement de ce livre dans le MÊME système (null : aucun ; « erreur » : lecture impossible) */
  dernierMouvement: (id: number) => Promise<number | null | "erreur">;
  /** Texte d'aide sous la saisie (par défaut : aide générale) */
  aide?: string;
};

/**
 * Ajustement de la quantité : écart à ajouter (ou retirer) avec − / +, aperçu en direct
 * (+5, nouvelle quantité 505) avant d'appliquer. Enregistré comme mouvement d'ajustement.
 */
export function QuantiteModal({ livre, ajuster, onHide, onSuccess, dernierMouvement, aide }: QuantiteModalProps) {
  const t = useTranslations();
  const format = useFormatter();
  const [actuelle, setActuelle] = useState(livre.stock);
  const [saisie, setSaisie] = useState("0");
  const [erreur, setErreur] = useState<CleErreur | null>(null);
  /** Quantité disponible renvoyée avec l'erreur (ex. stock de l'Entrepôt insuffisant) */
  const [disponible, setDisponible] = useState(0);
  const [enCours, startTransition] = useTransition();
  // undefined : chargement ; lu une fois à l'ouverture (lecture seule)
  const [dernier, setDernier] = useState<number | null | "erreur" | undefined>(undefined);

  useEffect(() => {
    let actif = true;
    dernierMouvement(livre.id).then((v) => { if (actif) setDernier(v); }, () => { if (actif) setDernier("erreur"); });
    return () => { actif = false; };
  }, [dernierMouvement, livre.id]);

  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  const entier = /^[+-]?\d+$/.test(saisie.trim());
  const ecart = entier ? Number(saisie) : 0;
  const nouvelle = actuelle + ecart;
  const negative = entier && nouvelle < 0;
  const tropGrande = nouvelle > QUANTITE_MAX;
  const valide = entier && !negative && !tropGrande && ecart !== 0;
  const ecartTexte = `${ecart > 0 ? "+" : ecart < 0 ? "−" : ""}${nombre(Math.abs(ecart))}`;

  const appliquer = (e: React.FormEvent) => {
    e.preventDefault();
    if (enCours || !valide) return;
    setErreur(null);
    startTransition(async () => {
      const resultat = await ajuster(livre.id, actuelle, String(nouvelle));
      if (resultat.statut === "succes") { onSuccess(resultat, ecart); return; }
      setErreur(resultat.erreur);
      setDisponible(resultat.disponible ?? 0);
      if (resultat.quantiteActuelle !== undefined) setActuelle(resultat.quantiteActuelle);
    });
  };

  return (
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true}
      dialogClassName="sm:max-w-[25rem]" aria-labelledby="quantite-titre">
      <form noValidate onSubmit={appliquer}>
        <Modal.Header closeButton={!enCours} closeLabel={t("common.close")} className="px-4 py-3">
          <Modal.Title id="quantite-titre" className="flex items-center gap-2.5 text-base font-semibold">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#efeafc] text-[#5b3fc4]">
              <PackagePlus className="size-4" aria-hidden="true" />
            </span>
            {t("librairie.quantity.title")}
          </Modal.Title>
        </Modal.Header>

        <Modal.Body className="space-y-3 px-4 py-3">
          {/* Le livre et sa quantité actuelle */}
          <div className="flex items-center gap-2.5">
            <div className="flex aspect-[3/4] w-9 shrink-0 items-center justify-center overflow-hidden rounded bg-[#eef2ee]">
              {livre.imageUrl
                ? <img src={livre.imageUrl} alt="" className="size-full object-cover" />
                : <BookOpen className="size-4 text-page-subtle" aria-hidden="true" />}
            </div>
            <div className="min-w-0 text-xs leading-5">
              <p className="m-0 truncate text-sm font-semibold text-page-fg">{livre.nom}</p>
              <p className="m-0 text-page-muted">
                {t("librairie.quantity.current")} : <strong className="text-page-fg" data-quantite-actuelle={actuelle}>{nombre(actuelle)}</strong>
              </p>
              <p className="m-0 text-page-muted" data-dernier-mouvement={dernier === undefined ? "chargement" : dernier === null ? "aucun" : dernier}>
                {dernier === undefined ? <span className="text-page-subtle">{t("librairie.quantity.lastMovement")} : …</span>
                  : dernier === "erreur" ? <>{t("librairie.quantity.lastMovement")} : —</>
                  : dernier === null ? t("librairie.quantity.noMovement")
                  : <>{t("librairie.quantity.lastMovement")} : <strong className={dernier > 0 ? "text-[#17533a]" : "text-[#b4342d]"} dir="ltr">{texteVariation(dernier)}</strong></>}
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="quantite-ecart" className="form-label mb-1 text-sm">{t("librairie.quantity.delta")}</label>
            <div className="flex items-center gap-2.5">
              <div className="min-w-0 flex-1">
                <Compteur id="quantite-ecart" compact valeur={saisie} signe min={-actuelle} max={QUANTITE_MAX - actuelle}
                  onChange={(v) => { setSaisie(v); setErreur(null); }} invalide={negative || tropGrande}
                  libelleMoins={t("librairie.quantity.decrease")} libellePlus={t("librairie.quantity.increase")}
                  describedBy="quantite-apercu" autoFocus disabled={enCours} />
              </div>
              {/* Aperçu en direct de l'écart */}
              <span data-ecart={ecart} aria-hidden="true"
                className={`inline-flex h-10 shrink-0 items-center gap-1 rounded-lg px-3 text-base font-semibold tabular-nums ${
                  ecart > 0 ? "bg-[#e8f1eb] text-[#17533a]" : ecart < 0 ? "bg-red-50 text-[#b4342d]" : "bg-[#eef2ee] text-page-muted"}`}>
                {ecart > 0 && <ArrowUp className="size-4" aria-hidden="true" />}
                {ecart < 0 && <ArrowDown className="size-4" aria-hidden="true" />}
                <span dir="ltr">{ecartTexte}</span>
              </span>
            </div>
          </div>

          {/* Nouvelle quantité, en direct */}
          <div className="rounded-lg bg-[#f2f5f2] px-3 py-2.5">
            <p id="quantite-apercu" className={`m-0 flex items-center gap-2 text-sm font-medium ${negative ? "text-[#b4342d]" : "text-page-fg"}`} aria-live="polite">
              <Layers className="size-4 shrink-0 text-[#2f6fd1]" aria-hidden="true" />
              {negative ? t("librairie.quantity.negative") : <span data-nouvelle-quantite={nouvelle}>{t("librairie.quantity.newQuantity", { n: nombre(nouvelle) })}</span>}
            </p>
            <p className="m-0 mt-1 text-xs text-page-muted">{aide ?? t("librairie.quantity.hint")}</p>
          </div>

          {erreur && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
              {t(`librairie.errors.${erreur}`, { n: nombre(disponible) })}
            </div>
          )}
        </Modal.Body>

        <Modal.Footer className="px-4 py-2.5">
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onHide} disabled={enCours}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="btn btn-primary btn-sm inline-flex items-center gap-1.5" disabled={enCours || !valide}>
            {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
            {enCours ? t("librairie.quantity.saving") : t("librairie.quantity.apply")}
          </button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
