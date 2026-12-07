-- =====================================================================
-- DAR AL-TAYSIR — Système commun : mouvements d'entrée et de sortie
--
-- Principe : mouvements_stock est la SEULE source de modification des
-- tables stocks_*. Chaque ligne d'achat, de vente ou de dépôt génère
-- automatiquement son mouvement ; un trigger applique ensuite ce
-- mouvement au stock de l'espace concerné, et à lui seul.
--
-- Intégrité livre <-> espace : les livres vivent dans trois tables
-- différentes (les identifiants peuvent donc se répéter d'un espace à
-- l'autre). Chaque mouvement porte :
--   * systeme + livre_id   : la référence « métier » demandée ;
--   * une vraie clé étrangère par espace (livre_entrepot_id,
--     livre_librairie_id, livre_autre_id), remplie automatiquement ;
--   * une contrainte CHECK garantissant que seule la clé étrangère
--     correspondant au systeme est renseignée et qu'elle vaut livre_id.
-- Un mouvement ne peut donc jamais pointer vers un livre inexistant ni
-- vers un livre d'un autre espace.
-- =====================================================================

create table public.mouvements_stock (
  id                 bigint generated always as identity primary key,
  systeme            public.systeme_stock not null,
  livre_id           bigint not null,
  type_mouvement     public.type_mouvement not null,
  quantite           integer not null,
  date_mouvement     timestamptz not null default now(),
  livre_entrepot_id  bigint references public.livres_entrepot (id) on delete restrict,
  livre_librairie_id bigint references public.livres_librairie (id) on delete restrict,
  livre_autre_id     bigint references public.livres_autres (id) on delete restrict,
  constraint mouvements_stock_livre_du_bon_espace check (
       (systeme = 'entrepot'  and livre_entrepot_id  = livre_id and livre_librairie_id is null and livre_autre_id is null)
    or (systeme = 'librairie' and livre_librairie_id = livre_id and livre_entrepot_id  is null and livre_autre_id is null)
    or (systeme = 'autres'    and livre_autre_id     = livre_id and livre_entrepot_id  is null and livre_librairie_id is null)
  ),
  constraint mouvements_stock_quantite_valide check (
       (type_mouvement in ('entree', 'sortie') and quantite > 0)
    or (type_mouvement = 'ajustement' and quantite <> 0)
  )
);

create index mouvements_stock_systeme_livre_date_idx on public.mouvements_stock (systeme, livre_id, date_mouvement);
create index mouvements_stock_date_idx on public.mouvements_stock (date_mouvement);
create index mouvements_stock_livre_entrepot_idx  on public.mouvements_stock (livre_entrepot_id)  where livre_entrepot_id  is not null;
create index mouvements_stock_livre_librairie_idx on public.mouvements_stock (livre_librairie_id) where livre_librairie_id is not null;
create index mouvements_stock_livre_autre_idx     on public.mouvements_stock (livre_autre_id)     where livre_autre_id     is not null;

-- 1) Remplit la clé étrangère de l'espace à partir de (systeme, livre_id).
create function public.router_mouvement_stock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.livre_id := coalesce(new.livre_id, new.livre_entrepot_id, new.livre_librairie_id, new.livre_autre_id);
  new.livre_entrepot_id  := case when new.systeme = 'entrepot'  then new.livre_id end;
  new.livre_librairie_id := case when new.systeme = 'librairie' then new.livre_id end;
  new.livre_autre_id     := case when new.systeme = 'autres'    then new.livre_id end;
  return new;
end;
$$;

create trigger mouvements_stock_router
  before insert on public.mouvements_stock
  for each row execute function public.router_mouvement_stock();

