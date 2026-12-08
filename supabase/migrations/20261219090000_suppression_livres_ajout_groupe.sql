-- =============================================================================
-- Ma librairie : suppression des livres ajoutés par « Ajouter plusieurs livres »
-- (à la demande de l'utilisateur, 2026-12-08).
--
-- Ces livres ont un achat (ligne d'achat + mouvement d'entrée), lignes que la
-- base rend définitives : ils ne pouvaient donc pas être supprimés.
--
--   1) colonne livres_librairie.ajout_groupe (faux par défaut) : vraie pour les
--      livres créés par l'ajout multiple ; remplie pour ceux déjà créés ;
--   2) l'ajout multiple la coche désormais ;
--   3) supprimer_livre_ajout_groupe_librairie(livre) : seul chemin de
--      suppression ; refuse un livre qui n'est pas « ajouté par groupe », déjà
--      vendu, ou lié à une demande de client. Sinon elle supprime ses
--      mouvements de stock, ses lignes d'achat, l'achat s'il devient vide,
--      puis le livre (et sa ligne de stock) ;
--   4) la protection des lignes définitives reste en place pour tout le reste :
--      elle ne laisse passer que cette fonction, pour CE livre uniquement.
-- Aucune vente n'est jamais supprimée. Aucune table supprimée.
-- =============================================================================

-- 1) Marque « ajouté par groupe »
alter table public.livres_librairie add column ajout_groupe boolean not null default false;
comment on column public.livres_librairie.ajout_groupe is
  'Livre créé par « Ajouter plusieurs livres » : supprimable (avec son achat) tant qu''il n''a pas été vendu.';

-- Livres déjà créés par l'ajout multiple (achats faits depuis sa mise en service,
-- le 2026-12-08) : achat dont aucun livre n'est réservé à un client ni lié à une
-- demande, livres créés dans la même transaction que l'achat.
update public.livres_librairie l
   set ajout_groupe = true
  from public.details_achats_librairie d
  join public.achats_librairie a on a.id = d.achat_id
 where d.livre_id = l.id
   and a.date_achat >= '2026-12-08 07:00:00+00'
   and l.created_at = a.date_achat
   and l.propriete = 'achete'
   and not l.reserve_client
   and not exists (select 1 from public.details_achats_librairie d2
                     join public.livres_librairie l2 on l2.id = d2.livre_id
                    where d2.achat_id = a.id and l2.reserve_client)
   and not exists (select 1 from public.demandes_clients_librairie dc
                    where l.id in (dc.livre_id, dc.livre_libere_id, dc.livre_supplement_id));

