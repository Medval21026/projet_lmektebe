import "server-only";
import type { AuthError } from "@supabase/supabase-js";
import { clientVerification } from "@/lib/supabase/auth";
import type { CleErreurAuth } from "./types";

/** Erreur Supabase Auth → clé de message (aucun détail technique affiché). */
export function cleErreurAuth(erreur: AuthError | null | undefined): CleErreurAuth {
  switch (erreur?.code) {
    case "invalid_credentials": return "invalidCredentials";
    case "email_not_confirmed": return "emailNotConfirmed";
    case "email_exists":
    case "user_already_exists": return "emailTaken";
    case "same_password": return "passwordSame";
    case "weak_password": return "weakPassword";
    case "signup_disabled":
    case "email_provider_disabled": return "signupDisabled";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit": return "rateLimited";
    case "validation_failed":
    case "email_address_invalid": return "emailInvalid";
  }
  if (erreur?.status === 429) return "rateLimited";
  return "generic";
}

/**
 * Vérifie le mot de passe actuel sans toucher à la session de l'utilisateur :
 * connexion sur un client sans cookies, puis révocation immédiate de cette session.
 */
export async function verifierMotDePasse(email: string, motDePasse: string): Promise<"ok" | CleErreurAuth> {
  if (!motDePasse) return "currentPasswordWrong";
  const client = clientVerification();
  const { data, error } = await client.auth.signInWithPassword({ email, password: motDePasse });
  if (error || !data.session) {
    const cle = cleErreurAuth(error);
    return cle === "invalidCredentials" ? "currentPasswordWrong" : cle;
  }
  await client.auth.signOut({ scope: "local" }).catch(() => undefined);
  return "ok";
}
