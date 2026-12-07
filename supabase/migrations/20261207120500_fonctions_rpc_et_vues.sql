-- =====================================================================
-- DAR AL-TAYSIR — Fonctions RPC transactionnelles et vue de soldes
--
-- Chaque fonction crée l'en-tête et toutes ses lignes dans UNE seule
-- transaction : si une ligne échoue (stock insuffisant, livre d'un autre
-- espace...), rien n'est enregistré. Le stock est mis à jour par les
-- triggers (aucune mise à jour du stock ici => pas de double comptage).
--
-- Format de p_lignes (tableau JSON) :
--   achats : [{"livre_id": 1, "quantite": 10, "prix_achat_unitaire": 150}]
--   ventes : [{"livre_id": 1, "quantite": 2, "prix_unitaire": 300}]  -- prix optionnel
--   dépôts : [{"livre_id": 1, "quantite": 30}]
--
-- Appel depuis supabase-js : supabase.rpc('enregistrer_vente_librairie', { p_lignes: [...] })
-- =====================================================================

create function public.verifier_lignes(p_lignes jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_lignes is null or jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) = 0 then
    raise exception 'L''opération doit contenir au moins une ligne (tableau JSON non vide)'
      using errcode = 'invalid_parameter_value';
  end if;
end;
$$;

-- ---------------- Entrepôt ----------------

create function public.enregistrer_achat_entrepot(p_lignes jsonb, p_date_achat timestamptz default now())
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id bigint;
begin
  perform public.verifier_lignes(p_lignes);
  insert into public.achats_entrepot (date_achat) values (coalesce(p_date_achat, now())) returning id into v_id;
  insert into public.details_achats_entrepot (achat_id, livre_id, quantite, prix_achat_unitaire)
  select v_id, (l ->> 'livre_id')::bigint, (l ->> 'quantite')::integer, (l ->> 'prix_achat_unitaire')::numeric
  from jsonb_array_elements(p_lignes) as l;
  return v_id;
end;
$$;

create function public.enregistrer_vente_entrepot(p_lignes jsonb, p_date_vente timestamptz default now())
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id bigint;
begin
  perform public.verifier_lignes(p_lignes);
  insert into public.ventes_entrepot (date_vente) values (coalesce(p_date_vente, now())) returning id into v_id;
  insert into public.details_ventes_entrepot (vente_id, livre_id, quantite, prix_unitaire)
  select v_id, (l ->> 'livre_id')::bigint, (l ->> 'quantite')::integer, (l ->> 'prix_unitaire')::numeric
  from jsonb_array_elements(p_lignes) as l;
  return v_id;
end;
$$;

-- ---------------- Ma librairie ----------------

create function public.enregistrer_achat_librairie(p_lignes jsonb, p_date_achat timestamptz default now())
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id bigint;
begin
  perform public.verifier_lignes(p_lignes);
  insert into public.achats_librairie (date_achat) values (coalesce(p_date_achat, now())) returning id into v_id;
  insert into public.details_achats_librairie (achat_id, livre_id, quantite, prix_achat_unitaire)
  select v_id, (l ->> 'livre_id')::bigint, (l ->> 'quantite')::integer, (l ->> 'prix_achat_unitaire')::numeric
  from jsonb_array_elements(p_lignes) as l;
  return v_id;
end;
$$;

create function public.enregistrer_vente_librairie(p_lignes jsonb, p_date_vente timestamptz default now())
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id bigint;
begin
  perform public.verifier_lignes(p_lignes);
  insert into public.ventes_librairie (date_vente) values (coalesce(p_date_vente, now())) returning id into v_id;
  insert into public.details_ventes_librairie (vente_id, livre_id, quantite, prix_unitaire)
  select v_id, (l ->> 'livre_id')::bigint, (l ->> 'quantite')::integer, (l ->> 'prix_unitaire')::numeric
  from jsonb_array_elements(p_lignes) as l;
  return v_id;
end;
$$;

-- ---------------- Bibliothèques des autres ----------------

create function public.enregistrer_depot_autres(
  p_bibliotheque_id bigint,
  p_lignes jsonb,
  p_date_depot timestamptz default now()
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id bigint;
begin
  perform public.verifier_lignes(p_lignes);
  insert into public.depots_autres (bibliotheque_id, date_depot)
  values (p_bibliotheque_id, coalesce(p_date_depot, now())) returning id into v_id;
  insert into public.details_depots_autres (depot_id, livre_id, quantite)
  select v_id, (l ->> 'livre_id')::bigint, (l ->> 'quantite')::integer
  from jsonb_array_elements(p_lignes) as l;
  return v_id;
end;
$$;

create function public.enregistrer_vente_livres_autres(p_lignes jsonb, p_date_vente timestamptz default now())
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id bigint;
begin
  perform public.verifier_lignes(p_lignes);
  insert into public.ventes_livres_autres (date_vente) values (coalesce(p_date_vente, now())) returning id into v_id;
  -- Propriétaire et commission sont figés par le trigger de la ligne.
  insert into public.details_ventes_livres_autres (vente_id, livre_id, quantite, prix_unitaire)
  select v_id, (l ->> 'livre_id')::bigint, (l ->> 'quantite')::integer, (l ->> 'prix_unitaire')::numeric
  from jsonb_array_elements(p_lignes) as l;
  return v_id;
end;
$$;

-- ---------------- Vue : soldes dus aux bibliothèques ----------------
-- Calculée à la volée (aucune table de statistiques).

create view public.soldes_bibliotheques_autres
with (security_invoker = true)
as
select
  b.id                                                as bibliotheque_id,
  b.nom,
  coalesce(v.total_ventes, 0)                         as total_ventes,
  coalesce(v.total_commission, 0)                     as total_commission,
  coalesce(v.total_proprietaire, 0)                   as total_du_proprietaire,
  coalesce(r.total_regle, 0)                          as total_regle,
  coalesce(v.total_proprietaire, 0) - coalesce(r.total_regle, 0) as solde_restant
from public.bibliotheques_autres b
left join (
  select bibliotheque_id,
         sum(montant_total)        as total_ventes,
         sum(montant_commission)   as total_commission,
         sum(montant_proprietaire) as total_proprietaire
  from public.details_ventes_livres_autres
  group by bibliotheque_id
) v on v.bibliotheque_id = b.id
left join (
  select bibliotheque_id, sum(montant) as total_regle
  from public.reglements_bibliotheques_autres
  group by bibliotheque_id
) r on r.bibliotheque_id = b.id;
