-- =====================================================================
-- Suppression définitive des catégories (autorisée par l'utilisateur le 2026-12-07)
--
-- Depuis 20261209100000_livres_sans_categorie, les livres des 3 espaces sont
-- classés uniquement par type (petit / moyen / grand) et l'application
-- n'utilise plus les catégories.
--
-- DESTRUCTIF — données perdues (état vérifié avant la migration) :
--   * categories_librairie, categories_entrepot, categories_autres : 7 lignes chacune
--   * categories (ancienne table) : 0 ligne
--   * livres_*.categorie_id : 1 livre de la librairie avait encore une catégorie
-- Aucune autre donnée n'est touchée (livres, stocks, achats, ventes, mouvements).
--
-- Volontairement SANS « cascade » : si un objet inattendu dépend encore de ces
-- tables ou colonnes, la migration échoue au lieu de le supprimer.
-- =====================================================================

-- 1. Colonnes categorie_id (leurs clés étrangères et index sont supprimés avec elles)
alter table public.livres_librairie drop column categorie_id;
alter table public.livres_entrepot  drop column categorie_id;
alter table public.livres_autres    drop column categorie_id;

-- 2. Tables de catégories (leurs politiques RLS, index et déclencheurs sont supprimés avec elles)
drop table public.categories_librairie;
drop table public.categories_entrepot;
drop table public.categories_autres;
drop table public.categories;

-- 3. Fonction des déclencheurs de normalisation des noms, devenue inutile
drop function public.normaliser_noms_categorie();
