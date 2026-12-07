-- =====================================================================
-- DAR AL-TAYSIR — Espace 3 : Bibliothèques des autres (مكتبات الغير)
-- Livres confiés par d'autres bibliothèques, vendus pour leur compte.
-- =====================================================================

create table public.bibliotheques_autres (
  id                     bigint generated always as identity primary key,
  nom                    text not null,
  telephone              text,
  adresse                text,
  pourcentage_commission numeric(5, 2) not null, -- taux ACTUEL (les ventes figent le leur)
  created_at             timestamptz not null default now(),
  constraint bibliotheques_autres_nom_non_vide check (btrim(nom) <> ''),
  constraint bibliotheques_autres_commission_valide check (pourcentage_commission between 0 and 100)
);

create table public.livres_autres (
  id              bigint generated always as identity primary key,
  nom             text not null,
  categorie_id    bigint not null references public.categories (id) on delete restrict,
  type            public.type_livre not null,
  image_url       text,
  prix_vente      numeric(12, 2) not null,
  created_at      timestamptz not null default now(),
  bibliotheque_id bigint not null references public.bibliotheques_autres (id) on delete restrict,
  constraint livres_autres_nom_non_vide check (btrim(nom) <> ''),
  constraint livres_autres_prix_positif check (prix_vente >= 0),
  -- Cible des clés étrangères composites (livre, propriétaire) ci-dessous :
  -- garantit qu'une ligne de dépôt/vente pointe vers le bon propriétaire et
  -- empêche de changer le propriétaire d'un livre déjà déposé ou vendu.
  constraint livres_autres_id_bibliotheque_unique unique (id, bibliotheque_id)
);
create index livres_autres_bibliotheque_idx on public.livres_autres (bibliotheque_id);
create index livres_autres_categorie_idx on public.livres_autres (categorie_id);

-- Stock des livres confiés (nécessaire : chaque espace a son propre stock).
create table public.stocks_autres (
  livre_id   bigint primary key references public.livres_autres (id) on delete cascade,
  quantite   integer not null default 0,
  updated_at timestamptz not null default now(),
  constraint stocks_autres_quantite_positive check (quantite >= 0)
);

create table public.depots_autres (
  id              bigint generated always as identity primary key,
  bibliotheque_id bigint not null references public.bibliotheques_autres (id) on delete restrict,
  date_depot      timestamptz not null default now(),
  constraint depots_autres_id_bibliotheque_unique unique (id, bibliotheque_id)
);
create index depots_autres_bibliotheque_idx on public.depots_autres (bibliotheque_id);
create index depots_autres_date_idx on public.depots_autres (date_depot);

create table public.details_depots_autres (
  id              bigint generated always as identity primary key,
  depot_id        bigint not null,
  bibliotheque_id bigint not null, -- rempli automatiquement depuis le dépôt
  livre_id        bigint not null,
  quantite        integer not null,
  constraint details_depots_autres_quantite_positive check (quantite > 0),
  constraint details_depots_autres_livre_unique unique (depot_id, livre_id),
  constraint details_depots_autres_depot_fk foreign key (depot_id, bibliotheque_id)
    references public.depots_autres (id, bibliotheque_id) on delete restrict,
  -- Le livre déposé doit appartenir à la bibliothèque qui fait le dépôt.
  constraint details_depots_autres_livre_fk foreign key (livre_id, bibliotheque_id)
    references public.livres_autres (id, bibliotheque_id) on delete restrict
);
create index details_depots_autres_livre_idx on public.details_depots_autres (livre_id, bibliotheque_id);

-- Une vente peut regrouper des livres de plusieurs bibliothèques :
-- le propriétaire est porté par chaque ligne.
create table public.ventes_livres_autres (
  id         bigint generated always as identity primary key,
  date_vente timestamptz not null default now()
);
create index ventes_livres_autres_date_idx on public.ventes_livres_autres (date_vente);

