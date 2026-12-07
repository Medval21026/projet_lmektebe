-- =====================================================================
-- DAR AL-TAYSIR — Achats pour clients : regroupement dans « Les livres de
-- commerce » et libération du reste après une livraison partielle
--
-- 1) Avant de mettre des exemplaires dans « Les livres de commerce », on
--    cherche un livre de commerce du MÊME NOM (casse et espaces ignorés) :
--    s'il existe, les exemplaires lui sont ajoutés ; sinon un livre est créé.
--      * achat (supplément confirmé) : la ligne d'achat va directement sur le
--        livre existant (vrai prix d'achat) ;
--      * annulation / libération : les exemplaires passent du livre réservé
--        au livre existant par deux mouvements d'ajustement (-n / +n), tracés
--        dans l'historique ; sans livre existant, le livre réservé devient
--        lui-même un livre de commerce (comme avant).
-- 2) « Libérer le reste » : après une livraison partielle (ou avec des
--    exemplaires supplémentaires gardés), les exemplaires encore réservés
--    rejoignent « Les livres de commerce » et la demande est clôturée
--    (état « Terminé », date_cloture).
-- 3) Correction des doublons « hh » (livres 134 et 135, demande 6), avec
--    l'accord de l'utilisateur : le 135 reçoit l'exemplaire du 134, qui
--    redevient un livre réservé (masqué) à 0. Rien n'est supprimé.
--
-- Aucune table ni donnée supprimée. Seule la contrainte d'unicité de
-- livre_supplement_id est retirée (plusieurs demandes peuvent désormais
-- alimenter le même livre de commerce). La vue de suivi est recréée pour
-- prendre en compte la clôture.
-- =====================================================================

-- 1) Nouvelles colonnes : clôture et destination des exemplaires libérés
alter table public.demandes_clients_librairie
  drop constraint demandes_clients_librairie_livre_supplement_id_key,
  add column date_cloture     timestamptz,
  add column livre_libere_id  bigint references public.livres_librairie (id) on delete restrict,
  add column quantite_liberee integer,
  add constraint demandes_clients_librairie_cloture_coherente check (
    date_cloture is null or (achat_id is not null and date_annulation is null)),
  add constraint demandes_clients_librairie_liberation_coherente check (
    (livre_libere_id is null and quantite_liberee is null)
    or (livre_libere_id is not null and quantite_liberee > 0 and (date_cloture is not null or date_annulation is not null)));

create index demandes_clients_librairie_livre_supplement_idx on public.demandes_clients_librairie (livre_supplement_id) where livre_supplement_id is not null;

comment on column public.demandes_clients_librairie.date_cloture is
  'Clôture après livraison partielle : le reste réservé est passé dans « Les livres de commerce »';
comment on column public.demandes_clients_librairie.livre_libere_id is
  'Livre de « Les livres de commerce » qui a reçu les exemplaires libérés (annulation ou clôture)';

-- 2) Nom normalisé pour la comparaison (casse et espaces ignorés)
create function public.normaliser_nom_livre(p_nom text)
returns text
language sql
immutable
set search_path = ''
as $$ select lower(btrim(regexp_replace(coalesce(p_nom, ''), '\s+', ' ', 'g'))) $$;

-- 3) Livre de commerce existant portant ce nom (le plus ancien), hors livre exclu
create function public.livre_commerce_existant_librairie(p_nom text, p_exclure bigint default null)
returns bigint
language sql
stable
security invoker
set search_path = ''
as $$
  select l.id
    from public.livres_librairie l
   where not l.reserve_client
     and l.propriete = 'achete'
     and public.normaliser_nom_livre(l.nom) = public.normaliser_nom_livre(p_nom)
     and l.id is distinct from p_exclure
   order by l.id
   limit 1
$$;

