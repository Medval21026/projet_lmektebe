-- =====================================================================
-- DAR AL-TAYSIR — Ma librairie : propriété du livre (facultative)
--
--   'personnel' = Mes livres (كتبي)
--   'achete'    = Livres achetés (الكتب التي اشتريتها)
--   null        = non précisée (le livre reste visible dans « Tous »)
--
-- Concerne UNIQUEMENT livres_librairie : l'entrepôt et les bibliothèques
-- des autres ne sont pas modifiés.
-- Migration purement additive : aucune donnée supprimée ni modifiée,
-- les livres existants gardent propriete = null.
-- =====================================================================

alter table public.livres_librairie
  add column propriete text,
  add constraint livres_librairie_propriete_valide
    check (propriete is null or propriete in ('personnel', 'achete'));

-- Filtre par propriété dans « Mes livres »
create index livres_librairie_propriete_idx on public.livres_librairie (propriete);

comment on column public.livres_librairie.propriete is
  'Propriété du livre (facultative) : personnel = Mes livres, achete = Livres achetés';
