-- =====================================================================
-- DAR AL-TAYSIR — Espace 4 : Bibliothèques associées (المكتبات المرتبطة)
--
-- Demande de l'utilisateur (2026-12-09) : des bibliothèques auxquelles DAR
-- AL-TAYSIR CONFIE des livres de son Entrepôt. Chaque bibliothèque a sa fiche
-- (nom, téléphone, commission en %, date de création), son catalogue, son
-- stock, ses prix et son historique de transferts.
--
-- Ce que cet espace ne contient PAS (volontairement) : ventes, règlements,
-- paiements, calcul de commission, chiffre d'affaires, statistiques. La
-- commission est une simple information de la fiche.
--
-- Indépendance des systèmes :
--   * tables propres (*_associe(e)s) ; Ma librairie et les Bibliothèques
--     partenaires (*_autres) ne sont ni lues ni modifiées ;
--   * le SEUL lien avec l'Entrepôt est le transfert : chaque ligne de transfert
--     crée un mouvement « sortie » de l'Entrepôt dans mouvements_stock (système
--     existant : le stock de l'Entrepôt ne peut jamais devenir négatif) ; aucune
--     vente n'est créée, donc aucun chiffre d'affaires ni commission ;
--   * le titre, le type et la couverture d'un livre confié sont ceux de sa
--     fiche de l'Entrepôt (même livre) ; le PRIX et la QUANTITÉ sont propres à
--     chaque bibliothèque : changer un prix ici ne modifie ni l'Entrepôt ni une
--     autre bibliothèque ;
--   * l'historique des transferts a ses propres tables, distinctes des ventes
--     et des mouvements.
--
-- Transfert atomique : la fonction transferer_livres_associes fait tout en UNE
-- transaction (en-tête, lignes, sortie de l'Entrepôt, fiche du livre dans la
-- bibliothèque, stock) ; une seule erreur (stock insuffisant, livre inconnu…)
-- annule l'ensemble.
--
-- Migration ADDITIVE : aucune table, colonne, fonction ni donnée existante
-- n'est modifiée ou supprimée.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Fiche d'une bibliothèque associée
-- ---------------------------------------------------------------------
create table public.bibliotheques_associees (
  id                     bigint generated always as identity primary key,
  nom                    text not null,
  telephone              text,
  -- Information administrative uniquement : aucun calcul ne l'utilise
  pourcentage_commission numeric(5, 2) not null,
  date_creation          date not null default current_date,
  created_at             timestamptz not null default now(),
  constraint bibliotheques_associees_nom_valide check (btrim(nom) <> '' and char_length(nom) <= 120),
  constraint bibliotheques_associees_telephone_valide check (telephone is null or (btrim(telephone) <> '' and char_length(telephone) <= 30)),
  constraint bibliotheques_associees_commission_valide check (pourcentage_commission between 0 and 100)
);
comment on table public.bibliotheques_associees is
  'Bibliothèques associées : reçoivent des livres de l''Entrepôt par transfert ; aucune vente ni règlement';
comment on column public.bibliotheques_associees.pourcentage_commission is
  'Taux de commission (%) : information administrative, jamais utilisée dans un calcul';