-- 4) Exemplaires restants d'un livre réservé -> « Les livres de commerce »
--    Retourne le livre qui les a reçus et leur nombre (0 s'il n'y a rien).
create function public.transferer_reserve_vers_commerce_librairie(p_livre_reserve bigint, p_nom text, out livre_cible bigint, out quantite integer)
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- Pas de verrou sur le stock (droit UPDATE réservé aux déclencheurs) : la demande est
  -- verrouillée par l'appelant, et si le stock a changé, l'ajustement -n est refusé
  -- (stock insuffisant) et toute l'opération est annulée.
  select s.quantite into quantite from public.stocks_librairie s where s.livre_id = p_livre_reserve;
  quantite := coalesce(quantite, 0);
  if quantite = 0 then
    livre_cible := null;
    return;
  end if;

  livre_cible := public.livre_commerce_existant_librairie(p_nom, p_livre_reserve);
  if livre_cible is not null then
    -- Ajout au livre existant : transfert tracé par deux ajustements
    insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite)
    values ('librairie', p_livre_reserve, 'ajustement', -quantite),
           ('librairie', livre_cible,     'ajustement',  quantite);
  else
    -- Aucun livre de ce nom : le livre réservé devient un livre de commerce
    update public.livres_librairie set reserve_client = false, propriete = 'achete' where id = p_livre_reserve;
    livre_cible := p_livre_reserve;
  end if;
end;
$$;

-- 5) Suivi : la clôture termine la demande ; les ventes après annulation
--    ou clôture ne comptent plus pour elle.
drop view public.suivi_demandes_clients_librairie;
create view public.suivi_demandes_clients_librairie
with (security_invoker = true)
as
select
  d.*,
  coalesce(v.quantite_vendue, 0) as quantite_vendue,
  coalesce(v.montant_vendu, 0)   as montant_vendu,
  v.derniere_vente,
  case
    when d.date_annulation is not null                         then 'annule'
    when d.achat_id is null                                    then 'en_attente'
    when d.date_cloture is not null                            then 'termine'
    when coalesce(v.quantite_vendue, 0) >= d.quantite_demandee then 'termine'
    when coalesce(v.quantite_vendue, 0) > 0                    then 'partiellement_livre'
    else 'achete'
  end as statut
from public.demandes_clients_librairie d
left join lateral (
  select sum(dv.quantite)                    as quantite_vendue,
         sum(dv.quantite * dv.prix_unitaire) as montant_vendu,
         max(ve.date_vente)                  as derniere_vente
  from public.details_ventes_librairie dv
  join public.ventes_librairie ve on ve.id = dv.vente_id
  where dv.livre_id = d.livre_id
    and ve.date_vente <= coalesce(d.date_annulation, d.date_cloture, 'infinity')
) v on true;

revoke all on public.suivi_demandes_clients_librairie from anon;
grant select on public.suivi_demandes_clients_librairie to authenticated;

