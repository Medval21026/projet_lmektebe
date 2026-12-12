"use client";

import { useActionState, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Spinner } from "react-bootstrap";
import { AtSign, KeyRound, Trash2, UserPlus } from "lucide-react";
import { changerEmail, changerMotDePasse, creerCompte, supprimerCompte } from "@/app/compte/actions";
import { ETAT_INITIAL } from "@/lib/auth/types";
import { ChampAuth, MessageErreurAuth, MessageSuccesAuth } from "./champs";

function Section({ titre, icone, danger, children, cle }: { titre: string; icone: ReactNode; danger?: boolean; children: ReactNode; cle: string }) {
  return (
    <section className={`card ${danger ? "border-[#e9c4c1]" : ""}`} aria-labelledby={`section-compte-${cle}`} data-section-compte={cle}>
      <div className="card-body space-y-4 p-4 sm:p-5">
        <h2 id={`section-compte-${cle}`} className={`m-0 flex items-center gap-2.5 text-base font-bold ${danger ? "text-[#a3302a]" : "text-page-fg"}`}>
          <span className={`flex size-8 items-center justify-center rounded-lg ${danger ? "bg-red-50 text-[#a3302a]" : "bg-[#e8f1eb] text-[#17533a]"}`}>{icone}</span>
          {titre}
        </h2>
        {children}
      </div>
    </section>
  );
}

function BoutonEnvoi({ enCours, libelle, libelleEnCours, icone, danger, data }: { enCours: boolean; libelle: string; libelleEnCours: string; icone: ReactNode; danger?: boolean; data: string }) {
  return (
    <button type="submit" className={`btn ${danger ? "btn-danger" : "btn-primary"} inline-flex items-center gap-2`} disabled={enCours} {...{ [`data-${data}`]: true }}>
      {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : icone}
      {enCours ? libelleEnCours : libelle}
    </button>
  );
}

export function FormulaireEmail({ emailActuel }: { emailActuel: string }) {
  const t = useTranslations("account");
  const [etat, action, enCours] = useActionState(changerEmail, ETAT_INITIAL);
  const erreur = etat.statut === "erreur" ? etat.erreur : null;
  return (
    <Section titre={t("emailSection")} icone={<AtSign className="size-4" aria-hidden="true" />} cle="email">
      <p className="m-0 text-sm text-page-muted">{t("emailCurrent")} : <bdi className="font-semibold text-page-fg" dir="ltr" data-email-actuel>{emailActuel}</bdi></p>
      <form action={action} noValidate className="space-y-4" data-formulaire-email>
        <div className="grid gap-4 sm:grid-cols-2">
          <ChampAuth id="compte-email" name="email" type="email" label={t("emailNew")} autoComplete="email" aide={t("emailHint")}
            defaultValue={etat.statut === "erreur" ? etat.email : undefined} invalide={erreur === "emailInvalid" || erreur === "emailSame" || erreur === "emailTaken"} disabled={enCours} />
          <ChampAuth id="compte-email-mdp" name="current" type="password" label={t("currentPassword")} autoComplete="current-password"
            invalide={erreur === "currentPasswordWrong"} disabled={enCours} />
        </div>
        {erreur && <MessageErreurAuth erreur={erreur} />}
        {etat.statut === "succes" && <MessageSuccesAuth cle="emailChanged">{t("emailChanged", { email: etat.email ?? "" })}</MessageSuccesAuth>}
        <BoutonEnvoi enCours={enCours} libelle={t("emailSubmit")} libelleEnCours={t("saving")} icone={<AtSign className="size-4" aria-hidden="true" />} data="changer-email" />
      </form>
    </Section>
  );
}

export function FormulaireMotDePasse() {
  const t = useTranslations("account");
  const ta = useTranslations("auth");
  const [etat, action, enCours] = useActionState(changerMotDePasse, ETAT_INITIAL);
  const erreur = etat.statut === "erreur" ? etat.erreur : null;
  const nouveauInvalide = erreur === "passwordTooShort" || erreur === "passwordTooLong" || erreur === "passwordSame" || erreur === "weakPassword";
  return (
    <Section titre={t("passwordSection")} icone={<KeyRound className="size-4" aria-hidden="true" />} cle="mot-de-passe">
      <form action={action} noValidate className="space-y-4" data-formulaire-mot-de-passe>
        <div className="grid gap-4 sm:grid-cols-3">
          <ChampAuth id="compte-mdp-actuel" name="current" type="password" label={t("currentPassword")} autoComplete="current-password"
            invalide={erreur === "currentPasswordWrong"} disabled={enCours} />
          <ChampAuth id="compte-mdp-nouveau" name="password" type="password" label={ta("newPassword")} autoComplete="new-password"
            aide={ta("passwordHint")} invalide={nouveauInvalide} disabled={enCours} />
          <ChampAuth id="compte-mdp-confirmation" name="confirm" type="password" label={ta("confirmPassword")} autoComplete="new-password"
            invalide={erreur === "passwordMismatch"} disabled={enCours} />
        </div>
        {erreur && <MessageErreurAuth erreur={erreur} />}
        {etat.statut === "succes" && <MessageSuccesAuth cle="passwordChanged">{t("passwordChanged")}</MessageSuccesAuth>}
        <BoutonEnvoi enCours={enCours} libelle={t("passwordSubmit")} libelleEnCours={t("saving")} icone={<KeyRound className="size-4" aria-hidden="true" />} data="changer-mot-de-passe" />
      </form>
    </Section>
  );
}

