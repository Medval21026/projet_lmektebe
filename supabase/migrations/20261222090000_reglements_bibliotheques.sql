-- =============================================================================
-- Bibliothèques : règlement périodique (« Faire le règlement »)
--
-- AJOUTE SEULEMENT : aucune table, colonne, ligne, vente, commission, livre ou
-- stock n'est supprimé ni modifié.
--
-- Un règlement couvre toutes les ventes de la bibliothèque depuis le règlement
-- précédent (ou depuis sa création) jusqu'au moment du règlement. Il est
-- enregistré DÉFINITIVEMENT avec ses totaux et le détail par livre.
-- Les ventes ne sont jamais effacées : les statistiques de la nouvelle période
-- comptent seulement les lignes de vente postérieures au dernier règlement
-- (identifiant > derniere_ligne_vente_id). Le stock n'est pas touché.
--
--   1) colonnes ajoutées à reglements_bibliotheques_autres (table existante, vide) ;
--   2) table details_reglements_bibliotheques_autres : détail figé par livre ;
--   3) protections : ni modification ni suppression (sauf le chemin du PDF) ;
--   4) fonction regler_bibliotheque_autres : le règlement en une transaction.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1) Règlements : période, totaux, borne des ventes couvertes, PDF
-- ---------------------------------------------------------------------------
alter table public.reglements_bibliotheques_autres
  add column date_debut              timestamptz,     -- règlement précédent, ou création de la bibliothèque
  add column date_fin                timestamptz,     -- moment du règlement
  add column derniere_ligne_vente_id bigint,          -- dernière ligne de vente couverte
  add column quantite_vendue         integer,
  add column total_ventes            numeric(12, 2),
  add column total_commission        numeric(12, 2),  -- commission de DAR AL-TAYSIR
  add column pdf_chemin              text,            -- PDF dans le bucket privé « rapports »
  add column created_at              timestamptz not null default now();
-- « montant » (colonne existante) = part revenant à la bibliothèque.

alter table public.reglements_bibliotheques_autres
  -- Toutes les informations sont obligatoires pour les nouveaux règlements ;
  -- « not valid » : d'éventuelles lignes anciennes (0 aujourd'hui) restent intactes
  add constraint reglements_bibliotheques_autres_periode_complete check (
    date_debut is not null and date_fin is not null and date_fin >= date_debut
    and derniere_ligne_vente_id is not null
    and quantite_vendue > 0 and total_ventes >= 0 and total_commission >= 0
    and montant = total_ventes - total_commission
  ) not valid,
  -- Jamais deux règlements couvrant les mêmes ventes
  add constraint reglements_bibliotheques_autres_ventes_unique
    unique (bibliotheque_id, derniere_ligne_vente_id);

-- ---------------------------------------------------------------------------
-- 2) Détail figé par livre (et par prix, si un livre a été vendu à plusieurs prix)
-- ---------------------------------------------------------------------------
create table public.details_reglements_bibliotheques_autres (
  id                bigint generated always as identity primary key,
  reglement_id      bigint not null references public.reglements_bibliotheques_autres (id) on delete restrict,
  livre_id          bigint not null references public.livres_autres (id) on delete restrict,
  nom_livre         text not null,                -- nom au moment du règlement
  quantite          integer not null,
  prix_unitaire     numeric(12, 2) not null,
  total_ventes      numeric(12, 2) not null,
  total_commission  numeric(12, 2) not null,
  part_bibliotheque numeric(12, 2) not null,
  constraint details_reglements_bibliotheques_autres_quantite_positive check (quantite > 0),
  constraint details_reglements_bibliotheques_autres_montants_positifs
    check (prix_unitaire >= 0 and total_ventes >= 0 and total_commission >= 0),
  constraint details_reglements_bibliotheques_autres_part_coherente
    check (part_bibliotheque = total_ventes - total_commission),
  constraint details_reglements_bibliotheques_autres_ligne_unique unique (reglement_id, livre_id, prix_unitaire)
);
create index details_reglements_bibliotheques_autres_reglement_idx
  on public.details_reglements_bibliotheques_autres (reglement_id);

comment on table public.details_reglements_bibliotheques_autres is
  'Détail figé de chaque règlement d''une bibliothèque (par livre et prix). Définitif.';

-- ---------------------------------------------------------------------------
-- 3) Historique définitif
-- ---------------------------------------------------------------------------

-- Règlement : seul le chemin du PDF peut être enregistré (ou régénéré)
create function public.proteger_reglement_bibliotheque_autres()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE'
     or (to_jsonb(new) - 'pdf_chemin') is distinct from (to_jsonb(old) - 'pdf_chemin') then
    raise exception 'Un règlement est définitif (seul son PDF peut être enregistré).'
      using errcode = 'DT001';
  end if;
  return new;
end;
$$;
create trigger reglements_bibliotheques_autres_definitif
  before update or delete on public.reglements_bibliotheques_autres
  for each row execute function public.proteger_reglement_bibliotheque_autres();

