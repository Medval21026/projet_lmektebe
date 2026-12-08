-- =============================================================================
-- Bibliothèques des autres : compléments pour la gestion par bibliothèque.
--
-- Réutilise la structure existante (bibliotheques_autres, livres_autres,
-- stocks_autres, depots_autres, ventes_livres_autres avec commission figée à
-- la vente, reglements, vue soldes_bibliotheques_autres). Ajoute seulement :
--   1) un logo facultatif pour chaque bibliothèque (colonne nullable) ;
--   2) creer_livre_depot_autres : crée un livre d'UNE bibliothèque et son
--      premier dépôt (quantité, date) en une seule transaction, via la
--      fonction de dépôt existante (le stock passe par les mouvements).
-- Aucune table ni donnée existante n'est supprimée ou modifiée.
-- =============================================================================

-- 1) Logo (chemin dans le bucket public « livres », dossier bibliotheques/)
alter table public.bibliotheques_autres add column logo_url text;
comment on column public.bibliotheques_autres.logo_url is
  'Logo facultatif de la bibliothèque (bucket « livres », dossier bibliotheques/).';

-- 2) Nouveau livre + premier dépôt, tout ou rien
create function public.creer_livre_depot_autres(
  p_bibliotheque_id bigint,
  p_nom             text,
  p_type            public.type_livre,
  p_edition         text,
  p_prix_vente      numeric,
  p_image_url       text,
  p_quantite        integer,
  p_date_depot      timestamptz default now()
)
returns table (livre_id bigint, depot_id bigint)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_nom text := btrim(regexp_replace(coalesce(p_nom, ''), '\s+', ' ', 'g'));
begin
  if not exists (select 1 from public.bibliotheques_autres where id = p_bibliotheque_id) then
    raise exception 'Bibliothèque % introuvable', p_bibliotheque_id using errcode = 'foreign_key_violation';
  end if;
  if p_quantite is null or p_quantite <= 0 then
    raise exception 'Quantité déposée invalide' using errcode = 'check_violation';
  end if;

  insert into public.livres_autres (nom, type, edition, prix_vente, image_url, bibliotheque_id)
  values (v_nom, p_type, nullif(btrim(coalesce(p_edition, '')), ''), round(p_prix_vente, 2), p_image_url, p_bibliotheque_id)
  returning id into livre_id;

  -- Dépôt existant : en-tête + ligne + mouvement d'entrée (stock de CE livre seulement)
  depot_id := public.enregistrer_depot_autres(
    p_bibliotheque_id,
    jsonb_build_array(jsonb_build_object('livre_id', livre_id, 'quantite', p_quantite)),
    coalesce(p_date_depot, now()));
  return next;
end;
$$;

revoke execute on function public.creer_livre_depot_autres(bigint, text, public.type_livre, text, numeric, text, integer, timestamptz) from public, anon;
grant execute on function public.creer_livre_depot_autres(bigint, text, public.type_livre, text, numeric, text, integer, timestamptz) to authenticated, service_role;
