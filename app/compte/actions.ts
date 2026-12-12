"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { clientAuthServeur, exigerUtilisateur, PREFIXE_COOKIES_SESSION } from "@/lib/supabase/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { cleErreurAuth, verifierMotDePasse } from "@/lib/auth/serveur";
import { emailValide, erreurMotDePasse, type EtatFormulaireAuth } from "@/lib/auth/types";

const texte = (f: FormData, cle: string) => {
  const v = f.get(cle);
  return typeof v === "string" ? v : "";
};

/**
 * Changement d'adresse e-mail (mot de passe actuel exigé) : appliqué immédiatement,
 * sans e-mail de vérification (API d'administration, côté serveur uniquement).
 */
export async function changerEmail(_: EtatFormulaireAuth, f: FormData): Promise<EtatFormulaireAuth> {
  const utilisateur = await exigerUtilisateur();
  const email = texte(f, "email").trim().toLowerCase();
  if (!emailValide(email)) return { statut: "erreur", erreur: "emailInvalid", email };
  if (email === utilisateur.email?.toLowerCase()) return { statut: "erreur", erreur: "emailSame", email };

  const verification = await verifierMotDePasse(utilisateur.email ?? "", texte(f, "current"));
  if (verification !== "ok") return { statut: "erreur", erreur: verification, email };

  const { error } = await supabaseServer().auth.admin.updateUserById(utilisateur.id, { email, email_confirm: true });
  if (error) return { statut: "erreur", erreur: cleErreurAuth(error), email };
  // Jeton de session renouvelé pour qu'il porte la nouvelle adresse
  const supabase = await clientAuthServeur();
  await supabase.auth.refreshSession().catch(() => undefined);
  revalidatePath("/", "layout");
  return { statut: "succes", message: "emailChanged", email };
}

/**
 * Création d'un compte par un utilisateur connecté (aucune inscription publique) :
 * e-mail + mot de passe, compte actif immédiatement, sans e-mail de vérification.
 * Tous les comptes ont les mêmes accès (pas de rôles).
 */
export async function creerCompte(_: EtatFormulaireAuth, f: FormData): Promise<EtatFormulaireAuth> {
  await exigerUtilisateur();
  const email = texte(f, "email").trim().toLowerCase();
  const motDePasse = texte(f, "password");
  if (!emailValide(email)) return { statut: "erreur", erreur: "emailInvalid", email };
  const erreurMdp = erreurMotDePasse(motDePasse);
  if (erreurMdp) return { statut: "erreur", erreur: erreurMdp, email };
  if (motDePasse !== texte(f, "confirm")) return { statut: "erreur", erreur: "passwordMismatch", email };

  const { error } = await supabaseServer().auth.admin.createUser({ email, password: motDePasse, email_confirm: true });
  if (error) return { statut: "erreur", erreur: cleErreurAuth(error), email };
  return { statut: "succes", message: "accountCreated", email };
}

/** Changement du mot de passe : uniquement connecté, après vérification du mot de passe actuel. */
export async function changerMotDePasse(_: EtatFormulaireAuth, f: FormData): Promise<EtatFormulaireAuth> {
  const utilisateur = await exigerUtilisateur();
  const actuel = texte(f, "current");
  const nouveau = texte(f, "password");
  const confirmation = texte(f, "confirm");

  const erreurMdp = erreurMotDePasse(nouveau);
  if (erreurMdp) return { statut: "erreur", erreur: erreurMdp };
  if (nouveau !== confirmation) return { statut: "erreur", erreur: "passwordMismatch" };
  if (nouveau === actuel) return { statut: "erreur", erreur: "passwordSame" };

  const verification = await verifierMotDePasse(utilisateur.email ?? "", actuel);
  if (verification !== "ok") return { statut: "erreur", erreur: verification };

  // Mot de passe actuel vérifié : mise à jour par l'API d'administration (côté serveur uniquement)
  const { error } = await supabaseServer().auth.admin.updateUserById(utilisateur.id, { password: nouveau });
  if (error) return { statut: "erreur", erreur: cleErreurAuth(error) };
  return { statut: "succes", message: "passwordChanged" };
}

/**
 * Suppression de son propre compte : mot de passe actuel + saisie de son adresse e-mail.
 * Seul le compte d'authentification est supprimé : les livres, ventes, stocks et
 * historiques de l'activité ne sont liés à aucun compte et restent intacts.
 */
export async function supprimerCompte(_: EtatFormulaireAuth, f: FormData): Promise<EtatFormulaireAuth> {
  const utilisateur = await exigerUtilisateur();
  const saisie = texte(f, "confirmEmail").trim().toLowerCase();
  if (!utilisateur.email || saisie !== utilisateur.email.toLowerCase()) return { statut: "erreur", erreur: "confirmationMismatch" };

  const verification = await verifierMotDePasse(utilisateur.email, texte(f, "current"));
  if (verification !== "ok") return { statut: "erreur", erreur: verification };

  const { error } = await supabaseServer().auth.admin.deleteUser(utilisateur.id);
  if (error) return { statut: "erreur", erreur: cleErreurAuth(error) };

  const supabase = await clientAuthServeur();
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  const magasin = await cookies();
  for (const c of magasin.getAll()) if (c.name.startsWith(PREFIXE_COOKIES_SESSION)) magasin.delete(c.name);
  redirect("/connexion?compte=supprime");
}