create trigger details_reglements_bibliotheques_autres_definitif
  before update or delete on public.details_reglements_bibliotheques_autres
  for each row execute function public.interdire_modification();

-- ---------------------------------------------------------------------------
-- 4) Faire le règlement (une seule transaction)
--    p_derniere_ligne : dernière ligne de vente affichée dans la confirmation ;
--    p_total_ventes   : total affiché ; s'il a changé entre-temps, rien n'est
--                       enregistré (la confirmation doit être relue).
-- ---------------------------------------------------------------------------
create function public.regler_bibliotheque_autres(
  p_bibliotheque_id bigint,
  p_derniere_ligne  bigint,
  p_total_ventes    numeric)
returns bigint                       -- id du règlement
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_creation   timestamptz;
  v_depuis     bigint;
  v_debut      timestamptz;
  v_fin        timestamptz;
  v_quantite   integer;
  v_ventes     numeric(12, 2);
  v_commission numeric(12, 2);
  v_id         bigint;
begin
  -- Les ventes en cours d'enregistrement se terminent d'abord ; les nouvelles
  -- attendent la fin du règlement : aucune ligne ne peut être oubliée.
  lock table public.details_ventes_livres_autres in share mode;
  -- Deux règlements simultanés de la même bibliothèque passent l'un après l'autre
  select created_at into v_creation from public.bibliotheques_autres
  where id = p_bibliotheque_id for update;
  if not found then
    raise exception 'Bibliothèque % introuvable', p_bibliotheque_id using errcode = 'foreign_key_violation';
  end if;

  -- Période : depuis le dernier règlement, sinon depuis la création
  select r.derniere_ligne_vente_id, r.date_fin into v_depuis, v_debut
  from public.reglements_bibliotheques_autres r
  where r.bibliotheque_id = p_bibliotheque_id and r.derniere_ligne_vente_id is not null
  order by r.derniere_ligne_vente_id desc
  limit 1;
  v_depuis := coalesce(v_depuis, 0);
  v_debut  := coalesce(v_debut, v_creation);

  if p_derniere_ligne is null or p_derniere_ligne <= v_depuis then
    raise exception 'Ces ventes ont déjà été réglées.' using errcode = 'DT020';
  end if;

  select coalesce(sum(d.quantite), 0), coalesce(sum(d.montant_total), 0), coalesce(sum(d.montant_commission), 0)
    into v_quantite, v_ventes, v_commission
  from public.details_ventes_livres_autres d
  where d.bibliotheque_id = p_bibliotheque_id and d.id > v_depuis and d.id <= p_derniere_ligne;

  if v_quantite = 0 then
    raise exception 'Aucune vente à régler.' using errcode = 'DT021';
  end if;
  if p_total_ventes is null or v_ventes <> p_total_ventes then
    raise exception 'Les ventes ont changé (% au lieu de %).', v_ventes, p_total_ventes using errcode = 'DT022';
  end if;
  if v_ventes - v_commission <= 0 then
    raise exception 'Aucun montant ne revient à la bibliothèque.' using errcode = 'DT023';
  end if;

  v_fin := greatest(clock_timestamp(), v_debut);
  insert into public.reglements_bibliotheques_autres
    (bibliotheque_id, montant, date_reglement, date_debut, date_fin, derniere_ligne_vente_id,
     quantite_vendue, total_ventes, total_commission)
  values (p_bibliotheque_id, v_ventes - v_commission, v_fin, v_debut, v_fin, p_derniere_ligne,
          v_quantite, v_ventes, v_commission)
  returning id into v_id;

  -- Détail par livre et par prix, à partir des lignes de vente réelles
  -- (commission figée sur chaque ligne au moment de la vente)
  insert into public.details_reglements_bibliotheques_autres
    (reglement_id, livre_id, nom_livre, quantite, prix_unitaire, total_ventes, total_commission, part_bibliotheque)
  select v_id, d.livre_id, min(l.nom), sum(d.quantite), d.prix_unitaire,
         sum(d.montant_total), sum(d.montant_commission), sum(d.montant_proprietaire)
  from public.details_ventes_livres_autres d
  join public.livres_autres l on l.id = d.livre_id
  where d.bibliotheque_id = p_bibliotheque_id and d.id > v_depuis and d.id <= p_derniere_ligne
  group by d.livre_id, d.prix_unitaire;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5) Droits (même modèle que l'existant : écriture côté serveur seulement)
-- ---------------------------------------------------------------------------
alter table public.details_reglements_bibliotheques_autres enable row level security;
revoke all on public.details_reglements_bibliotheques_autres from anon, authenticated;
grant select on public.details_reglements_bibliotheques_autres to authenticated;
create policy "details_reglements_bibliotheques_autres_lecture"
  on public.details_reglements_bibliotheques_autres for select to authenticated using (true);

revoke execute on function public.regler_bibliotheque_autres(bigint, bigint, numeric)
  from public, anon, authenticated;
grant execute on function public.regler_bibliotheque_autres(bigint, bigint, numeric) to service_role;