-- ---------------------------------------------------------------------
-- 2) Catalogue : un livre de l'Entrepôt confié à UNE bibliothèque
--    (une seule fiche par couple bibliothèque / livre : pas de doublon)
-- ---------------------------------------------------------------------
create table public.livres_associes (
  id                bigint generated always as identity primary key,
  bibliotheque_id   bigint not null references public.bibliotheques_associees (id) on delete restrict,
  livre_entrepot_id bigint not null references public.livres_entrepot (id) on delete restrict,
  -- Prix de vente propre à CETTE bibliothèque (indépendant de l'Entrepôt)
  prix_vente        numeric(12, 2) not null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint livres_associes_prix_positif check (prix_vente >= 0),
  constraint livres_associes_livre_unique unique (bibliotheque_id, livre_entrepot_id),
  -- Cible des clés composites : une ligne de transfert pointe toujours vers un
  -- livre de SA bibliothèque
  constraint livres_associes_id_bibliotheque_unique unique (id, bibliotheque_id)
);
create index livres_associes_livre_entrepot_idx on public.livres_associes (livre_entrepot_id);

-- Stock de chaque livre confié ; modifié UNIQUEMENT par le trigger des transferts.
create table public.stocks_associes (
  livre_id   bigint primary key references public.livres_associes (id) on delete cascade,
  quantite   integer not null default 0,
  updated_at timestamptz not null default now(),
  constraint stocks_associes_quantite_positive check (quantite >= 0)
);

-- ---------------------------------------------------------------------
-- 3) Historique des transferts (Entrepôt -> une bibliothèque)
-- ---------------------------------------------------------------------
create table public.transferts_associes (
  id              bigint generated always as identity primary key,
  bibliotheque_id bigint not null references public.bibliotheques_associees (id) on delete restrict,
  date_transfert  timestamptz not null default now(),
  constraint transferts_associes_id_bibliotheque_unique unique (id, bibliotheque_id)
);
create index transferts_associes_bibliotheque_date_idx on public.transferts_associes (bibliotheque_id, date_transfert);
create index transferts_associes_date_idx on public.transferts_associes (date_transfert);

create table public.details_transferts_associes (
  id                   bigint generated always as identity primary key,
  transfert_id         bigint not null,
  bibliotheque_id      bigint not null,           -- rempli depuis le transfert
  livre_entrepot_id    bigint not null references public.livres_entrepot (id) on delete restrict,
  livre_associe_id     bigint not null,           -- fiche du livre dans la bibliothèque (créée ou retrouvée)
  quantite             integer not null,
  prix_vente           numeric(12, 2) not null,   -- prix enregistré dans la bibliothèque à ce transfert
  stock_entrepot_apres integer not null,          -- stock de l'Entrepôt juste après ce transfert
  constraint details_transferts_associes_quantite_positive check (quantite > 0),
  constraint details_transferts_associes_prix_positif check (prix_vente >= 0),
  constraint details_transferts_associes_stock_positif check (stock_entrepot_apres >= 0),
  constraint details_transferts_associes_livre_unique unique (transfert_id, livre_entrepot_id),
  constraint details_transferts_associes_transfert_fk foreign key (transfert_id, bibliotheque_id)
    references public.transferts_associes (id, bibliotheque_id) on delete restrict,
  constraint details_transferts_associes_livre_fk foreign key (livre_associe_id, bibliotheque_id)
    references public.livres_associes (id, bibliotheque_id) on delete restrict
);
create index details_transferts_associes_livre_idx on public.details_transferts_associes (livre_associe_id, bibliotheque_id);
create index details_transferts_associes_livre_entrepot_idx on public.details_transferts_associes (livre_entrepot_id);

-- ---------------------------------------------------------------------
-- 4) Triggers
-- ---------------------------------------------------------------------

-- Ligne de stock (0) créée avec chaque fiche de livre.
create function public.creer_stock_livre_associe()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.stocks_associes (livre_id) values (new.id);
  return new;
end;
$$;

create trigger livres_associes_creer_stock
  after insert on public.livres_associes
  for each row execute function public.creer_stock_livre_associe();

-- La bibliothèque et le livre d'une fiche ne changent jamais (seul le prix se modifie).
create function public.proteger_livre_associe()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.bibliotheque_id is distinct from old.bibliotheque_id
     or new.livre_entrepot_id is distinct from old.livre_entrepot_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Seul le prix d''un livre d''une bibliothèque associée peut être modifié'
      using errcode = 'check_violation';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger livres_associes_protection
  before update on public.livres_associes
  for each row execute function public.proteger_livre_associe();

