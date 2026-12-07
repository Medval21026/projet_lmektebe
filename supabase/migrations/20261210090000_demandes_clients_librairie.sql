-- =====================================================================
-- DAR AL-TAYSIR — Ma librairie : achats pour clients (الشراء حسب طلب الزبون)
--
-- Une demande client (livre absent de la librairie) est enregistrée,
-- puis achetée, puis vendue au client. Aucun système parallèle :
--   * l'achat est un VRAI achat de Ma librairie (achats_librairie +
--     details_achats_librairie, via enregistrer_achat_librairie) ;
--   * la vente est une VRAIE vente de Ma librairie (enregistrer_vente_librairie,
--     la même que le bouton « Vendre ») ;
--   * le stock bouge uniquement par les mouvements générés par ces lignes.
-- Les statistiques (achats, dépenses, ventes, CA, bénéfices, quantités,
-- périodes) lisent ces tables : chaque opération y est comptée UNE fois,
-- et une demande n'est jamais comptée comme vente avant la vente réelle.
--
-- À l'achat, le livre est créé dans livres_librairie, marqué
-- reserve_client = true : il n'apparaît pas dans « Mes livres » / « Livres
-- de commerce » (exemplaires réservés au client).
-- Exemplaires supplémentaires (quantité achetée > demandée) :
--   * confirmés  -> second livre, propriete = 'achete' (Livres de commerce),
--                   ligne d'achat séparée au même prix d'achat ;
--   * refusés    -> restent sur le livre réservé (hors stock normal).
-- Annulation après achat (seulement si rien n'a été vendu au client) :
--   le livre réservé passe dans « Livres de commerce » (aucun mouvement,
--   aucune donnée supprimée ; son coût d'achat reste attaché au livre).
--
-- L'état de la demande est CALCULÉ (vue suivi_demandes_clients_librairie)
-- à partir des opérations réelles : il ne peut pas être incohérent.
--   en_attente | achete | partiellement_livre | termine | annule
--
-- Migration additive : aucune table, colonne ni donnée existante supprimée.
-- Entrepôt et Bibliothèques des autres ne sont pas concernés.
-- =====================================================================

-- 1) Livres réservés à un client (masqués des listes de Ma librairie)
alter table public.livres_librairie
  add column reserve_client boolean not null default false;

comment on column public.livres_librairie.reserve_client is
  'Livre acheté pour une demande client : exemplaires réservés, hors « Mes livres » / « Livres de commerce »';

-- 2) Demandes des clients
create table public.demandes_clients_librairie (
  id                      bigint generated always as identity primary key,
  -- Demande
  telephone_client        text,
  nom_livre               text not null,
  quantite_demandee       integer not null,
  prix_convenu            numeric(12, 2),          -- prix unitaire convenu (facultatif)
  date_demande            timestamptz not null default now(),
  -- Achat (rempli en une fois par enregistrer_achat_demande_client_librairie)
  achat_id                bigint unique references public.achats_librairie (id) on delete restrict,
  livre_id                bigint unique references public.livres_librairie (id) on delete restrict, -- livre réservé (ventes au client)
  livre_supplement_id     bigint unique references public.livres_librairie (id) on delete restrict, -- exemplaires supplémentaires confirmés
  prix_achat_unitaire     numeric(12, 2),
  quantite_achetee        integer,
  quantite_reservee       integer,
  quantite_supplementaire integer,
  supplement_ajoute       boolean,
  vendeur                 text,                    -- librairie / vendeur où le livre a été acheté
  date_achat              timestamptz,
  -- Annulation
  date_annulation         timestamptz,

  constraint demandes_clients_librairie_nom_non_vide check (btrim(nom_livre) <> '' and char_length(nom_livre) <= 200),
  constraint demandes_clients_librairie_telephone_valide check (telephone_client is null or (btrim(telephone_client) <> '' and char_length(telephone_client) <= 30)),
  constraint demandes_clients_librairie_quantite_valide check (quantite_demandee between 1 and 1000000),
  constraint demandes_clients_librairie_prix_convenu_positif check (prix_convenu is null or prix_convenu >= 0),
  constraint demandes_clients_librairie_vendeur_valide check (vendeur is null or (btrim(vendeur) <> '' and char_length(vendeur) <= 200)),
  -- Achat : tout ou rien, et quantités cohérentes
  constraint demandes_clients_librairie_achat_coherent check (
    (achat_id is null and livre_id is null and livre_supplement_id is null and prix_achat_unitaire is null
      and quantite_achetee is null and quantite_reservee is null and quantite_supplementaire is null
      and supplement_ajoute is null and vendeur is null and date_achat is null)
    or
    (achat_id is not null and livre_id is not null and prix_achat_unitaire >= 0 and date_achat is not null
      and quantite_achetee between 1 and 1000000
      and quantite_reservee = least(quantite_achetee, quantite_demandee)
      and quantite_supplementaire = quantite_achetee - quantite_reservee
      and supplement_ajoute is not null
      and (supplement_ajoute = (livre_supplement_id is not null))
      and (not supplement_ajoute or quantite_supplementaire > 0))
  )
);
create index demandes_clients_librairie_date_idx on public.demandes_clients_librairie (date_demande);

