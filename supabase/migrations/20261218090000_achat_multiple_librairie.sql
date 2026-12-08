-- =============================================================================
-- Ma librairie : enregistrement de plusieurs livres en une seule opération
-- (achat de plusieurs livres, total confirmé par l'utilisateur).
--
-- Ajoute UNE fonction ; aucune table, aucune donnée existante n'est modifiée.
-- Réutilise le mécanisme existant : enregistrer_achat_librairie crée l'achat
-- et ses lignes ; les triggers enregistrent les mouvements d'entrée et mettent
-- à jour le stock. Tout est dans une seule transaction : si une ligne échoue,
-- rien n'est enregistré (aucun livre créé, aucun achat, aucun stock modifié).
--
-- Choix de l'utilisateur : chaque ligne {"nom", "quantite",
-- "prix_achat_unitaire", "type"?} crée TOUJOURS un nouveau livre, même si un
-- livre du même nom existe déjà (il est enregistré une deuxième fois avec le
-- nouveau prix et la nouvelle quantité ; l'ancien livre n'est pas touché).
-- Le nouveau livre va dans « Les livres de commerce » (achete), avec prix de
-- vente = prix unitaire et type donné, ou déduit du prix :
-- < 500 petit, 500 à 1500 moyen, > 1500 grand.
-- =============================================================================

create function public.enregistrer_achat_multiple_librairie(p_lignes jsonb)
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

    -- Toujours un nouveau livre (même nom possible) dans « Les livres de commerce »
    insert into public.livres_librairie (nom, type, prix_vente, propriete)
    values (v_nom, v_type, v_prix, 'achete')
    returning id into v_livre;

    v_lignes := v_lignes || jsonb_build_object('livre_id', v_livre, 'quantite', v_qte, 'prix_achat_unitaire', v_prix);
  end loop;

  -- Achat, lignes, mouvements d'entrée et stock : mécanisme existant
  achat_id := public.enregistrer_achat_librairie(v_lignes);
  livres_crees := v_rang;
  return next;
end;
$$;

comment on function public.enregistrer_achat_multiple_librairie(jsonb) is
  'Ma librairie : plusieurs livres en un achat, en une transaction ; chaque ligne crée un nouveau livre '
  'dans « Les livres de commerce » (prix de vente = prix unitaire, type déduit du prix), même si le nom existe.';

revoke execute on function public.enregistrer_achat_multiple_librairie(jsonb) from public, anon;
grant execute on function public.enregistrer_achat_multiple_librairie(jsonb) to authenticated, service_role;