-- Application d'une ligne de transfert (dans la transaction de l'insertion) :
--   1) sortie de l'Entrepôt par le système de mouvements existant
--      (stock insuffisant -> exception -> tout le transfert est annulé) ;
--   2) fiche du livre dans la bibliothèque : créée au premier transfert, sinon
--      retrouvée (jamais de doublon) ; son prix devient celui de la ligne ;
--      sans prix fourni : prix actuel de la bibliothèque, sinon prix de l'Entrepôt ;
--   3) stock de la bibliothèque augmenté de la même quantité.
create function public.appliquer_transfert_associe()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_date timestamptz;
begin
  select t.bibliotheque_id, t.date_transfert into new.bibliotheque_id, v_date
  from public.transferts_associes t where t.id = new.transfert_id;
  if not found then
    raise exception 'Transfert % introuvable', new.transfert_id using errcode = 'foreign_key_violation';
  end if;
  if new.quantite is null or new.quantite <= 0 then
    raise exception 'Quantité de transfert invalide : %', new.quantite using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.livres_entrepot l where l.id = new.livre_entrepot_id) then
    raise exception 'Livre % introuvable dans l''entrepôt', new.livre_entrepot_id using errcode = 'foreign_key_violation';
  end if;

  -- 1) Entrepôt
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite, date_mouvement)
  values ('entrepot', new.livre_entrepot_id, 'sortie', new.quantite, v_date);
  select s.quantite into new.stock_entrepot_apres from public.stocks_entrepot s where s.livre_id = new.livre_entrepot_id;

  -- 2) Fiche dans la bibliothèque
  new.prix_vente := coalesce(
    new.prix_vente,
    (select a.prix_vente from public.livres_associes a where a.bibliotheque_id = new.bibliotheque_id and a.livre_entrepot_id = new.livre_entrepot_id),
    (select l.prix_vente from public.livres_entrepot l where l.id = new.livre_entrepot_id));
  insert into public.livres_associes as a (bibliotheque_id, livre_entrepot_id, prix_vente)
  values (new.bibliotheque_id, new.livre_entrepot_id, new.prix_vente)
  on conflict (bibliotheque_id, livre_entrepot_id) do update set prix_vente = excluded.prix_vente
  returning a.id into new.livre_associe_id;

  -- 3) Stock de la bibliothèque
  update public.stocks_associes
     set quantite = quantite + new.quantite, updated_at = now()
   where livre_id = new.livre_associe_id;
  return new;
end;
$$;

create trigger details_transferts_associes_appliquer
  before insert on public.details_transferts_associes
  for each row execute function public.appliquer_transfert_associe();

-- Historique définitif (les transferts ne se modifient ni ne se suppriment).
create trigger transferts_associes_definitif
  before update or delete on public.transferts_associes
  for each row execute function public.interdire_modification();

create trigger details_transferts_associes_definitif
  before update or delete on public.details_transferts_associes
  for each row execute function public.interdire_modification();

