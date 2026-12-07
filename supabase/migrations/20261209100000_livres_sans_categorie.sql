-- =====================================================================
-- DAR AL-TAYSIR — Livres sans catégorie : seul le type (petit / moyen /
-- grand) classe désormais un livre, dans chacun des trois espaces.
--
-- La colonne « type » (enum public.type_livre, obligatoire) existe déjà
-- dans livres_entrepot, livres_librairie et livres_autres : rien à ajouter.
--
-- Cette migration rend seulement categorie_id FACULTATIVE : l'application
-- n'envoie plus de catégorie. Aucune donnée supprimée ni modifiée :
--   - les valeurs categorie_id existantes sont conservées telles quelles ;
--   - les colonnes, clés étrangères, index et tables categories_* restent ;
--   - l'ancienne table « categories » n'est pas touchée.
-- Leur suppression éventuelle fera l'objet d'une migration séparée,
-- uniquement avec l'accord explicite du propriétaire.
-- =====================================================================

alter table public.livres_entrepot  alter column categorie_id drop not null;
alter table public.livres_librairie alter column categorie_id drop not null;
alter table public.livres_autres    alter column categorie_id drop not null;

comment on column public.livres_entrepot.categorie_id  is 'Obsolète (plus utilisée par l''application, conservée sans suppression de données)';
comment on column public.livres_librairie.categorie_id is 'Obsolète (plus utilisée par l''application, conservée sans suppression de données)';
comment on column public.livres_autres.categorie_id    is 'Obsolète (plus utilisée par l''application, conservée sans suppression de données)';
