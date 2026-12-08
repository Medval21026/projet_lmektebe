-- =============================================================================
-- Rapports de ventes, à la demande de l'utilisateur :
--   1) suppression d'un rapport (croix « x » de la section Rapports, après
--      confirmation). Seul le rapport est supprimé (sa ligne ici, son fichier
--      PDF dans le bucket) : les ventes (ventes_librairie,
--      details_ventes_librairie) ne sont jamais touchées, et le rapport peut
--      être régénéré à tout moment ;
--   2) rapports de 1000 livres et plus : taille maximale d'un PDF du bucket
--      « rapports » portée de 20 à 50 Mo (environ 4 500 livres différents).
-- Aucune table ni donnée existante n'est supprimée par cette migration.
-- =============================================================================

grant delete on public.rapports_librairie to authenticated;

create policy "rapports_librairie_suppression" on public.rapports_librairie
  for delete to authenticated using (true);

comment on table public.rapports_librairie is
  'Rapports PDF des ventes de Ma librairie, un par période (date_debut, date_fin). '
  'Supprimables (le rapport seulement). Les ventes restent dans ventes_librairie ; aucune remise à zéro.';

update storage.buckets set file_size_limit = 52428800 where id = 'rapports';
