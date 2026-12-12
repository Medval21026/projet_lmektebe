"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { AlertTriangle, CheckCircle2, RotateCcw, Save, SlidersHorizontal } from "lucide-react";
import { SEUIL_STOCK_MAX, lireSeuils, type CleErreurSeuils, type ResultatSeuils, type SeuilsStock } from "@/lib/livres/seuils-types";

type Props = {
  /** Nom de l'espace dans les phrases (« l'Entrepôt », « Ma librairie », « la bibliothèque « X » ») */
  espace: string;
  /** Seuils actuels de CET espace */
  seuils: SeuilsStock;
  /** Valeurs initiales de CET espace (bouton « Valeurs initiales ») */
  defaut: SeuilsStock;
  /** false : migration non appliquée (valeurs initiales utilisées, modification impossible) */
  modifiable: boolean;
  /** Server Action qui n'enregistre QUE les seuils de cet espace */
  enregistrer: (rupture: string, faible: string) => Promise<ResultatSeuils>;
};

/**
 * Bouton « Seuils de stock » d'un espace (Entrepôt, Ma librairie ou UNE bibliothèque
 * partenaire) et sa fenêtre : deux champs, aperçu des trois états avec les couleurs
 * des badges, enregistrement. Chaque espace a sa propre configuration.
 */
export function BoutonSeuilsStock(props: Props) {
  const t = useTranslations("stockThresholds");
  const format = useFormatter();
  const [ouvert, setOuvert] = useState(false);
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });
  return (
    <>
      {/* Icône seule ; nom accessible et infobulle (seuils actuels) pour les lecteurs d'écran et au survol */}
      <button type="button" onClick={() => setOuvert(true)} className="btn btn-outline-secondary btn-sm flex size-9 shrink-0 items-center justify-center p-0"
        aria-label={t("buttonLabel", { space: props.espace })} title={`${t("button")} — ${t("current", { out: nombre(props.seuils.rupture), low: nombre(props.seuils.faible) })}`}
        data-ouvrir-seuils data-seuil-rupture={props.seuils.rupture} data-seuil-faible={props.seuils.faible}>
        <SlidersHorizontal className="size-4" aria-hidden="true" />
      </button>
      {ouvert && <SeuilsStockModal {...props} onHide={() => setOuvert(false)} />}
    </>
  );
}

