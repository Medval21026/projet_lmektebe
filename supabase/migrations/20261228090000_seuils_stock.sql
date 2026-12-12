-- =====================================================================
-- DAR AL-TAYSIR — Seuils de stock configurables, INDÉPENDANTS par espace
--
-- Demande de l'utilisateur (2026-12-12) : les seuils « Rupture de stock » et
-- « Stock faible » ne sont plus fixes dans le code ; chaque espace a sa
-- propre configuration, modifiable depuis l'espace lui-même :
--   * Entrepôt                  : ses seuils (ligne 'entrepot') ;
--   * Ma librairie              : ses seuils (ligne 'librairie') ;
--   * chaque Bibliothèque partenaire : ses seuils (une ligne par bibliothèque).
-- Modifier un espace ne change jamais les seuils d'un autre.
--
--   rupture      : quantité <= seuil_rupture
--   stock faible : seuil_rupture < quantité <= seuil_faible
--   normal       : quantité > seuil_faible
--
-- Valeurs initiales = règles actuelles du code :
--   Entrepôt 30 / 70 ; Ma librairie 0 / 9 ; Bibliothèques partenaires 0 / 9.
-- Une bibliothèque partenaire sans ligne utilise 0 / 9 (rien n'est créé pour
-- les bibliothèques existantes).
--
-- Migration ADDITIVE : deux tables nouvelles. Aucune table, colonne ni donnée
-- existante n'est modifiée ou supprimée ; les quantités des livres ne sont pas
-- touchées (l'état du stock est calculé à l'affichage).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Entrepôt et Ma librairie : une ligne par espace
-- ---------------------------------------------------------------------
create table public.seuils_stock_espaces (
  espace            text primary key,
  seuil_rupture     integer not null,
  seuil_faible      integer not null,
  date_modification timestamptz not null default now(),
  constraint seuils_stock_espaces_espace check (espace in ('entrepot', 'librairie')),
  constraint seuils_stock_espaces_valides check (seuil_rupture >= 0 and seuil_faible > seuil_rupture and seuil_faible <= 1000000)
);

comment on table public.seuils_stock_espaces is
  'Seuils de stock (rupture, stock faible) propres à l''Entrepôt et à Ma librairie, indépendants';

insert into public.seuils_stock_espaces (espace, seuil_rupture, seuil_faible) values
  ('entrepot', 30, 70),
  ('librairie', 0, 9);

create trigger seuils_stock_espaces_non_supprimable
  before delete on public.seuils_stock_espaces
  for each row execute function public.interdire_modification();

-- ---------------------------------------------------------------------
-- 2) Bibliothèques partenaires : une ligne par bibliothèque (facultative)
-- ---------------------------------------------------------------------
create table public.seuils_stock_bibliotheques_autres (
  bibliotheque_id   bigint primary key references public.bibliotheques_autres (id) on delete cascade,
  seuil_rupture     integer not null,
  seuil_faible      integer not null,
  date_modification timestamptz not null default now(),
  constraint seuils_stock_bibliotheques_autres_valides check (seuil_rupture >= 0 and seuil_faible > seuil_rupture and seuil_faible <= 1000000)
);

comment on table public.seuils_stock_bibliotheques_autres is
  'Seuils de stock propres à chaque bibliothèque partenaire (absente : 0 / 9)';

-- ---------------------------------------------------------------------
-- 3) RLS et privilèges (même modèle que les autres tables) : lecture pour les
--    utilisateurs connectés ; écriture uniquement par le serveur de l'application.
-- ---------------------------------------------------------------------
alter table public.seuils_stock_espaces enable row level security;
revoke all on public.seuils_stock_espaces from anon, authenticated;
grant select on public.seuils_stock_espaces to authenticated;
create policy "seuils_stock_espaces_lecture" on public.seuils_stock_espaces for select to authenticated using (true);

alter table public.seuils_stock_bibliotheques_autres enable row level security;
revoke all on public.seuils_stock_bibliotheques_autres from anon, authenticated;
grant select on public.seuils_stock_bibliotheques_autres to authenticated;
create policy "seuils_stock_bibliotheques_autres_lecture" on public.seuils_stock_bibliotheques_autres for select to authenticated using (true);