-- 6) Achat : supplément confirmé ajouté au livre de commerce existant du même nom
create or replace function public.enregistrer_achat_demande_client_librairie(
  p_demande_id         bigint,
  p_quantite_achetee   integer,
  p_prix_achat         numeric,
  p_type               public.type_livre,
  p_prix_vente         numeric default null,
  p_vendeur            text    default null,
  p_ajouter_supplement boolean default false
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  d            public.demandes_clients_librairie;
  v_reserve    integer;
  v_supplement integer;
  v_ajouter    boolean;
  v_prix_vente numeric(12, 2);
  v_vendeur    text := nullif(btrim(regexp_replace(coalesce(p_vendeur, ''), '\s+', ' ', 'g')), '');
  v_livre      bigint;
  v_livre_sup  bigint;
  v_lignes     jsonb;
  v_achat      bigint;
begin
  select * into d from public.demandes_clients_librairie where id = p_demande_id for update;
  if not found then
    raise exception 'Demande % introuvable', p_demande_id using errcode = 'no_data_found';
  end if;
  if d.date_annulation is not null then
    raise exception 'Demande % annulée', p_demande_id using errcode = 'object_not_in_prerequisite_state';
  end if;
  if d.achat_id is not null then
    raise exception 'Demande % déjà achetée', p_demande_id using errcode = 'object_not_in_prerequisite_state';
  end if;
  if p_quantite_achetee is null or p_quantite_achetee not between 1 and 1000000 then
    raise exception 'Quantité achetée invalide' using errcode = 'invalid_parameter_value';
  end if;
  if p_prix_achat is null or p_prix_achat < 0 then
    raise exception 'Prix d''achat invalide' using errcode = 'invalid_parameter_value';
  end if;
  if p_type is null then
    raise exception 'Type de livre obligatoire' using errcode = 'invalid_parameter_value';
  end if;
  v_prix_vente := coalesce(p_prix_vente, d.prix_convenu, p_prix_achat);
  if v_prix_vente < 0 then
    raise exception 'Prix de vente invalide' using errcode = 'invalid_parameter_value';
  end if;

  v_reserve    := least(p_quantite_achetee, d.quantite_demandee);
  v_supplement := p_quantite_achetee - v_reserve;
  v_ajouter    := coalesce(p_ajouter_supplement, false) and v_supplement > 0;

  -- Livre réservé au client (masqué des listes)
  insert into public.livres_librairie (nom, type, prix_vente, reserve_client)
  values (d.nom_livre, p_type, v_prix_vente, true)
  returning id into v_livre;

  if v_ajouter then
    -- Supplément confirmé : livre de commerce du même nom s'il existe, sinon nouveau livre
    v_livre_sup := public.livre_commerce_existant_librairie(d.nom_livre);
    if v_livre_sup is null then
      insert into public.livres_librairie (nom, type, prix_vente, propriete)
      values (d.nom_livre, p_type, v_prix_vente, 'achete')
      returning id into v_livre_sup;
    end if;
    v_lignes := jsonb_build_array(
      jsonb_build_object('livre_id', v_livre,     'quantite', v_reserve,    'prix_achat_unitaire', p_prix_achat),
      jsonb_build_object('livre_id', v_livre_sup, 'quantite', v_supplement, 'prix_achat_unitaire', p_prix_achat));
  else
    v_lignes := jsonb_build_array(
      jsonb_build_object('livre_id', v_livre, 'quantite', p_quantite_achetee, 'prix_achat_unitaire', p_prix_achat));
  end if;

  v_achat := public.enregistrer_achat_librairie(v_lignes, now());

  update public.demandes_clients_librairie
     set achat_id                = v_achat,
         livre_id                = v_livre,
         livre_supplement_id     = v_livre_sup,
         prix_achat_unitaire     = p_prix_achat,
         quantite_achetee        = p_quantite_achetee,
         quantite_reservee       = v_reserve,
         quantite_supplementaire = v_supplement,
         supplement_ajoute       = v_ajouter,
         vendeur                 = v_vendeur,
         date_achat              = (select a.date_achat from public.achats_librairie a where a.id = v_achat)
   where id = p_demande_id;

  return v_achat;
end;
$$;

-- 7) Annulation (avant toute vente) : exemplaires ajoutés au livre de commerce existant
create or replace function public.annuler_demande_client_librairie(p_demande_id bigint)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  d       public.demandes_clients_librairie;
  v_vendu integer;
  v_cible bigint;
  v_qte   integer := 0;
begin
  select * into d from public.demandes_clients_librairie where id = p_demande_id for update;
  if not found then
    raise exception 'Demande % introuvable', p_demande_id using errcode = 'no_data_found';
  end if;
  if d.date_annulation is not null or d.date_cloture is not null then
    raise exception 'Demande % déjà annulée ou clôturée', p_demande_id using errcode = 'object_not_in_prerequisite_state';
  end if;
  if d.livre_id is not null then
    select coalesce(sum(quantite), 0) into v_vendu from public.details_ventes_librairie where livre_id = d.livre_id;
    if v_vendu > 0 then
      raise exception 'Demande % déjà (partiellement) livrée : annulation impossible', p_demande_id
        using errcode = 'object_not_in_prerequisite_state';
    end if;
    select r.livre_cible, r.quantite into v_cible, v_qte
      from public.transferer_reserve_vers_commerce_librairie(d.livre_id, d.nom_livre) r;
  end if;
  update public.demandes_clients_librairie
     set date_annulation  = now(),
         livre_libere_id  = case when v_qte > 0 then v_cible end,
         quantite_liberee = case when v_qte > 0 then v_qte end
   where id = p_demande_id;