create table public.details_ventes_livres_autres (
  id                     bigint generated always as identity primary key,
  vente_id               bigint not null references public.ventes_livres_autres (id) on delete restrict,
  livre_id               bigint not null,
  bibliotheque_id        bigint not null,          -- propriétaire, figé à la vente
  quantite               integer not null,
  prix_unitaire          numeric(12, 2) not null,  -- prix réellement appliqué
  pourcentage_commission numeric(5, 2) not null,   -- taux figé au moment de la vente
  montant_total          numeric(12, 2) generated always as (quantite * prix_unitaire) stored,
  montant_commission     numeric(12, 2) generated always as
    (round(quantite * prix_unitaire * pourcentage_commission / 100, 2)) stored,
  montant_proprietaire   numeric(12, 2) generated always as
    (quantite * prix_unitaire - round(quantite * prix_unitaire * pourcentage_commission / 100, 2)) stored,
  constraint details_ventes_livres_autres_quantite_positive check (quantite > 0),
  constraint details_ventes_livres_autres_prix_positif check (prix_unitaire >= 0),
  constraint details_ventes_livres_autres_commission_valide check (pourcentage_commission between 0 and 100),
  constraint details_ventes_livres_autres_livre_unique unique (vente_id, livre_id),
  constraint details_ventes_livres_autres_livre_fk foreign key (livre_id, bibliotheque_id)
    references public.livres_autres (id, bibliotheque_id) on delete restrict
);
create index details_ventes_livres_autres_livre_idx on public.details_ventes_livres_autres (livre_id, bibliotheque_id);
create index details_ventes_livres_autres_bibliotheque_idx on public.details_ventes_livres_autres (bibliotheque_id);

create table public.reglements_bibliotheques_autres (
  id              bigint generated always as identity primary key,
  bibliotheque_id bigint not null references public.bibliotheques_autres (id) on delete restrict,
  montant         numeric(12, 2) not null,
  date_reglement  timestamptz not null default now(),
  constraint reglements_bibliotheques_autres_montant_positif check (montant > 0)
);
create index reglements_bibliotheques_autres_bibliotheque_idx
  on public.reglements_bibliotheques_autres (bibliotheque_id, date_reglement);

-- ---------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------

create function public.creer_stock_livre_autres()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.stocks_autres (livre_id) values (new.id);
  return new;
end;
$$;

create trigger livres_autres_creer_stock
  after insert on public.livres_autres
  for each row execute function public.creer_stock_livre_autres();

-- Le propriétaire d'une ligne de dépôt est celui du dépôt.
create function public.preparer_detail_depot_autres()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select d.bibliotheque_id into new.bibliotheque_id
  from public.depots_autres d where d.id = new.depot_id;
  if not found then
    raise exception 'Dépôt % introuvable', new.depot_id using errcode = 'foreign_key_violation';
  end if;
  return new;
end;
$$;

create trigger details_depots_autres_preparer
  before insert on public.details_depots_autres
  for each row execute function public.preparer_detail_depot_autres();

-- Fige le propriétaire et le taux de commission en vigueur au moment de
-- la vente ; prix par défaut = prix actuel du livre.
create function public.preparer_detail_vente_autres()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_prix         numeric(12, 2);
  v_bibliotheque bigint;
  v_commission   numeric(5, 2);
begin
  select l.prix_vente, l.bibliotheque_id, b.pourcentage_commission
    into v_prix, v_bibliotheque, v_commission
  from public.livres_autres l
  join public.bibliotheques_autres b on b.id = l.bibliotheque_id
  where l.id = new.livre_id;

  if not found then
    raise exception 'Livre % introuvable dans l''espace des bibliothèques des autres', new.livre_id
      using errcode = 'foreign_key_violation';
  end if;

  new.bibliotheque_id        := v_bibliotheque;
  new.pourcentage_commission := v_commission; -- toujours le taux courant, jamais une valeur fournie
  new.prix_unitaire          := coalesce(new.prix_unitaire, v_prix);
  return new;
end;
$$;

create trigger details_ventes_livres_autres_preparer
  before insert on public.details_ventes_livres_autres
  for each row execute function public.preparer_detail_vente_autres();

create trigger details_depots_autres_definitif
  before update or delete on public.details_depots_autres
  for each row execute function public.interdire_modification();

create trigger details_ventes_livres_autres_definitif
  before update or delete on public.details_ventes_livres_autres
  for each row execute function public.interdire_modification();
