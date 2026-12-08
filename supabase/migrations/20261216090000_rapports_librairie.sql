-- =============================================================================
-- Rapports de ventes – Ma librairie
--
-- Ajoute (rien n'est supprimé ni modifié dans les tables existantes) :
--   1) la table rapports_librairie : un rapport PDF par période (date de début,
--      date de fin), avec les totaux affichés dans la liste ;
--   2) le bucket privé « rapports » pour les PDF.
--
-- Les ventes ne sont jamais copiées ni remises à zéro : les chiffres sont
-- recalculés à partir de ventes_librairie / details_ventes_librairie.
-- Régénérer une période met à jour la même ligne et remplace le même fichier :
-- jamais de doublon, les autres rapports ne sont pas touchés.
-- =============================================================================

-- 1) Table des rapports générés
create table public.rapports_librairie (
  id                  bigint generated always as identity primary key,
  date_debut          date          not null,
  date_fin            date          not null,
  -- Chemin du PDF dans le bucket « rapports » (ex. 2026-11-01_2026-11-30.pdf)
  pdf_chemin          text          not null,
  -- Totaux de la période au moment de la génération (affichage de la liste)
  chiffre_affaires    numeric(12,2) not null default 0,
  nombre_transactions integer       not null default 0,
  quantite_vendue     integer       not null default 0,
  date_generation     timestamptz   not null default now(),
  date_regeneration   timestamptz,
  nombre_generations  integer       not null default 1,
  constraint rapports_librairie_periode_valide  check (date_fin >= date_debut),
  constraint rapports_librairie_periode_unique  unique (date_debut, date_fin),
  constraint rapports_librairie_chemin_unique   unique (pdf_chemin),
  constraint rapports_librairie_totaux_positifs check (
    chiffre_affaires >= 0 and nombre_transactions >= 0 and quantite_vendue >= 0
    and nombre_generations >= 1)
);

comment on table public.rapports_librairie is
  'Rapports PDF des ventes de Ma librairie, un par période (date_debut, date_fin). '
  'Les ventes restent dans ventes_librairie ; aucune remise à zéro.';

-- 2) PDF : bucket PRIVÉ ; lecture et envoi uniquement côté serveur avec la clé
--    secrète (aucune politique publique), comme « ventes-groupe ».
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rapports', 'rapports', false, 20971520, array['application/pdf'])
on conflict (id) do nothing;

-- 3) Droits : lecture, création et régénération ; jamais de suppression
alter table public.rapports_librairie enable row level security;
revoke all on public.rapports_librairie from anon;
revoke all on public.rapports_librairie from authenticated;
grant select, insert on public.rapports_librairie to authenticated;
grant update (pdf_chemin, chiffre_affaires, nombre_transactions, quantite_vendue,
              date_regeneration, nombre_generations)
  on public.rapports_librairie to authenticated;
create policy "rapports_librairie_lecture" on public.rapports_librairie
  for select to authenticated using (true);
create policy "rapports_librairie_creation" on public.rapports_librairie
  for insert to authenticated with check (true);
create policy "rapports_librairie_regeneration" on public.rapports_librairie
  for update to authenticated using (true) with check (true);