-- 2) Applique le mouvement au stock de SON espace uniquement.
--    Refuse tout mouvement qui rendrait le stock négatif.
create function public.appliquer_mouvement_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_delta integer;
begin
  v_delta := case when new.type_mouvement = 'sortie' then -new.quantite else new.quantite end;

  if new.systeme = 'entrepot' then
    update public.stocks_entrepot
       set quantite = quantite + v_delta, updated_at = now()
     where livre_id = new.livre_entrepot_id and quantite + v_delta >= 0;
  elsif new.systeme = 'librairie' then
    update public.stocks_librairie
       set quantite = quantite + v_delta, updated_at = now()
     where livre_id = new.livre_librairie_id and quantite + v_delta >= 0;
  else
    update public.stocks_autres
       set quantite = quantite + v_delta, updated_at = now()
     where livre_id = new.livre_autre_id and quantite + v_delta >= 0;
  end if;

  if not found then
    raise exception 'Stock insuffisant (espace %, livre %) : mouvement de % refusé', new.systeme, new.livre_id, v_delta
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

create trigger mouvements_stock_appliquer
  after insert on public.mouvements_stock
  for each row execute function public.appliquer_mouvement_stock();

-- 3) Historique définitif.
create trigger mouvements_stock_definitif
  before update or delete on public.mouvements_stock
  for each row execute function public.interdire_modification();

-- ---------------------------------------------------------------------
-- Génération automatique des mouvements depuis les opérations.
-- (SECURITY DEFINER : les utilisateurs ne peuvent insérer eux-mêmes que
--  des ajustements ; les entrées/sorties viennent des opérations.)
-- ---------------------------------------------------------------------

create function public.mouvement_achat_entrepot()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite, date_mouvement)
  values ('entrepot', new.livre_id, 'entree', new.quantite,
          coalesce((select a.date_achat from public.achats_entrepot a where a.id = new.achat_id), now()));
  return null;
end;
$$;
create trigger details_achats_entrepot_mouvement
  after insert on public.details_achats_entrepot
  for each row execute function public.mouvement_achat_entrepot();

create function public.mouvement_vente_entrepot()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite, date_mouvement)
  values ('entrepot', new.livre_id, 'sortie', new.quantite,
          coalesce((select v.date_vente from public.ventes_entrepot v where v.id = new.vente_id), now()));
  return null;
end;
$$;
create trigger details_ventes_entrepot_mouvement
  after insert on public.details_ventes_entrepot
  for each row execute function public.mouvement_vente_entrepot();

create function public.mouvement_achat_librairie()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite, date_mouvement)
  values ('librairie', new.livre_id, 'entree', new.quantite,
          coalesce((select a.date_achat from public.achats_librairie a where a.id = new.achat_id), now()));
  return null;
end;
$$;
create trigger details_achats_librairie_mouvement
  after insert on public.details_achats_librairie
  for each row execute function public.mouvement_achat_librairie();

create function public.mouvement_vente_librairie()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite, date_mouvement)
  values ('librairie', new.livre_id, 'sortie', new.quantite,
          coalesce((select v.date_vente from public.ventes_librairie v where v.id = new.vente_id), now()));
  return null;
end;
$$;
create trigger details_ventes_librairie_mouvement
  after insert on public.details_ventes_librairie
  for each row execute function public.mouvement_vente_librairie();

create function public.mouvement_depot_autres()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite, date_mouvement)
  values ('autres', new.livre_id, 'entree', new.quantite,
          coalesce((select d.date_depot from public.depots_autres d where d.id = new.depot_id), now()));
  return null;
end;
$$;
create trigger details_depots_autres_mouvement
  after insert on public.details_depots_autres
  for each row execute function public.mouvement_depot_autres();

create function public.mouvement_vente_autres()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite, date_mouvement)
  values ('autres', new.livre_id, 'sortie', new.quantite,
          coalesce((select v.date_vente from public.ventes_livres_autres v where v.id = new.vente_id), now()));
  return null;
end;
$$;
create trigger details_ventes_livres_autres_mouvement
  after insert on public.details_ventes_livres_autres
  for each row execute function public.mouvement_vente_autres();
