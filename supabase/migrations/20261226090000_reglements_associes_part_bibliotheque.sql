-- =====================================================================
-- DAR AL-TAYSIR — Bibliothèques associées : la commission de la fiche est la
-- part de la BIBLIOTHÈQUE (correction demandée par l'utilisateur, 2026-12-10)
--
-- Avant : commission = part de DAR AL-TAYSIR, la bibliothèque recevait le reste.
-- Désormais (différent des Bibliothèques partenaires) :
--   total des ventes          = somme (prix unitaire × quantité vendue)
--   part de la bibliothèque   = total × pourcentage de sa commission / 100
--   part de DAR AL-TAYSIR     = total − part de la bibliothèque
--
-- Colonnes existantes de reglements_associes (inchangées, sens précisé) :
--   pourcentage_commission = pourcentage de la bibliothèque appliqué (figé)
--   montant_bibliotheque   = part de la bibliothèque
--   total_commission       = part de DAR AL-TAYSIR (le reste)
-- La contrainte montant_bibliotheque = total_ventes − total_commission reste vraie.
--
-- Règlements déjà enregistrés avec l'ancienne règle (en production : 2 règlements,
-- n° 1 et n° 2 de « مكتبة القدس », commission 20 %) : CORRIGÉS avec l'accord de
-- l'utilisateur. Les deux montants sont simplement inversés :
--   montant_bibliotheque <- ancien total_commission   (20 % : part de la bibliothèque)
--   total_commission     <- ancien montant_bibliotheque (80 % : part de DAR AL-TAYSIR)
-- Rien d'autre ne change : total des ventes, pourcentage, quantités, détail par
-- livre, stocks et dates restent identiques. Seules les lignes qui suivent
-- exactement l'ancienne formule sont touchées (relancer ne change plus rien).
-- Le verrou « historique définitif » est suspendu le temps de cette seule
-- correction, puis rétabli dans la même transaction.
-- =====================================================================

alter table public.reglements_associes disable trigger reglements_associes_definitif;

update public.reglements_associes r
   set total_commission     = r.montant_bibliotheque,
       montant_bibliotheque = r.total_commission
 where r.total_commission = round(r.total_ventes * r.pourcentage_commission / 100, 2)
   and r.montant_bibliotheque = r.total_ventes - round(r.total_ventes * r.pourcentage_commission / 100, 2)
   and r.pourcentage_commission <> 50;

alter table public.reglements_associes enable trigger reglements_associes_definitif;

comment on column public.bibliotheques_associees.pourcentage_commission is
  'Commission de la bibliothèque associée (%) = SA part des ventes ; DAR AL-TAYSIR reçoit le reste. Copiée à chaque règlement';
comment on column public.reglements_associes.pourcentage_commission is
  'Pourcentage de la bibliothèque appliqué au règlement (figé) ; DAR AL-TAYSIR : 100 − ce pourcentage';
comment on column public.reglements_associes.montant_bibliotheque is
  'Part de la bibliothèque associée = total_ventes × pourcentage_commission / 100';
comment on column public.reglements_associes.total_commission is
  'Part de DAR AL-TAYSIR = total_ventes − montant_bibliotheque';

