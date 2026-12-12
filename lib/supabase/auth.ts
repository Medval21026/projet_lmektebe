import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

/**
 * Authentification Supabase (e-mail + mot de passe), uniquement côté serveur.
 *
 *  - Aucun client Supabase dans le navigateur : aucune clé n'y est envoyée.
 *  - La session est gardée dans des cookies httpOnly (illisibles par JavaScript),
 *    Secure en production, SameSite=Lax.
 *  - Les appels d'authentification des utilisateurs (connexion, lecture
 *    de la session…) ne transmettent jamais la clé secrète comme jeton : seul l'en-tête
 *    « apikey » identifie le projet ; les routes d'administration (suppression de son
 *    propre compte, après vérification du mot de passe) passent par supabaseServer().
 */

type CookieAEcrire = { name: string; value: string; options: CookieOptions };
export type AdaptateurCookies = {
  getAll: () => { name: string; value: string }[];
  setAll: (cookies: CookieAEcrire[]) => void;
};

function configuration() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SECRET_KEY;
  if (!url || !cle) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY doivent être définis dans .env.local");
  }
  return { url, cle };
}

/** fetch qui retire « Authorization: Bearer <clé secrète> » des requêtes /auth/v1 hors administration. */
function fetchSansCleSecrete(cle: string): typeof fetch {
  return (entree, init) => {
    const adresse = typeof entree === "string" ? entree : entree instanceof URL ? entree.href : entree.url;
    const chemin = new URL(adresse).pathname;
    if (chemin.includes("/auth/v1/") && !chemin.includes("/auth/v1/admin/")) {
      const entetes = new Headers(init?.headers ?? (entree instanceof Request ? entree.headers : undefined));
      if (entetes.get("Authorization") === `Bearer ${cle}`) entetes.delete("Authorization");
      return fetch(entree, { ...init, headers: entetes });
    }
    return fetch(entree, init);
  };
}

export const OPTIONS_COOKIES_SESSION: CookieOptions = {
  path: "/",
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
};

/** Client d'authentification lié aux cookies de la requête (proxy, actions, routes). */
export function clientAuth(adaptateur: AdaptateurCookies): SupabaseClient {
  const { url, cle } = configuration();
  return createServerClient(url, cle, {
    cookies: adaptateur,
    cookieOptions: OPTIONS_COOKIES_SESSION,
    global: { fetch: fetchSansCleSecrete(cle) },
  });
}

/** Client d'authentification des composants serveur, actions et routes (next/headers). */
export async function clientAuthServeur(): Promise<SupabaseClient> {
  const magasin = await cookies();
  return clientAuth({
    getAll: () => magasin.getAll(),
    setAll: (liste) => {
      try {
        for (const { name, value, options } of liste) magasin.set(name, value, { ...options, ...OPTIONS_COOKIES_SESSION });
      } catch {
        // Composant serveur : écriture impossible ; le proxy rafraîchit la session.
      }
    },
  });
}

/**
 * Client sans session persistante : vérifie un mot de passe (changement de mot de passe,
 * d'e-mail, suppression du compte) sans toucher aux cookies de l'utilisateur.
 */
export function clientVerification(): SupabaseClient {
  const { url, cle } = configuration();
  return createClient(url, cle, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: fetchSansCleSecrete(cle) },
  });
}

/** Utilisateur connecté (vérifié auprès de Supabase Auth), une fois par requête. */
export const utilisateurCourant = cache(async (): Promise<User | null> => {
  try {
    const { data, error } = await (await clientAuthServeur()).auth.getUser();
    if (error) return null;
    return data.user ?? null;
  } catch {
    return null;
  }
});

/**
 * Garde des pages et des actions serveur : sans session valide, renvoie vers la connexion.
 * À appeler au début de chaque Server Function (le proxy seul ne suffit pas).
 */
export async function exigerUtilisateur(): Promise<User> {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) redirect("/connexion");
  return utilisateur;
}

/** Garde des routes (PDF) : réponse 401 sans session. */
export async function reponseNonConnecte(): Promise<Response | null> {
  return (await utilisateurCourant()) ? null : new Response("Non authentifié", { status: 401 });
}

/** Préfixe des cookies de session de @supabase/ssr (sb-<ref>-auth-token…). */
export const PREFIXE_COOKIES_SESSION = "sb-";

/** Chemin de retour sûr après connexion (même site uniquement). */
export function cheminRetourSur(valeur: unknown): string {
  if (typeof valeur !== "string" || !valeur.startsWith("/") || valeur.startsWith("//") || valeur.includes("\\")) return "/";
  if (valeur.startsWith("/connexion")) return "/";
  return valeur;
}