end;
$$;

-- 8) Libérer le reste : après une vente au client, les exemplaires encore
--    réservés rejoignent « Les livres de commerce » ; la demande est clôturée.
create function public.liberer_reste_demande_client_librairie(p_demande_id bigint)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  d       public.demandes_clients_librairie;
  v_vendu integer;
  v_cible bigint;
  v_qte   integer;
begin
  select * into d from public.demandes_clients_librairie where id = p_demande_id for update;
  if not found then
    raise exception 'Demande % introuvable', p_demande_id using errcode = 'no_data_found';
  end if;
  if d.date_annulation is not null or d.date_cloture is not null or d.livre_id is null then
    raise exception 'Demande % : rien à libérer (non achetée, annulée ou déjà clôturée)', p_demande_id
      using errcode = 'object_not_in_prerequisite_state';
  end if;
  select coalesce(sum(quantite), 0) into v_vendu from public.details_ventes_librairie where livre_id = d.livre_id;
  if v_vendu = 0 then
    -- Rien de livré : c'est une annulation
    raise exception 'Demande % : aucune vente au client, utilisez l''annulation', p_demande_id
      using errcode = 'object_not_in_prerequisite_state';
  end if;

  select r.livre_cible, r.quantite into v_cible, v_qte
    from public.transferer_reserve_vers_commerce_librairie(d.livre_id, d.nom_livre) r;
  if v_qte = 0 then
    raise exception 'Demande % : aucun exemplaire réservé restant', p_demande_id
      using errcode = 'object_not_in_prerequisite_state';
  end if;

  update public.demandes_clients_librairie
     set date_cloture     = now(),
         livre_libere_id  = v_cible,
         quantite_liberee = v_qte
   where id = p_demande_id;
  return v_qte;
end;
$$;

-- 9) Droits
revoke execute on function
  public.normaliser_nom_livre(text),
  public.livre_commerce_existant_librairie(text, bigint),
  public.transferer_reserve_vers_commerce_librairie(bigint, text),
  public.liberer_reste_demande_client_librairie(bigint)
from public, anon;
grant execute on function
  public.normaliser_nom_livre(text),
  public.livre_commerce_existant_librairie(text, bigint),
  public.transferer_reserve_vers_commerce_librairie(bigint, text),
  public.liberer_reste_demande_client_librairie(bigint)
to authenticated, service_role;

-- 10) Doublons « hh » existants (demande 6 annulée : livre réservé 134 converti
--     en livre de commerce, supplément sur le livre 135). Appliqué seulement si
--     les données sont exactement dans cet état ; sinon rien n'est fait.
do $$
declare v_stock integer;
begin
  select s.quantite into v_stock from public.stocks_librairie s where s.livre_id = 134;
  if exists (select 1 from public.demandes_clients_librairie
              where id = 6 and livre_id = 134 and livre_supplement_id = 135
                and date_annulation is not null and livre_libere_id is null)
     and exists (select 1 from public.livres_librairie where id = 134 and not reserve_client and propriete = 'achete')
     and exists (select 1 from public.livres_librairie where id = 135 and not reserve_client and propriete = 'achete')
     and (select public.normaliser_nom_livre(nom) from public.livres_librairie where id = 134)
       = (select public.normaliser_nom_livre(nom) from public.livres_librairie where id = 135)
     and coalesce(v_stock, 0) > 0
  then
    insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite)
    values ('librairie', 134, 'ajustement', -v_stock),
           ('librairie', 135, 'ajustement',  v_stock);
    update public.livres_librairie set reserve_client = true where id = 134;
    update public.demandes_clients_librairie set livre_libere_id = 135, quantite_liberee = v_stock where id = 6;
    raise notice 'Doublons « hh » fusionnés : % exemplaire(s) du livre 134 ajoutés au livre 135', v_stock;
  end if;
end $$;
