"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cheminRetourSur, clientAuthServeur, PREFIXE_COOKIES_SESSION } from "@/lib/supabase/auth";
import { cleErreurAuth } from "@/lib/auth/serveur";
import { emailValide, type EtatFormulaireAuth } from "@/lib/auth/types";

const texte = (f: FormData, cle: string) => {
  const v = f.get(cle);
  return typeof v === "string" ? v : "";
};

/** Connexion par e-mail et mot de passe ; la session est posée en cookies httpOnly. */
export async function seConnecter(_: EtatFormulaireAuth, f: FormData): Promise<EtatFormulaireAuth> {
  const email = texte(f, "email").trim().toLowerCase();
  const motDePasse = texte(f, "password");
  if (!emailValide(email)) return { statut: "erreur", erreur: "emailInvalid", email };
  if (!motDePasse) return { statut: "erreur", erreur: "invalidCredentials", email };

  const supabase = await clientAuthServeur();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: motDePasse });
  if (error || !data.session) return { statut: "erreur", erreur: cleErreurAuth(error), email };

  redirect(cheminRetourSur(texte(f, "suivant")));
}

/** Déconnexion : session révoquée côté Supabase et cookies supprimés. */
export async function seDeconnecter(): Promise<void> {
  const supabase = await clientAuthServeur();
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  const magasin = await cookies();
  for (const c of magasin.getAll()) if (c.name.startsWith(PREFIXE_COOKIES_SESSION)) magasin.delete(c.name);
  redirect("/connexion");
}
