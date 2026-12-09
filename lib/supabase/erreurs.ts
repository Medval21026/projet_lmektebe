/**
 * Erreurs Supabase / PostgREST indiquant que la base n'a pas la structure attendue par le code
 * (migration non appliquée) : fonction ou table introuvable, relation absente.
 *   PGRST202 : fonction RPC introuvable      PGRST205 : table introuvable
 *   PGRST200 : relation (jointure) introuvable
 *   42883    : fonction inexistante (PostgreSQL)   42P01 : table inexistante (PostgreSQL)
 */
const CODES_SCHEMA_MANQUANT = new Set(["PGRST202", "PGRST205", "PGRST200", "42883", "42P01"]);

export function schemaManquant(erreur: { code?: string | null } | null | undefined): boolean {
  return !!erreur?.code && CODES_SCHEMA_MANQUANT.has(erreur.code);
}
