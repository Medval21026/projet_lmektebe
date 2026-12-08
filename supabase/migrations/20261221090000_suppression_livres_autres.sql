-- =============================================================================
-- Bibliothèques des autres : suppression d'un livre d'une bibliothèque
-- (à la demande de l'utilisateur : mêmes actions que « Mes livres »).
--
-- Chaque livre a au moins un dépôt (lignes définitives) : sans cette fonction
-- il ne pourrait jamais être supprimé. supprimer_livre_autres(livre) :
--   - refuse un livre déjà vendu (les ventes et commissions ne sont jamais
--     supprimées) ;
--   - sinon supprime ses mouvements de stock, ses lignes de dépôt, les dépôts
--     devenus vides, puis le livre (et sa ligne de stock).
-- La protection des lignes définitives reste en place pour tout le reste : elle
-- ne laisse passer que cette fonction, pour CE livre uniquement (même principe
-- que supprimer_livre_ajout_groupe_librairie). Aucune table supprimée.
-- =============================================================================

create or replace function public.interdire_modification()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_livre        text := nullif(current_setting('dar.suppression_livre_groupe', true), '');
  v_livre_autres text := nullif(current_setting('dar.suppression_livre_autres', true), '');
begin
  if tg_op = 'DELETE' and v_livre is not null then
    -- Conditions imbriquées : les colonnes ne sont lues qu'une fois la table connue
    if tg_table_name = 'details_achats_librairie' then
      if old.livre_id::text = v_livre then
        return old;
      end if;
    elsif tg_table_name = 'mouvements_stock' then
      if old.systeme = 'librairie' and old.livre_librairie_id::text = v_livre then
        return old;
      end if;
    end if;
  end if;
  if tg_op = 'DELETE' and v_livre_autres is not null then
    if tg_table_name = 'details_depots_autres' then
      if old.livre_id::text = v_livre_autres then
        return old;
      end if;
    elsif tg_table_name = 'mouvements_stock' then
      if old.systeme = 'autres' and old.livre_autre_id::text = v_livre_autres then
        return old;
      end if;
    end if;
  end if;
  raise exception 'Les lignes de % sont définitives : corrigez le stock avec un mouvement d''ajustement.', tg_table_name
    using errcode = 'DT001';
end;
$$;

create function public.supprimer_livre_autres(p_livre_id bigint)
returns text
language plpgsql
security definer          -- seul chemin : lignes de dépôt et mouvements n'ont aucun droit DELETE
set search_path = ''
as $$
declare
  v_livre  public.livres_autres;
  v_depots bigint[];
begin
  select * into v_livre from public.livres_autres where id = p_livre_id for update;
  if not found then
    raise exception 'Livre % introuvable', p_livre_id using errcode = 'no_data_found';
  end if;
  if exists (select 1 from public.details_ventes_livres_autres where livre_id = p_livre_id) then
    raise exception 'Livre % : déjà vendu, il ne peut pas être supprimé', p_livre_id using errcode = 'DT002';
  end if;

  perform set_config('dar.suppression_livre_autres', p_livre_id::text, true);

  delete from public.mouvements_stock where systeme = 'autres' and livre_autre_id = p_livre_id;
  select coalesce(array_agg(distinct depot_id), '{}') into v_depots from public.details_depots_autres where livre_id = p_livre_id;
  delete from public.details_depots_autres where livre_id = p_livre_id;
  delete from public.depots_autres d
   where d.id = any (v_depots)
     and not exists (select 1 from public.details_depots_autres x where x.depot_id = d.id);
  delete from public.livres_autres where id = p_livre_id;   -- la ligne de stock suit (on delete cascade)

  perform set_config('dar.suppression_livre_autres', '', true);
  return v_livre.image_url;   -- image à effacer du stockage par l'application
end;
$$;

revoke execute on function public.supprimer_livre_autres(bigint) from public, anon;
grant execute on function public.supprimer_livre_autres(bigint) to authenticated, service_role;