function SeuilsStockModal({ espace, seuils, defaut, modifiable, enregistrer, onHide }: Props & { onHide: () => void }) {
  const t = useTranslations("stockThresholds");
  const format = useFormatter();
  const router = useRouter();
  const nombre = (n: number) => format.number(n, { numberingSystem: "latn" });

  const [rupture, setRupture] = useState(String(seuils.rupture));
  const [faible, setFaible] = useState(String(seuils.faible));
  const [erreur, setErreur] = useState<CleErreurSeuils | null>(modifiable ? null : "databaseOutdated");
  const [enregistre, setEnregistre] = useState(false);
  const [enCours, demarrer] = useTransition();

  // Aperçu : valeurs saisies si elles sont valides, sinon les seuils actuels
  const lu = lireSeuils(rupture, faible);
  const apercu = lu.ok ? lu.seuils : seuils;
  const inchange = lu.ok && lu.seuils.rupture === seuils.rupture && lu.seuils.faible === seuils.faible;
  const champInvalide = (c: "rupture" | "faible") => !!erreur && (erreur === "order" || erreur === (c === "rupture" ? "ruptureInvalid" : "faibleInvalid"));

  const modifier = (c: "rupture" | "faible", v: string) => {
    (c === "rupture" ? setRupture : setFaible)(v);
    setEnregistre(false);
    if (erreur !== "databaseOutdated") setErreur(null);
  };

  const valider = (e: React.FormEvent) => {
    e.preventDefault();
    if (enCours || !modifiable) return;
    if (!lu.ok) { setErreur(lu.erreur); return; }
    demarrer(async () => {
      const r: ResultatSeuils = await enregistrer(rupture.trim(), faible.trim()).catch(() => ({ statut: "erreur", erreur: "generic" }));
      if (r.statut === "erreur") { setErreur(r.erreur); return; }
      setRupture(String(r.seuils.rupture)); setFaible(String(r.seuils.faible));
      setEnregistre(true);
      router.refresh();
    });
  };

  const etats = [
    { cle: "rupture", classe: "bg-[#c2413a] text-white", libelle: t("out"), plage: t("rangeOut", { n: nombre(apercu.rupture) }) },
    { cle: "faible", classe: "bg-[#f4b740] text-[#3d2a00]", libelle: t("low"), plage: t("rangeLow", { from: nombre(apercu.rupture + 1), to: nombre(apercu.faible) }) },
    { cle: "disponible", classe: "bg-[#1b5e3b] text-white", libelle: t("normal"), plage: t("rangeNormal", { n: nombre(apercu.faible) }) },
  ];

  const champ = (c: "rupture" | "faible", valeur: string, libelle: string, aide: string) => (
    <div>
      <label htmlFor={`seuil-${c}`} className="form-label mb-1 text-sm font-semibold text-page-fg">{libelle}</label>
      <div className="input-group">
        <span className="input-group-text text-sm text-page-muted">≤</span>
        <input id={`seuil-${c}`} type="number" inputMode="numeric" min={0} max={SEUIL_STOCK_MAX} step={1} dir="ltr"
          className={`form-control tabular-nums ${champInvalide(c) ? "is-invalid bg-none!" : ""}`} value={valeur} disabled={!modifiable || enCours}
          onChange={(e) => modifier(c, e.target.value)} aria-invalid={champInvalide(c) || undefined} aria-describedby={`seuil-${c}-aide`} data-seuil={c} />
      </div>
      <p id={`seuil-${c}-aide`} className="m-0 mt-1 text-xs text-page-muted">{aide}</p>
    </div>
  );

  return (
    <Modal show onHide={enCours ? undefined : onHide} centered backdrop={enCours ? "static" : true} scrollable aria-labelledby="seuils-titre" data-modale-seuils>
      <Modal.Header closeButton={!enCours} closeLabel={t("close")} className="px-4 py-3">
        <Modal.Title id="seuils-titre" className="flex items-center gap-2.5 text-base font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-[#e8f1eb] text-[#17533a]"><SlidersHorizontal className="size-4" aria-hidden="true" /></span>
          {t("title")}
        </Modal.Title>
      </Modal.Header>
      <form noValidate onSubmit={valider} className="contents">
        <Modal.Body className="space-y-4 px-4 py-4">
          <p className="m-0 text-sm leading-6 text-page-muted" data-espace-seuils>{t("hint", { space: espace })}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {champ("rupture", rupture, t("outField"), t("outHelp"))}
            {champ("faible", faible, t("lowField"), t("lowHelp"))}
          </div>

          {/* Aperçu des trois états, avec les couleurs des badges des cartes */}
          <div className="rounded-lg border border-card-border" aria-live="polite" data-apercu-seuils>
            <p className="m-0 border-b border-card-border bg-[#f4f6f3] px-3 py-2 text-xs font-semibold text-page-muted">{t("preview")}</p>
            <ul className="m-0 list-none divide-y divide-card-border p-0">
              {etats.map((e) => (
                <li key={e.cle} className="flex items-center justify-between gap-3 px-3 py-2.5" data-apercu={e.cle}>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${e.classe}`}>{e.libelle}</span>
                  <span className="text-sm font-semibold text-page-fg tabular-nums">{e.plage}</span>
                </li>
              ))}
            </ul>
          </div>

          {erreur && (
            <p className="m-0 flex items-start gap-1.5 rounded-md bg-red-50 px-3 py-2 text-sm text-[#a3302a]" role="alert" data-erreur-seuils={erreur}>
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{t(`errors.${erreur}`)}
            </p>
          )}
          {enregistre && !erreur && (
            <p className="m-0 flex items-start gap-1.5 rounded-md border border-[#d3e5da] bg-[#eef6f1] px-3 py-2 text-sm text-[#17533a]" role="status" data-seuils-enregistres>
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{t("saved", { space: espace })}
            </p>
          )}
        </Modal.Body>
        <Modal.Footer className="flex-wrap gap-2 px-4 py-2.5">
          <button type="button" className="btn btn-outline-secondary btn-sm me-auto inline-flex items-center gap-1.5" disabled={!modifiable || enCours}
            onClick={() => { modifier("rupture", String(defaut.rupture)); modifier("faible", String(defaut.faible)); }} data-seuils-initiaux>
            <RotateCcw className="size-4" aria-hidden="true" />{t("reset", { out: nombre(defaut.rupture), low: nombre(defaut.faible) })}
          </button>
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onHide} disabled={enCours} data-fermer-seuils>{enregistre ? t("close") : t("cancel")}</button>
          <button type="submit" className="btn btn-primary btn-sm inline-flex items-center gap-1.5" disabled={!modifiable || enCours || inchange} data-enregistrer-seuils>
            {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}
            {enCours ? t("saving") : t("save")}
          </button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
