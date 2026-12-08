"use client";

import { useState, useTransition } from "react";
import { useTranslations, useLocale } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { Check, Info, PackagePlus, ShoppingBag } from "lucide-react";
import {
  VENDEUR_LONGUEUR_MAX,
  type ChampAchat,
  type CleErreurDemande,
  type DemandeClient,
  type DonneesAchat,
  type ResultatAchat,
} from "@/lib/livres/demandes-types";
import { QUANTITE_MAX, TYPES_LIVRE, type TypeLivre } from "@/lib/livres/types";
import { Compteur } from "../compteur";
import { useFormats } from "./statut-demande";
import { uniteMonnaie } from "@/lib/format/montant";

type AchatDemandeModalProps = {
  demande: DemandeClient;
  acheter: (id: number, saisie: DonneesAchat) => Promise<ResultatAchat>;
  onHide: () => void;
  onSuccess: (resultat: Extract<ResultatAchat, { statut: "succes" }>) => void;
};

const PRIX = /^\d+(\.\d{1,2})?$/;

/**
 * Achat du livre demandé : quantité, prix d'achat, type, prix de vente au client,
 * vendeur. Si la quantité achetée dépasse la demande, le sort des exemplaires
 * supplémentaires doit être choisi explicitement (jamais ajoutés par défaut).
 */
