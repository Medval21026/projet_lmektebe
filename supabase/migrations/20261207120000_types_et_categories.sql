-- =====================================================================
-- DAR AL-TAYSIR — Types communs et catégories
-- =====================================================================

-- Type (format) d'un livre : petit, moyen ou grand.
create type public.type_livre as enum ('petit', 'moyen', 'grand');

-- Espace auquel appartient un mouvement de stock.
create type public.systeme_stock as enum ('entrepot', 'librairie', 'autres');

-- Nature d'un mouvement de stock.
--   entree / sortie : quantite > 0
--   ajustement      : quantite signée (+ ou -), différente de 0
create type public.type_mouvement as enum ('entree', 'sortie', 'ajustement');

-- Catégories : simple vocabulaire de classement partagé par les trois
-- espaces (aucune donnée de stock, de prix ou d'opération n'y figure).
-- Une seule table évite de dupliquer trois listes identiques et permet
-- des statistiques par catégorie cohérentes entre espaces.
create table public.categories (
  id         bigint generated always as identity primary key,
  nom        text not null,
  created_at timestamptz not null default now(),
  constraint categories_nom_non_vide check (btrim(nom) <> '')
);
create unique index categories_nom_unique on public.categories (lower(btrim(nom)));

-- Fonction générique : rend une table « définitive » (pas d'UPDATE/DELETE).
-- Utilisée sur les lignes d'opérations et sur les mouvements de stock, afin
-- que le stock reste toujours égal à la somme des mouvements validés.
create function public.interdire_modification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Les lignes de % sont définitives : corrigez le stock avec un mouvement d''ajustement.', tg_table_name
    using errcode = 'DT001';
end;
$$;