/** Création d'un compte (connecté uniquement) : actif immédiatement, sans e-mail de vérification. */
export function FormulaireCreationCompte() {
  const t = useTranslations("account");
  const ta = useTranslations("auth");
  const [etat, action, enCours] = useActionState(creerCompte, ETAT_INITIAL);
  const erreur = etat.statut === "erreur" ? etat.erreur : null;
  const mdpInvalide = erreur === "passwordTooShort" || erreur === "passwordTooLong" || erreur === "weakPassword";
  return (
    <Section titre={t("createSection")} icone={<UserPlus className="size-4" aria-hidden="true" />} cle="creation">
      <p className="m-0 text-sm text-page-muted">{t("createHint")}</p>
      {/* key : formulaire vidé après chaque création réussie */}
      <form key={etat.statut === "succes" ? `ok-${etat.email}` : "saisie"} action={action} noValidate className="space-y-4" data-formulaire-creation>
        <div className="grid gap-4 sm:grid-cols-3">
          <ChampAuth id="creation-email" name="email" type="email" label={ta("email")} autoComplete="off"
            defaultValue={etat.statut === "erreur" ? etat.email : undefined} invalide={erreur === "emailInvalid" || erreur === "emailTaken"} disabled={enCours} />
          <ChampAuth id="creation-mdp" name="password" type="password" label={ta("password")} autoComplete="new-password"
            aide={ta("passwordHint")} invalide={mdpInvalide} disabled={enCours} />
          <ChampAuth id="creation-confirmation" name="confirm" type="password" label={ta("confirmPassword")} autoComplete="new-password"
            invalide={erreur === "passwordMismatch"} disabled={enCours} />
        </div>
        {erreur && <MessageErreurAuth erreur={erreur} />}
        {etat.statut === "succes" && <MessageSuccesAuth cle="accountCreated">{t("accountCreated", { email: etat.email ?? "" })}</MessageSuccesAuth>}
        <BoutonEnvoi enCours={enCours} libelle={t("createSubmit")} libelleEnCours={t("creating")} icone={<UserPlus className="size-4" aria-hidden="true" />} data="creer-compte" />
      </form>
    </Section>
  );
}

export function FormulaireSuppression({ emailActuel }: { emailActuel: string }) {
  const t = useTranslations("account");
  const [ouvert, setOuvert] = useState(false);
  const [etat, action, enCours] = useActionState(supprimerCompte, ETAT_INITIAL);
  const erreur = etat.statut === "erreur" ? etat.erreur : null;
  return (
    <Section titre={t("deleteSection")} icone={<Trash2 className="size-4" aria-hidden="true" />} danger cle="suppression">
      <p className="m-0 text-sm leading-6 text-page-muted" data-avertissement-suppression>{t("deleteWarning")}</p>
      {!ouvert ? (
        <button type="button" className="btn btn-outline-danger inline-flex items-center gap-2" onClick={() => setOuvert(true)} data-ouvrir-suppression>
          <Trash2 className="size-4" aria-hidden="true" />{t("deleteOpen")}
        </button>
      ) : (
        <form action={action} noValidate className="space-y-4" data-formulaire-suppression>
          <div className="grid gap-4 sm:grid-cols-2">
            <ChampAuth id="compte-suppr-email" name="confirmEmail" type="email" label={t("deleteConfirmEmail", { email: emailActuel })} autoComplete="off"
              invalide={erreur === "confirmationMismatch"} disabled={enCours} />
            <ChampAuth id="compte-suppr-mdp" name="current" type="password" label={t("currentPassword")} autoComplete="current-password"
              invalide={erreur === "currentPasswordWrong"} disabled={enCours} />
          </div>
          {erreur && <MessageErreurAuth erreur={erreur} />}
          <div className="flex flex-wrap gap-2">
            <BoutonEnvoi enCours={enCours} libelle={t("deleteSubmit")} libelleEnCours={t("deleting")} icone={<Trash2 className="size-4" aria-hidden="true" />} danger data="supprimer-compte" />
            <button type="button" className="btn btn-outline-secondary" onClick={() => setOuvert(false)} disabled={enCours} data-annuler-suppression>{t("cancel")}</button>
          </div>
        </form>
      )}
    </Section>
  );
}
