/** Types partagés (client et serveur) des formulaires d'authentification et du compte. */

export const MOT_DE_PASSE_MIN = 8;
export const MOT_DE_PASSE_MAX = 72; // limite de bcrypt côté Supabase Auth
const EMAIL_VALIDE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type CleErreurAuth =
  | "emailInvalid"
  | "passwordTooShort"
  | "passwordTooLong"
  | "passwordMismatch"
  | "passwordSame"
  | "invalidCredentials"
  | "emailNotConfirmed"
  | "currentPasswordWrong"
  | "emailSame"
  | "emailTaken"
  | "confirmationMismatch"
  | "rateLimited"
  | "weakPassword"
  | "signupDisabled"
  | "generic";

/** État renvoyé par une action de formulaire (useActionState). */
export type EtatFormulaireAuth =
  | { statut: "initial" }
  | { statut: "erreur"; erreur: CleErreurAuth; email?: string }
  | { statut: "succes"; message: "emailChanged" | "accountCreated" | "passwordChanged"; email?: string };

export const ETAT_INITIAL: EtatFormulaireAuth = { statut: "initial" };

export function emailValide(email: string): boolean {
  return email.length <= 254 && EMAIL_VALIDE.test(email);
}

export function erreurMotDePasse(motDePasse: string): CleErreurAuth | null {
  if (motDePasse.length < MOT_DE_PASSE_MIN) return "passwordTooShort";
  if (new TextEncoder().encode(motDePasse).length > MOT_DE_PASSE_MAX) return "passwordTooLong";
  return null;
}
