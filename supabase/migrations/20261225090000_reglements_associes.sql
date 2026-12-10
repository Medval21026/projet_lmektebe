-- =====================================================================
-- DAR AL-TAYSIR — Bibliothèques associées : règlement des livres vendus
--
-- Demande de l'utilisateur (2026-12-10) : « Faire le règlement » dans l'espace
-- d'une bibliothèque associée. L'utilisateur saisit, pour chaque livre de la
-- bibliothèque, la quantité réellement vendue. Le règlement :
--   * calcule le total des ventes (somme prix unitaire × quantité vendue), la
--     commission de DAR AL-TAYSIR (total × pourcentage de la fiche / 100) et le
--     montant revenant à la bibliothèque (total − commission) ;
--   * diminue le stock des livres de CETTE bibliothèque uniquement ;
--   * enregistre DÉFINITIVEMENT le règlement et une ligne de sortie par livre
--     (prix, pourcentage, quantités et stocks figés au moment du règlement :
--     les anciens PDF restent identiques si un prix ou la commission change).
--
-- Indépendance : le règlement est distinct d'un transfert. L'Entrepôt, Ma
-- librairie et les Bibliothèques partenaires ne sont ni lus ni modifiés ; aucun
-- prix n'est modifié nulle part.
--
-- Atomicité : la fonction regler_bibliotheque_associee fait tout en UNE
-- transaction ; une seule erreur (stock insuffisant, prix ou commission
-- changés entre-temps, livre inconnu…) annule l'ensemble.
--
-- Migration ADDITIVE : aucune table, colonne, fonction ni donnée existante
-- n'est modifiée ou supprimée (seul le commentaire de la colonne
-- pourcentage_commission est mis à jour : la commission sert désormais au
-- calcul du règlement).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Règlement : en-tête avec les valeurs appliquées
-- ---------------------------------------------------------------------
create table public.reglements_associes (
  id                     bigint generated always as identity primary key,
  bibliotheque_id        bigint not null references public.bibliotheques_associees (id) on delete restrict,
  date_reglement         timestamptz not null default now(),
  pourcentage_commission numeric(5, 2) not null,    -- pourcentage appliqué (copie de la fiche à ce moment)
  quantite_vendue        integer not null,
  total_ventes           numeric(12, 2) not null,
  total_commission       numeric(12, 2) not null,   -- commission de DAR AL-TAYSIR
  montant_bibliotheque   numeric(12, 2) not null,   -- montant revenant à la bibliothèque
  constraint reglements_associes_commission_valide check (pourcentage_commission between 0 and 100),
  constraint reglements_associes_quantite_positive check (quantite_vendue > 0),
  constraint reglements_associes_montants_positifs check (total_ventes >= 0 and total_commission >= 0 and montant_bibliotheque >= 0),
  constraint reglements_associes_montants_coherents check (montant_bibliotheque = total_ventes - total_commission),
  constraint reglements_associes_id_bibliotheque_unique unique (id, bibliotheque_id)
);
create index reglements_associes_bibliotheque_date_idx on public.reglements_associes (bibliotheque_id, date_reglement);

comment on table public.reglements_associes is
  'Règlements des livres vendus par une bibliothèque associée (définitifs, valeurs figées)';

-- ---------------------------------------------------------------------
-- 2) Détail par livre = mouvement de sortie du livre dans la bibliothèque
-- ---------------------------------------------------------------------
create table public.details_reglements_associes (
  id               bigint generated always as identity primary key,
  reglement_id     bigint not null,
  bibliotheque_id  bigint not null,
  livre_associe_id bigint not null,
  nom_livre        text not null,              -- titre au moment du règlement
  type_livre       public.type_livre not null, -- taille (petit, moyen, grand) au moment du règlement
  quantite         integer not null,           -- quantité vendue (sortie du stock)
  prix_unitaire    numeric(12, 2) not null,    -- prix de la bibliothèque au moment du règlement
  total            numeric(12, 2) not null,    -- prix unitaire × quantité
  stock_avant      integer not null,
  stock_apres      integer not null,
  constraint details_reglements_associes_quantite_positive check (quantite > 0),
  constraint details_reglements_associes_prix_positif check (prix_unitaire >= 0),
  constraint details_reglements_associes_total_coherent check (total = round(prix_unitaire * quantite, 2)),
  constraint details_reglements_associes_stock_coherent check (stock_apres >= 0 and stock_apres = stock_avant - quantite),
  constraint details_reglements_associes_livre_unique unique (reglement_id, livre_associe_id),
  constraint details_reglements_associes_reglement_fk foreign key (reglement_id, bibliotheque_id)
    references public.reglements_associes (id, bibliotheque_id) on delete restrict,
  constraint details_reglements_associes_livre_fk foreign key (livre_associe_id, bibliotheque_id)
    references public.livres_associes (id, bibliotheque_id) on delete restrict
);
create index details_reglements_associes_reglement_idx on public.details_reglements_associes (reglement_id);
create index details_reglements_associes_livre_idx on public.details_reglements_associes (livre_associe_id, bibliotheque_id);

comment on table public.details_reglements_associes is
  'Détail figé de chaque règlement (un livre par ligne) : sortie du stock de la bibliothèque associée';

-- Historique définitif : ni modification ni suppression
create trigger reglements_associes_definitif
  before update or delete on public.reglements_associes
  for each row execute function public.interdire_modification();

create trigger details_reglements_associes_definitif
  before update or delete on public.details_reglements_associes
  for each row execute function public.interdire_modification();

comment on column public.bibliotheques_associees.pourcentage_commission is
  'Taux de commission (%) de DAR AL-TAYSIR : appliqué (et copié) à chaque règlement';

-- ---------------------------------------------------------------------
-- 3) Faire le règlement (une seule transaction, tout ou rien)
--    p_lignes     : [{"livre_id": 12, "quantite": 3, "prix_unitaire": 250}, ...]
--                   livre_id = fiche du livre dans la bibliothèque (livres_associes) ;
--                   seules les quantités vendues (>= 1) sont envoyées ;
--                   prix_unitaire = prix affiché lors de la saisie.
--    p_commission : pourcentage affiché lors de la saisie.
--    Si un prix ou la commission a changé entre-temps, rien n'est enregistré
--    (DT031 / DT032) : la saisie doit être relue.
-- ---------------------------------------------------------------------
create function public.regler_bibliotheque_associee(p_bibliotheque_id bigint, p_lignes jsonb, p_commission numeric)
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
  values (p_bibliotheque_id, v_pct, v_qte_totale, v_total, round(v_total * v_pct / 100, 2), v_total - round(v_total * v_pct / 100, 2))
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

-- ---------------------------------------------------------------------
-- 4) RLS et privilèges (même modèle que les règlements des Bibliothèques
--    partenaires) : lecture pour les utilisateurs connectés ; écriture
--    uniquement par la fonction, appelée par le serveur de l'application.
-- ---------------------------------------------------------------------
alter table public.reglements_associes         enable row level security;
alter table public.details_reglements_associes enable row level security;

revoke all on public.reglements_associes, public.details_reglements_associes from anon, authenticated;
grant select on public.reglements_associes, public.details_reglements_associes to authenticated;

create policy "reglements_associes_lecture" on public.reglements_associes for select to authenticated using (true);
create policy "details_reglements_associes_lecture" on public.details_reglements_associes for select to authenticated using (true);

revoke execute on function public.regler_bibliotheque_associee(bigint, jsonb, numeric) from public, anon, authenticated;
grant execute on function public.regler_bibliotheque_associee(bigint, jsonb, numeric) to service_role;
