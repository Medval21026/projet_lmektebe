-- =====================================================================
-- DAR AL-TAYSIR — Édition du livre (الطبعة) dans les trois espaces
--
-- Ajoute une colonne texte FACULTATIVE « edition » (ex. « الطبعة الثانية،
-- دار الفكر، 2024 ») aux tables de livres de chaque espace.
-- Migration purement additive : aucune donnée supprimée ni modifiée,
-- les livres existants gardent edition = null.
-- =====================================================================

alter table public.livres_entrepot
  add column edition text,
  add constraint livres_entrepot_edition_valide
    check (edition is null or (btrim(edition) <> '' and char_length(edition) <= 200));

alter table public.livres_librairie
  add column edition text,
  add constraint livres_librairie_edition_valide
    check (edition is null or (btrim(edition) <> '' and char_length(edition) <= 200));

alter table public.livres_autres
  add column edition text,
  add constraint livres_autres_edition_valide
    check (edition is null or (btrim(edition) <> '' and char_length(edition) <= 200));

comment on column public.livres_entrepot.edition  is 'Édition du livre (الطبعة), texte libre facultatif';
comment on column public.livres_librairie.edition is 'Édition du livre (الطبعة), texte libre facultatif';
comment on column public.livres_autres.edition    is 'Édition du livre (الطبعة), texte libre facultatif';
