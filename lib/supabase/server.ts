import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * Client Supabase côté serveur, avec la clé secrète (contourne la RLS).
 * `server-only` fait échouer le build si ce module est importé dans un
 * composant client : la clé ne peut pas partir vers le navigateur.
 *
 * Temporaire : à remplacer par un client lié à la session utilisateur
 * lorsque l'authentification sera en place.
 */
let client: SupabaseClient<Database> | undefined;

export function supabaseServer(): SupabaseClient<Database> {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY doivent être définis dans .env.local");
  }
  client = createClient<Database>(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

/** Bucket des couvertures de livres (voir migration 20261208090000). */
export const BUCKET_LIVRES = "livres";

export function urlPubliqueImage(chemin: string | null): string | null {
  if (!chemin) return null;
  return supabaseServer().storage.from(BUCKET_LIVRES).getPublicUrl(chemin).data.publicUrl;
}
