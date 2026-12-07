-- =====================================================================
-- DAR AL-TAYSIR — Espace 2 : Ma librairie (مكتبتي)
-- Livres, stock, achats et ventes propres à ma librairie.
-- Aucune table de cet espace ne référence un autre espace.
-- =====================================================================

create table public.livres_librairie (
  id           bigint generated always as identity primary key,
  nom          text not null,
  categorie_id bigint not null references public.categories (id) on delete restrict,
  type         public.type_livre not null,
  image_url    text,
  prix_vente   numeric(12, 2) not null,
  created_at   timestamptz not null default now(),
  constraint livres_librairie_nom_non_vide check (btrim(nom) <> ''),
  constraint livres_librairie_prix_positif check (prix_vente >= 0)
);
create index livres_librairie_categorie_idx on public.livres_librairie (categorie_id);

-- Stock courant : une ligne par livre, créée automatiquement à 0.
-- Modifiée UNIQUEMENT par le trigger de mouvements_stock.
create table public.stocks_librairie (
  livre_id   bigint primary key references public.livres_librairie (id) on delete cascade,
  quantite   integer not null default 0,
  updated_at timestamptz not null default now(),
  constraint stocks_librairie_quantite_positive check (quantite >= 0)
);

create table public.achats_librairie (
  id         bigint generated always as identity primary key,
  date_achat timestamptz not null default now()
);
create index achats_librairie_date_idx on public.achats_librairie (date_achat);

create table public.details_achats_librairie (
  id                  bigint generated always as identity primary key,
  achat_id            bigint not null references public.achats_librairie (id) on delete restrict,
  livre_id            bigint not null references public.livres_librairie (id) on delete restrict,
  quantite            integer not null,
  prix_achat_unitaire numeric(12, 2) not null,
  constraint details_achats_librairie_quantite_positive check (quantite > 0),
  constraint details_achats_librairie_prix_positif check (prix_achat_unitaire >= 0),
  constraint details_achats_librairie_livre_unique unique (achat_id, livre_id)
);
create index details_achats_librairie_livre_idx on public.details_achats_librairie (livre_id);

create table public.ventes_librairie (
  id         bigint generated always as identity primary key,
  date_vente timestamptz not null default now()
);
create index ventes_librairie_date_idx on public.ventes_librairie (date_vente);

create table public.details_ventes_librairie (
  id            bigint generated always as identity primary key,
  vente_id      bigint not null references public.ventes_librairie (id) on delete restrict,
  livre_id      bigint not null references public.livres_librairie (id) on delete restrict,
  quantite      integer not null,
  prix_unitaire numeric(12, 2) not null, -- prix réellement appliqué
  constraint details_ventes_librairie_quantite_positive check (quantite > 0),
  constraint details_ventes_librairie_prix_positif check (prix_unitaire >= 0),
  constraint details_ventes_librairie_livre_unique unique (vente_id, livre_id)
);
create index details_ventes_librairie_livre_idx on public.details_ventes_librairie (livre_id);

-- Création automatique de la ligne de stock (0) pour chaque nouveau livre.
create function public.creer_stock_livre_librairie()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.stocks_librairie (livre_id) values (new.id);
  return new;
end;
$$;

create trigger livres_librairie_creer_stock
  after insert on public.livres_librairie
  for each row execute function public.creer_stock_livre_librairie();

-- Prix de vente par défaut = prix actuel du livre (si non fourni).
create function public.preparer_detail_vente_librairie()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_prix numeric(12, 2);
begin
  select l.prix_vente into v_prix from public.livres_librairie l where l.id = new.livre_id;
  if not found then
    raise exception 'Livre % introuvable dans la librairie', new.livre_id using errcode = 'foreign_key_violation';
  end if;
  new.prix_unitaire := coalesce(new.prix_unitaire, v_prix);
  return new;
end;
$$;

create trigger details_ventes_librairie_preparer
  before insert on public.details_ventes_librairie
  for each row execute function public.preparer_detail_vente_librairie();

-- Lignes d'opérations définitives.
create trigger details_achats_librairie_definitif
  before update or delete on public.details_achats_librairie
  for each row execute function public.interdire_modification();

create trigger details_ventes_librairie_definitif
  before update or delete on public.details_ventes_librairie
  for each row execute function public.interdire_modification();