-- 2) L'ajout multiple coche la marque (même fonction, une seule ligne changée)
create or replace function public.enregistrer_achat_multiple_librairie(p_lignes jsonb)
returns table (achat_id bigint, livres_crees integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  l        jsonb;
  v_rang   integer := 0;
  v_nom    text;
  v_qte    integer;
  v_prix   numeric;
  v_type   public.type_livre;
  v_livre  bigint;
  v_lignes jsonb := '[]'::jsonb;
begin
  perform public.verifier_lignes(p_lignes);

  for l in select value from jsonb_array_elements(p_lignes) loop
    v_rang := v_rang + 1;
    v_nom := btrim(regexp_replace(coalesce(l ->> 'nom', ''), '\s+', ' ', 'g'));
    if v_nom = '' then
      raise exception 'Ligne % : nom du livre obligatoire', v_rang using errcode = 'check_violation';
    end if;
    v_qte := (l ->> 'quantite')::integer;
    v_prix := round((l ->> 'prix_achat_unitaire')::numeric, 2);
    if v_qte is null or v_qte <= 0 then
      raise exception 'Ligne % : quantité invalide', v_rang using errcode = 'check_violation';
    end if;
    if v_prix is null or v_prix < 0 then
      raise exception 'Ligne % : prix unitaire invalide', v_rang using errcode = 'check_violation';
    end if;
    v_type := coalesce(
      nullif(l ->> 'type', '')::public.type_livre,
      case when v_prix < 500 then 'petit' when v_prix <= 1500 then 'moyen' else 'grand' end::public.type_livre);

    -- Toujours un nouveau livre (même nom possible) dans « Les livres de commerce », marqué « ajouté par groupe »
    insert into public.livres_librairie (nom, type, prix_vente, propriete, ajout_groupe)
    values (v_nom, v_type, v_prix, 'achete', true)
    returning id into v_livre;

    v_lignes := v_lignes || jsonb_build_object('livre_id', v_livre, 'quantite', v_qte, 'prix_achat_unitaire', v_prix);
  end loop;

  achat_id := public.enregistrer_achat_librairie(v_lignes);
  livres_crees := v_rang;
  return next;
end;
$$;

-- 4) Protection des lignes définitives : inchangée, sauf pendant la suppression
--    contrôlée d'UN livre ajouté par groupe (réglage local à la transaction,
--    posé uniquement par supprimer_livre_ajout_groupe_librairie).
create or replace function public.interdire_modification()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_livre text := nullif(current_setting('dar.suppression_livre_groupe', true), '');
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
  raise exception 'Les lignes de % sont définitives : corrigez le stock avec un mouvement d''ajustement.', tg_table_name
    using errcode = 'DT001';
end;
$$;

-- 3) Suppression d'un livre ajouté par groupe (avec son achat)
create function public.supprimer_livre_ajout_groupe_librairie(p_livre_id bigint)
returns text
language plpgsql
security definer          -- seul chemin : les lignes d'achat et mouvements n'ont aucun droit DELETE
set search_path = ''
as $$
declare
  v_livre  public.livres_librairie;
  v_achats bigint[];
begin
  select * into v_livre from public.livres_librairie where id = p_livre_id for update;
  if not found then
    raise exception 'Livre % introuvable', p_livre_id using errcode = 'no_data_found';
  end if;
  if not v_livre.ajout_groupe then
    raise exception 'Livre % : seuls les livres ajoutés par groupe peuvent être supprimés avec leur achat', p_livre_id
      using errcode = 'object_not_in_prerequisite_state';
  end if;
  if exists (select 1 from public.details_ventes_librairie where livre_id = p_livre_id) then
    raise exception 'Livre % : déjà vendu, il ne peut pas être supprimé', p_livre_id using errcode = 'DT002';
  end if;
  if exists (select 1 from public.demandes_clients_librairie dc
              where p_livre_id in (dc.livre_id, dc.livre_libere_id, dc.livre_supplement_id)) then
    raise exception 'Livre % : lié à une demande de client', p_livre_id using errcode = 'object_not_in_prerequisite_state';
  end if;

  perform set_config('dar.suppression_livre_groupe', p_livre_id::text, true);

  delete from public.mouvements_stock where systeme = 'librairie' and livre_librairie_id = p_livre_id;
  select coalesce(array_agg(distinct achat_id), '{}') into v_achats from public.details_achats_librairie where livre_id = p_livre_id;
  delete from public.details_achats_librairie where livre_id = p_livre_id;
  -- Achat devenu vide (tous ses livres supprimés) : supprimé aussi
  delete from public.achats_librairie a
   where a.id = any (v_achats)
     and not exists (select 1 from public.details_achats_librairie d where d.achat_id = a.id);
  delete from public.livres_librairie where id = p_livre_id;   -- la ligne de stock suit (on delete cascade)

  perform set_config('dar.suppression_livre_groupe', '', true);
  return v_livre.image_url;   -- image à effacer du stockage par l'application
end;
$$;

revoke execute on function public.supprimer_livre_ajout_groupe_librairie(bigint) from public, anon;
grant execute on function public.supprimer_livre_ajout_groupe_librairie(bigint) to authenticated, service_role;