export function AchatDemandeModal({ demande, acheter, onHide, onSuccess }: AchatDemandeModalProps) {
  const t = useTranslations("clientOrders");
  const locale = useLocale();
  const tc = useTranslations("common");
  const { nombre, montant } = useFormats();
  const [saisie, setSaisie] = useState<DonneesAchat>({
    quantite: String(demande.quantiteDemandee),
    prixAchat: "",
    // Type prérempli si le livre existe déjà dans « Les livres de commerce »
    type: demande.livreCommerce?.type ?? "",
    prixVente: "",
    vendeur: "",
    ajouterSupplement: null,
  });
  const [champs, setChamps] = useState<Partial<Record<ChampAchat, CleErreurDemande>>>({});
  const [erreur, setErreur] = useState<CleErreurDemande | null>(null);
  const [enCours, startTransition] = useTransition();

  const changer = <K extends keyof DonneesAchat>(champ: K, valeur: DonneesAchat[K], cle: ChampAchat) => {
    setSaisie((s) => ({ ...s, [champ]: valeur }));
    setChamps((c) => ({ ...c, [cle]: undefined }));
  };
  const message = (champ: ChampAchat) => (champs[champ] ? t(`errors.${champs[champ]}`) : null);

  const qte = /^\d+$/.test(saisie.quantite) ? Number(saisie.quantite) : NaN;
  const quantiteValide = Number.isInteger(qte) && qte >= 1 && qte <= QUANTITE_MAX;
  const prixTexte = saisie.prixAchat.replace(",", ".").trim();
  const prixValide = PRIX.test(prixTexte);
  const reserve = quantiteValide ? Math.min(qte, demande.quantiteDemandee) : 0;
  const supplement = quantiteValide ? Math.max(0, qte - demande.quantiteDemandee) : 0;
  const choixManquant = supplement > 0 && saisie.ajouterSupplement === null;
  const cout = quantiteValide && prixValide ? qte * Number(prixTexte) : 0;

  const soumettre = (e: React.FormEvent) => {
    e.preventDefault();
    if (enCours) return;
    // Bouton toujours cliquable : les champs manquants sont signalés sous chaque champ
    const manquants: Partial<Record<ChampAchat, CleErreurDemande>> = {};
    if (!quantiteValide) manquants.quantite = "purchaseQuantityInvalid";
    if (!prixValide) manquants.prixAchat = "purchasePriceInvalid";
    if (!saisie.type) manquants.type = "typeInvalid";
    if (choixManquant) manquants.supplement = "supplementChoiceRequired";
    if (Object.keys(manquants).length) {
      setChamps((c) => ({ ...c, ...manquants }));
      const premier = manquants.quantite ? "achat-quantite" : manquants.prixAchat ? "achat-prix" : manquants.type ? "achat-type" : "achat-supplement-true";
      document.getElementById(premier)?.focus();
      return;
    }
    setErreur(null);
    startTransition(async () => {
      const r = await acheter(demande.id, { ...saisie, ajouterSupplement: supplement > 0 ? saisie.ajouterSupplement : false });
      if (r.statut === "succes") { onSuccess(r); return; }
      setChamps(r.champs ?? {});
      setErreur(r.erreur ?? null);
    });
  };

  return (
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true} dialogClassName="sm:max-w-[30rem]" aria-labelledby="achat-titre">
      <form noValidate onSubmit={soumettre}>
        <Modal.Header closeButton={!enCours} closeLabel={tc("close")} className="px-4 py-3">
          <Modal.Title id="achat-titre" className="flex items-center gap-2.5 text-base font-semibold">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#e8f0fb] text-[#2f6fd1]">
              <ShoppingBag className="size-4" aria-hidden="true" />
            </span>
            {t("purchase.title")}
          </Modal.Title>
        </Modal.Header>

        <Modal.Body className="space-y-3 px-4 py-3">
          {/* La demande */}
          <div className="rounded-lg bg-[#f2f5f2] px-3 py-2 text-sm">
            <p className="m-0 font-semibold text-page-fg"><bdi>{demande.nomLivre}</bdi></p>
            <p className="m-0 text-xs text-page-muted">
              <span data-achat-demande={demande.quantiteDemandee}>{t("purchase.requested", { n: nombre(demande.quantiteDemandee) })}</span>
              <span aria-hidden="true"> · </span>
              {demande.telephone ? <bdi dir="ltr">{demande.telephone}</bdi> : t("row.noPhone")}
              {demande.prixConvenu !== null && <><span aria-hidden="true"> · </span>{t("row.agreedPrice", { price: montant(demande.prixConvenu) })}</>}
            </p>
          </div>

          {erreur && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{t(`errors.${erreur}`)}</div>}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="achat-quantite" className="form-label mb-1 text-sm">{t("purchase.quantity")}</label>
              <Compteur id="achat-quantite" compact valeur={saisie.quantite} min={1} max={QUANTITE_MAX}
                onChange={(v) => { changer("quantite", v, "quantite"); setChamps((c) => ({ ...c, supplement: undefined })); }}
                invalide={!!champs.quantite || (saisie.quantite !== "" && !quantiteValide)}
                libelleMoins={t("form.decrease")} libellePlus={t("form.increase")} autoFocus disabled={enCours} />
              {message("quantite") && <div className="mt-1 text-sm text-[#c2413a]">{message("quantite")}</div>}
            </div>
            <div>
              <label htmlFor="achat-prix" className="form-label mb-1 text-sm">{t("purchase.price")}</label>
              <div dir="ltr" className="relative">
                <input id="achat-prix" type="text" inputMode="decimal" autoComplete="off" value={saisie.prixAchat} disabled={enCours}
                  onChange={(e) => changer("prixAchat", e.target.value.replace(/[^\d.,]/g, ""), "prixAchat")}
                  aria-invalid={!!champs.prixAchat || undefined}
                  className={`form-control h-10 pe-12 bg-none! font-semibold tabular-nums ${champs.prixAchat ? "is-invalid" : ""}`} />
                <span className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 text-xs text-page-muted">{uniteMonnaie(locale)}</span>
              </div>
              {message("prixAchat") && <div className="mt-1 text-sm text-[#c2413a]">{message("prixAchat")}</div>}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="achat-type" className="form-label mb-1 text-sm">{t("purchase.type")}</label>
              <select id="achat-type" value={saisie.type} disabled={enCours} onChange={(e) => changer("type", e.target.value as TypeLivre, "type")}
                aria-invalid={!!champs.type || undefined} className={`form-select h-10 ${champs.type ? "is-invalid" : ""}`}>
                <option value="" disabled>{t("purchase.typePlaceholder")}</option>
                {TYPES_LIVRE.map((type) => <option key={type} value={type}>{tc(`bookTypes.${type}`)}</option>)}
              </select>
              {message("type") && <div className="mt-1 text-sm text-[#c2413a]">{message("type")}</div>}
            </div>
            <div>
              <label htmlFor="achat-prix-vente" className="form-label mb-1 text-sm">{t("purchase.salePrice")}</label>
              <div dir="ltr" className="relative">
                <input id="achat-prix-vente" type="text" inputMode="decimal" autoComplete="off" value={saisie.prixVente} disabled={enCours}
                  placeholder={demande.prixConvenu !== null ? String(demande.prixConvenu) : undefined}
                  onChange={(e) => changer("prixVente", e.target.value.replace(/[^\d.,]/g, ""), "prixVente")}
                  aria-invalid={!!champs.prixVente || undefined} aria-describedby="achat-prix-vente-aide"
                  className={`form-control h-10 pe-12 bg-none! tabular-nums ${champs.prixVente ? "is-invalid" : ""}`} />
                <span className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 text-xs text-page-muted">{uniteMonnaie(locale)}</span>
              </div>
              {message("prixVente")
                ? <div className="mt-1 text-sm text-[#c2413a]">{message("prixVente")}</div>
                : <div id="achat-prix-vente-aide" className="mt-1 text-xs text-page-muted">{t("purchase.salePriceHint")}</div>}
            </div>
          </div>

          <div>
            <label htmlFor="achat-vendeur" className="form-label mb-1 text-sm">
              {t("purchase.seller")} <span className="text-page-muted">({t("form.optional")})</span>
            </label>
            <input id="achat-vendeur" dir="auto" autoComplete="off" maxLength={VENDEUR_LONGUEUR_MAX} value={saisie.vendeur} disabled={enCours}
              placeholder={t("purchase.sellerPlaceholder")} onChange={(e) => changer("vendeur", e.target.value, "vendeur")}
              className={`form-control ${champs.vendeur ? "is-invalid" : ""}`} />
            {message("vendeur") && <div className="invalid-feedback">{message("vendeur")}</div>}
          </div>

          {/* Récapitulatif en direct */}
          <div className="flex items-center justify-between gap-3 rounded-lg bg-[#f2f5f2] px-3 py-2.5">
            <div className="min-w-0 text-xs text-page-muted">
              <p className="m-0 font-medium text-page-fg">{t("purchase.cost")}</p>
              {quantiteValide && prixValide && <p className="m-0">{t("purchase.costDetail", { q: nombre(qte), price: montant(Number(prixTexte)) })}</p>}
              {quantiteValide && (
                <p className="m-0" data-achat-repartition={`${reserve}+${supplement}`}>
                  {t("purchase.reserved", { n: nombre(reserve) })}
                  {supplement > 0 && <><span aria-hidden="true"> · </span>{t("purchase.extra", { n: nombre(supplement) })}</>}
                </p>
              )}
            </div>
            <span className="shrink-0 text-xl font-semibold tabular-nums text-page-fg" data-achat-cout={cout}>{montant(cout)}</span>
          </div>

          {quantiteValide && qte < demande.quantiteDemandee && (
            <p className="m-0 flex items-start gap-1.5 text-xs text-[#9a5b00]" data-achat-moins>
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              {t("purchase.lessThanRequested")}
            </p>
          )}

          {/* Exemplaires supplémentaires : choix explicite obligatoire */}
          {supplement > 0 && (
            <fieldset className={`rounded-lg border px-3 py-2.5 ${champs.supplement ? "border-[#c2413a]" : "border-[#f0d9a8] bg-[#fffaf0]"}`} data-supplement
              aria-describedby={champs.supplement ? "achat-supplement-erreur" : undefined}>
              <legend className="float-none m-0 mb-2 flex w-auto items-center gap-1.5 p-0 text-sm font-semibold text-page-fg">
                <PackagePlus className="size-4 shrink-0 text-[#a45f00]" aria-hidden="true" />
                {t("purchase.supplementQuestion", { n: nombre(supplement) })}
              </legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {([true, false] as const).map((valeur) => (
                  <label key={String(valeur)} htmlFor={`achat-supplement-${valeur}`}
                    className={`flex cursor-pointer items-start gap-2 rounded-md border bg-white px-2.5 py-2 text-sm transition-colors has-[:focus-visible]:shadow-[0_0_0_0.25rem_rgba(69,164,104,0.25)] ${
                      saisie.ajouterSupplement === valeur ? "border-[#2f7a52] bg-[#eef6f1]" : "border-[#dfe5df] hover:bg-[#f6f8f6]"
                    }`}>
                    <input type="radio" id={`achat-supplement-${valeur}`} name="supplement" value={String(valeur)} disabled={enCours}
                      checked={saisie.ajouterSupplement === valeur} onChange={() => changer("ajouterSupplement", valeur, "supplement")}
                      className="form-check-input m-0 mt-0.5 shrink-0" />
                    <span>
                      <span className="block font-medium text-page-fg">{valeur ? t("purchase.supplementYes") : t("purchase.supplementNo")}</span>
                      <span className="block text-xs text-page-muted">{valeur
                        ? (demande.livreCommerce
                          ? t("purchase.supplementYesHintExisting", { book: demande.livreCommerce.nom, stock: nombre(demande.livreCommerce.stock) })
                          : t("purchase.supplementYesHint"))
                        : t("purchase.supplementNoHint")}</span>
                    </span>
                  </label>
                ))}
              </div>
              {champs.supplement && <div id="achat-supplement-erreur" className="mt-1.5 text-sm text-[#c2413a]" role="alert">{t(`errors.${champs.supplement}`)}</div>}
            </fieldset>
          )}
        </Modal.Body>

        <Modal.Footer className="px-4 py-2.5">
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onHide} disabled={enCours}>{tc("cancel")}</button>
          <button type="submit" className="btn btn-primary btn-sm inline-flex items-center gap-1.5" disabled={enCours}>
            {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
            {enCours ? t("purchase.saving") : t("purchase.confirm")}
          </button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