comment on table public.demandes_clients_librairie is
  'Achats pour clients (الشراء حسب طلب الزبون) de Ma librairie : demande, achat et lien vers le livre vendu au client';

-- 3) Suivi : état et quantités livrées, calculés depuis les ventes réelles
--    (ventes du livre réservé ; après une annulation, les ventes ultérieures
--     sont des ventes normales et ne comptent plus pour la demande).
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
    and (d.date_annulation is null or ve.date_vente <= d.date_annulation)
) v on true;

-- 4) Achat d'une demande : livre(s), achat, lignes et mouvements en UNE transaction
create function public.enregistrer_achat_demande_client_librairie(
  p_demande_id         bigint,
  p_quantite_achetee   integer,
  p_prix_achat         numeric,
  p_type               public.type_livre,
  p_prix_vente         numeric default null,  -- prix de vente du livre (défaut : prix convenu, sinon prix d'achat)
  p_vendeur            text    default null,
  p_ajouter_supplement boolean default false  -- confirmation explicite pour les exemplaires supplémentaires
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
    -- Exemplaires supplémentaires confirmés : dans « Livres de commerce »
    insert into public.livres_librairie (nom, type, prix_vente, propriete)
    values (d.nom_livre, p_type, v_prix_vente, 'achete')
    returning id into v_livre_sup;
    v_lignes := jsonb_build_array(
      jsonb_build_object('livre_id', v_livre,     'quantite', v_reserve,    'prix_achat_unitaire', p_prix_achat),
      jsonb_build_object('livre_id', v_livre_sup, 'quantite', v_supplement, 'prix_achat_unitaire', p_prix_achat));
  else
    -- Tous les exemplaires restent liés à la demande (hors stock normal)
    v_lignes := jsonb_build_array(
      jsonb_build_object('livre_id', v_livre, 'quantite', p_quantite_achetee, 'prix_achat_unitaire', p_prix_achat));
  end if;

  -- Le même enregistrement d'achat que le reste de Ma librairie (lignes + mouvements d'entrée)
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

-- 5) Annulation : avant toute vente au client uniquement
create function public.annuler_demande_client_librairie(p_demande_id bigint)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  d       public.demandes_clients_librairie;
  v_vendu integer;
begin
  select * into d from public.demandes_clients_librairie where id = p_demande_id for update;
  if not found then
    raise exception 'Demande % introuvable', p_demande_id using errcode = 'no_data_found';
  end if;
  if d.date_annulation is not null then
    raise exception 'Demande % déjà annulée', p_demande_id using errcode = 'object_not_in_prerequisite_state';
  end if;
  if d.livre_id is not null then
    select coalesce(sum(quantite), 0) into v_vendu from public.details_ventes_librairie where livre_id = d.livre_id;
    if v_vendu > 0 then
      raise exception 'Demande % déjà (partiellement) livrée : annulation impossible', p_demande_id
        using errcode = 'object_not_in_prerequisite_state';
    end if;
    -- Exemplaires déjà achetés : ils rejoignent les « Livres de commerce »
    update public.livres_librairie set reserve_client = false, propriete = 'achete' where id = d.livre_id;
  end if;
  update public.demandes_clients_librairie set date_annulation = now() where id = p_demande_id;
end;
$$;

-- 6) Sécurité : même modèle que le reste de l'application
alter table public.demandes_clients_librairie enable row level security;
revoke all on public.demandes_clients_librairie from anon;
revoke all on public.demandes_clients_librairie from authenticated;
grant select, insert, update on public.demandes_clients_librairie to authenticated; -- pas de suppression (historique)
create policy "demandes_clients_librairie_lecture" on public.demandes_clients_librairie
  for select to authenticated using (true);
create policy "demandes_clients_librairie_creation" on public.demandes_clients_librairie
  for insert to authenticated with check (true);
create policy "demandes_clients_librairie_modification" on public.demandes_clients_librairie
  for update to authenticated using (true) with check (true);

revoke all on public.suivi_demandes_clients_librairie from anon;
grant select on public.suivi_demandes_clients_librairie to authenticated;

revoke execute on function
  public.enregistrer_achat_demande_client_librairie(bigint, integer, numeric, public.type_livre, numeric, text, boolean),
  public.annuler_demande_client_librairie(bigint)
from public, anon;
grant execute on function
  public.enregistrer_achat_demande_client_librairie(bigint, integer, numeric, public.type_livre, numeric, text, boolean),
  public.annuler_demande_client_librairie(bigint)
to authenticated, service_role;