-- ---------------------------------------------------------------------
-- 5) Transfert de plusieurs livres en UNE transaction (tout ou rien)
--    p_lignes : [{"livre_id": 12, "quantite": 20, "prix_vente": 250}, ...]
--    livre_id = identifiant du livre de l'ENTREPÔT ; prix_vente facultatif.
-- ---------------------------------------------------------------------
create function public.transferer_livres_associes(p_bibliotheque_id bigint, p_lignes jsonb)
returns table (transfert_id bigint, date_transfert timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  l       jsonb;
  v_id    bigint;
  v_date  timestamptz;
begin
  perform public.verifier_lignes(p_lignes);
  if not exists (select 1 from public.bibliotheques_associees b where b.id = p_bibliotheque_id) then
    raise exception 'Bibliothèque associée % introuvable', p_bibliotheque_id using errcode = 'foreign_key_violation';
  end if;
  for l in select * from jsonb_array_elements(p_lignes) loop
    if coalesce(jsonb_typeof(l -> 'livre_id'), '') <> 'number' or coalesce(jsonb_typeof(l -> 'quantite'), '') <> 'number'
       or (l ->> 'quantite')::numeric <> trunc((l ->> 'quantite')::numeric)
       or (l ->> 'quantite')::numeric < 1 or (l ->> 'quantite')::numeric > 1000000
       or coalesce(jsonb_typeof(l -> 'prix_vente'), 'null') not in ('null', 'number')
       or (l ->> 'prix_vente')::numeric < 0 or (l ->> 'prix_vente')::numeric > 9999999999 then
      raise exception 'Ligne de transfert invalide : %', l using errcode = 'invalid_parameter_value';
    end if;
  end loop;
  if (select count(distinct x ->> 'livre_id') from jsonb_array_elements(p_lignes) x) <> jsonb_array_length(p_lignes) then
    raise exception 'Un livre ne peut apparaître qu''une fois dans le transfert' using errcode = 'unique_violation';
  end if;

  insert into public.transferts_associes (bibliotheque_id) values (p_bibliotheque_id)
  returning transferts_associes.id, transferts_associes.date_transfert into v_id, v_date;
  insert into public.details_transferts_associes (transfert_id, livre_entrepot_id, quantite, prix_vente)
  select v_id, (x ->> 'livre_id')::bigint, (x ->> 'quantite')::integer, (x ->> 'prix_vente')::numeric
  from jsonb_array_elements(p_lignes) x;

  transfert_id := v_id;
  date_transfert := v_date;
  return next;
end;
$$;

-- ---------------------------------------------------------------------
-- 6) RLS et privilèges (même modèle que les autres espaces)
--    Seuls les utilisateurs connectés (authenticated) ; anon : rien.
--    Fiches : lecture, création, modification (jamais de suppression).
--    Catalogue : lecture + modification du PRIX seulement.
--    Stock : lecture seule (trigger). Transferts : lecture + création.
--    service_role (serveur de l'application) contourne la RLS.
-- ---------------------------------------------------------------------
alter table public.bibliotheques_associees     enable row level security;
alter table public.livres_associes             enable row level security;
alter table public.stocks_associes             enable row level security;
alter table public.transferts_associes         enable row level security;
alter table public.details_transferts_associes enable row level security;

revoke all on public.bibliotheques_associees, public.livres_associes, public.stocks_associes,
  public.transferts_associes, public.details_transferts_associes from anon, authenticated;

grant select, insert on public.bibliotheques_associees to authenticated;
grant update (nom, telephone, pourcentage_commission, date_creation) on public.bibliotheques_associees to authenticated;
grant select on public.livres_associes to authenticated;
grant update (prix_vente) on public.livres_associes to authenticated;
grant select on public.stocks_associes to authenticated;
grant select, insert on public.transferts_associes, public.details_transferts_associes to authenticated;

create policy "bibliotheques_associees_lecture" on public.bibliotheques_associees for select to authenticated using (true);
create policy "bibliotheques_associees_creation" on public.bibliotheques_associees for insert to authenticated with check (true);
create policy "bibliotheques_associees_modification" on public.bibliotheques_associees for update to authenticated using (true) with check (true);
create policy "livres_associes_lecture" on public.livres_associes for select to authenticated using (true);
create policy "livres_associes_prix" on public.livres_associes for update to authenticated using (true) with check (true);
create policy "stocks_associes_lecture" on public.stocks_associes for select to authenticated using (true);
create policy "transferts_associes_lecture" on public.transferts_associes for select to authenticated using (true);
create policy "transferts_associes_creation" on public.transferts_associes for insert to authenticated with check (true);
create policy "details_transferts_associes_lecture" on public.details_transferts_associes for select to authenticated using (true);
create policy "details_transferts_associes_creation" on public.details_transferts_associes for insert to authenticated with check (true);

revoke execute on function public.transferer_livres_associes(bigint, jsonb) from public, anon;
grant execute on function public.transferer_livres_associes(bigint, jsonb) to authenticated, service_role;

-- Fonctions de trigger : jamais appelables via l'API.
revoke execute on function
  public.creer_stock_livre_associe(),
  public.proteger_livre_associe(),
  public.appliquer_transfert_associe()
from public, anon, authenticated;