create or replace function public.regler_bibliotheque_associee(p_bibliotheque_id bigint, p_lignes jsonb, p_commission numeric)
returns table (reglement_id bigint, date_reglement timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  l            record;
  v_pct        numeric(5, 2);
  v_total      numeric(12, 2);
  v_qte_totale integer;
  v_id         bigint;
  v_date       timestamptz;
begin
  -- a) Forme des lignes
  if p_lignes is null or jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) = 0 then
    raise exception 'Aucune quantité vendue.' using errcode = 'DT030';
  end if;
  if jsonb_array_length(p_lignes) > 500 then
    raise exception 'Trop de lignes dans le règlement.' using errcode = 'invalid_parameter_value';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_lignes) x
    where jsonb_typeof(x) <> 'object'
       or coalesce(jsonb_typeof(x -> 'livre_id'), '') <> 'number'
       or coalesce(jsonb_typeof(x -> 'quantite'), '') <> 'number'
       or coalesce(jsonb_typeof(x -> 'prix_unitaire'), '') <> 'number'
       or (x ->> 'livre_id')::numeric <> trunc((x ->> 'livre_id')::numeric)
       or (x ->> 'quantite')::numeric <> trunc((x ->> 'quantite')::numeric)
       or (x ->> 'quantite')::numeric < 1 or (x ->> 'quantite')::numeric > 1000000
       or (x ->> 'prix_unitaire')::numeric < 0 or (x ->> 'prix_unitaire')::numeric > 9999999999) then
    raise exception 'Ligne de règlement invalide.' using errcode = 'invalid_parameter_value';
  end if;
  if (select count(distinct x ->> 'livre_id') from jsonb_array_elements(p_lignes) x) <> jsonb_array_length(p_lignes) then
    raise exception 'Un livre ne peut apparaître qu''une fois dans le règlement' using errcode = 'unique_violation';
  end if;

  -- b) Fiche verrouillée : deux règlements simultanés de la même bibliothèque
  --    passent l'un après l'autre ; commission identique à celle affichée
  select b.pourcentage_commission into v_pct from public.bibliotheques_associees b
  where b.id = p_bibliotheque_id for update;
  if not found then
    raise exception 'Bibliothèque associée % introuvable', p_bibliotheque_id using errcode = 'foreign_key_violation';
  end if;
  if p_commission is null or p_commission <> v_pct then
    raise exception 'La commission a changé (% au lieu de %).', v_pct, p_commission using errcode = 'DT032';
  end if;

  -- c) Lignes : livres de CETTE bibliothèque, stocks verrouillés, prix inchangés, stock suffisant
  create temporary table if not exists pg_temp.reglement_lignes (
    livre_id bigint primary key, nom text, type_livre public.type_livre, quantite integer, prix numeric(12, 2), stock integer
  ) on commit drop;
  truncate pg_temp.reglement_lignes;
  insert into pg_temp.reglement_lignes (livre_id, nom, type_livre, quantite, prix, stock)
  select a.id, e.nom, e.type, (x ->> 'quantite')::integer, a.prix_vente, s.quantite
  from jsonb_array_elements(p_lignes) x
  join public.livres_associes a on a.id = (x ->> 'livre_id')::bigint and a.bibliotheque_id = p_bibliotheque_id
  join public.stocks_associes s on s.livre_id = a.id
  join public.livres_entrepot e on e.id = a.livre_entrepot_id
  order by a.id
  for update of s;
  if (select count(*) from pg_temp.reglement_lignes) <> jsonb_array_length(p_lignes) then
    raise exception 'Livre introuvable dans cette bibliothèque.' using errcode = 'foreign_key_violation';
  end if;
  for l in
    select r.livre_id, r.prix, r.stock, r.quantite, (x ->> 'prix_unitaire')::numeric as prix_affiche
    from pg_temp.reglement_lignes r
    join jsonb_array_elements(p_lignes) x on (x ->> 'livre_id')::bigint = r.livre_id
  loop
    if l.prix <> l.prix_affiche then
      raise exception 'Le prix du livre % a changé (% au lieu de %).', l.livre_id, l.prix, l.prix_affiche using errcode = 'DT031';
    end if;
    if l.quantite > l.stock then
      raise exception 'Stock insuffisant pour le livre % : % disponible(s), % vendu(s).', l.livre_id, l.stock, l.quantite
        using errcode = 'check_violation';
    end if;
  end loop;

  -- d) Enregistrement : en-tête (totaux définitifs), détail par livre, sorties de stock
  select coalesce(sum(round(r.prix * r.quantite, 2)), 0), coalesce(sum(r.quantite), 0)
    into v_total, v_qte_totale
  from pg_temp.reglement_lignes r;

  insert into public.reglements_associes
    (bibliotheque_id, pourcentage_commission, quantite_vendue, total_ventes, total_commission, montant_bibliotheque)
  -- total_commission = part de DAR AL-TAYSIR (le reste) ; montant_bibliotheque = part de la bibliothèque (pourcentage de la fiche)
  values (p_bibliotheque_id, v_pct, v_qte_totale, v_total, v_total - round(v_total * v_pct / 100, 2), round(v_total * v_pct / 100, 2))
  returning reglements_associes.id, reglements_associes.date_reglement into v_id, v_date;

  insert into public.details_reglements_associes
    (reglement_id, bibliotheque_id, livre_associe_id, nom_livre, type_livre, quantite, prix_unitaire, total, stock_avant, stock_apres)
  select v_id, p_bibliotheque_id, r.livre_id, r.nom, r.type_livre, r.quantite, r.prix, round(r.prix * r.quantite, 2), r.stock, r.stock - r.quantite
  from pg_temp.reglement_lignes r
  order by r.livre_id;

  update public.stocks_associes s
     set quantite = s.quantite - r.quantite, updated_at = now()
    from pg_temp.reglement_lignes r
   where s.livre_id = r.livre_id;

  reglement_id := v_id;
  date_reglement := v_date;
  return next;
end;
$$;

revoke execute on function public.regler_bibliotheque_associee(bigint, jsonb, numeric) from public, anon, authenticated;
grant execute on function public.regler_bibliotheque_associee(bigint, jsonb, numeric) to service_role;
