"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Spinner } from "react-bootstrap";
import { LogIn } from "lucide-react";
import { seConnecter } from "@/app/connexion/actions";
import { ETAT_INITIAL } from "@/lib/auth/types";
import { ChampAuth, MessageErreurAuth, MessageSuccesAuth } from "./champs";

const erreurEmail = (e: string) => e === "emailInvalid";
const erreurMotDePasse = (e: string) => e.startsWith("password") || e === "weakPassword" || e === "invalidCredentials";

/** Formulaire de connexion (e-mail + mot de passe). Ni inscription publique ni « mot de passe oublié » : les comptes sont créés dans « Mon compte ». */
export function FormulaireConnexion({ suivant, information }: { suivant: string; information: "accountDeleted" | null }) {
  const t = useTranslations("auth");
  const [etat, action, enCours] = useActionState(seConnecter, ETAT_INITIAL);
  const erreur = etat.statut === "erreur" ? etat.erreur : null;

  return (
    <form action={action} noValidate className="space-y-4" data-formulaire-connexion>
      <input type="hidden" name="suivant" value={suivant} />
      {information && !erreur && <MessageSuccesAuth cle={information}>{t(information)}</MessageSuccesAuth>}
      <ChampAuth id="connexion-email" name="email" type="email" label={t("email")} autoComplete="email"
        defaultValue={etat.statut === "erreur" ? etat.email : undefined} invalide={!!erreur && erreurEmail(erreur)} disabled={enCours} />
      <ChampAuth id="connexion-mdp" name="password" type="password" label={t("password")} autoComplete="current-password"
        invalide={!!erreur && erreurMotDePasse(erreur)} disabled={enCours} />
      {erreur && <MessageErreurAuth erreur={erreur} />}
      <button type="submit" className="btn btn-primary w-full inline-flex items-center justify-center gap-2" disabled={enCours} data-se-connecter>
        {enCours ? <Spinner animation="border" size="sm" aria-hidden="true" /> : <LogIn className="size-4 rtl:rotate-180" aria-hidden="true" />}
        {enCours ? t("loggingIn") : t("login")}
      </button>
    </form>
  );
}

