-- =====================================================================
-- DAR AL-TAYSIR — Entrepôt : vente par groupe (client + PDF)
--
-- Demande de l'utilisateur (2026-12-09) : dans l'entrepôt, la seule vente est
-- la vente par groupe ; chaque vente crée un PDF au nom du client.
--
-- Même principe que Ma librairie (ventes_groupe_librairie) :
--   * la vente est une VRAIE vente de l'entrepôt, créée par la fonction
--     existante enregistrer_vente_entrepot (ventes_entrepot + une ligne
--     details_ventes_entrepot par livre) ; le stock baisse uniquement par les
--     mouvements de sortie existants ; stock insuffisant -> rien n'est enregistré ;
--   * le prix appliqué est celui de la ligne : la fiche du livre n'est jamais modifiée.
--
-- Cette migration ajoute seulement :
--   1) la table ventes_groupe_entrepot : client, référence unique et PDF
--      (1 ligne par vente, liée à ventes_entrepot) ;
--   2) la fonction enregistrer_vente_groupe_entrepot (tout ou rien) ;
--   3) les droits. Les PDF vont dans le bucket privé EXISTANT « ventes-groupe »
--      (dossier entrepot/) : aucun bucket créé.
--
-- Migration additive : aucune table, colonne ni donnée existante modifiée ou
-- supprimée. Ma librairie et les bibliothèques partenaires ne sont pas concernées.
-- =====================================================================

-- 1) Client, référence et PDF d'une vente par groupe de l'entrepôt
create table public.ventes_groupe_entrepot (
  id               bigint generated always as identity primary key,
  vente_id         bigint not null unique references public.ventes_entrepot (id) on delete restrict,
  reference        text not null unique,
  nom_client       text not null,
  telephone_client text,
  date_creation    timestamptz not null default now(),
  -- PDF dans le bucket privé « ventes-groupe » (rempli une fois, après génération)
  pdf_chemin       text unique,
  pdf_date         timestamptz,
  constraint ventes_groupe_entrepot_nom_valide check (btrim(nom_client) <> '' and char_length(nom_client) <= 120),
  constraint ventes_groupe_entrepot_telephone_valide check (telephone_client is null or (btrim(telephone_client) <> '' and char_length(telephone_client) <= 30)),
  constraint ventes_groupe_entrepot_pdf_coherent check ((pdf_chemin is null) = (pdf_date is null))
);
create index ventes_groupe_entrepot_date_idx on public.ventes_groupe_entrepot (date_creation);
comment on table public.ventes_groupe_entrepot is
  'Ventes par groupe de l''entrepôt : client, référence unique et PDF ; les livres vendus sont les lignes de la vente (details_ventes_entrepot)';

-- Le PDF n'est attaché qu'une fois ; client, référence et vente ne changent jamais.
create function public.proteger_vente_groupe_entrepot()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.vente_id is distinct from old.vente_id or new.reference is distinct from old.reference
     or new.nom_client is distinct from old.nom_client or new.telephone_client is distinct from old.telephone_client
     or new.date_creation is distinct from old.date_creation
     or (old.pdf_chemin is not null and new.pdf_chemin is distinct from old.pdf_chemin) then
    raise exception 'Vente par groupe définitive : seul le PDF peut être ajouté, une seule fois'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger ventes_groupe_entrepot_protection
  before update on public.ventes_groupe_entrepot
  for each row execute function public.proteger_vente_groupe_entrepot();

create trigger ventes_groupe_entrepot_definitif
  before delete on public.ventes_groupe_entrepot
  for each row execute function public.interdire_modification();

-- 2) Enregistrement : vente (fonction existante) + client, en UNE transaction.
--    p_lignes : [{"livre_id": 1, "quantite": 2, "prix_unitaire": 300}, ...]
--    Retourne l'identifiant, la référence et la date de la vente.
create function public.enregistrer_vente_groupe_entrepot(
  p_nom_client text,
  p_telephone  text,
  p_lignes     jsonb
)
returns table (id bigint, vente_id bigint, reference text, date_vente timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_vente_id bigint;
  v_date     timestamptz;
  l          jsonb;
begin
  perform public.verifier_lignes(p_lignes);
  if p_nom_client is null or btrim(p_nom_client) = '' then
    raise exception 'Le nom du client est obligatoire' using errcode = 'invalid_parameter_value';
  end if;
  -- Chaque ligne : livre de l'entrepôt, quantité entière >= 1, prix unitaire explicite >= 0
  for l in select * from jsonb_array_elements(p_lignes) loop
    if coalesce(jsonb_typeof(l -> 'livre_id'), '') <> 'number' or coalesce(jsonb_typeof(l -> 'quantite'), '') <> 'number'
       or coalesce(jsonb_typeof(l -> 'prix_unitaire'), '') <> 'number'
       or (l ->> 'quantite')::numeric <> trunc((l ->> 'quantite')::numeric) or (l ->> 'quantite')::numeric < 1
       or (l ->> 'prix_unitaire')::numeric < 0 then
      raise exception 'Ligne de vente invalide : %', l using errcode = 'invalid_parameter_value';
    end if;
    if not exists (select 1 from public.livres_entrepot b where b.id = (l ->> 'livre_id')::bigint) then
      raise exception 'Livre % introuvable dans l''entrepôt', l ->> 'livre_id' using errcode = 'foreign_key_violation';
    end if;
  end loop;
  if (select count(distinct x ->> 'livre_id') from jsonb_array_elements(p_lignes) x) <> jsonb_array_length(p_lignes) then
    raise exception 'Un livre ne peut apparaître qu''une fois dans la vente' using errcode = 'unique_violation';
  end if;
  -- Vente réelle : en-tête + lignes + mouvements de sortie (stock insuffisant -> tout est annulé)
  v_vente_id := public.enregistrer_vente_entrepot(p_lignes, now());
  select v.date_vente into v_date from public.ventes_entrepot v where v.id = v_vente_id;
  -- Référence lisible et unique : VE-AAAAMMJJ-<numéro de la vente> (ex. VE-20261223-00042)
  insert into public.ventes_groupe_entrepot (vente_id, reference, nom_client, telephone_client, date_creation)
  values (v_vente_id,
          'VE-' || to_char(v_date at time zone 'UTC', 'YYYYMMDD') || '-' || lpad(v_vente_id::text, 5, '0'),
          btrim(p_nom_client), nullif(btrim(coalesce(p_telephone, '')), ''), v_date)
  returning ventes_groupe_entrepot.id, ventes_groupe_entrepot.reference into id, reference;
  vente_id := v_vente_id;
  date_vente := v_date;
  return next;
end;
$$;

-- 3) Droits (même modèle que Ma librairie : lecture + création, plus l'ajout du PDF ; jamais de suppression)
alter table public.ventes_groupe_entrepot enable row level security;
revoke all on public.ventes_groupe_entrepot from anon;
revoke all on public.ventes_groupe_entrepot from authenticated;
grant select, insert on public.ventes_groupe_entrepot to authenticated;
grant update (pdf_chemin, pdf_date) on public.ventes_groupe_entrepot to authenticated;

create policy "ventes_groupe_entrepot_lecture" on public.ventes_groupe_entrepot
  for select to authenticated using (true);
create policy "ventes_groupe_entrepot_creation" on public.ventes_groupe_entrepot
  for insert to authenticated with check (true);
create policy "ventes_groupe_entrepot_pdf" on public.ventes_groupe_entrepot
  for update to authenticated using (pdf_chemin is null) with check (true);

revoke execute on function public.enregistrer_vente_groupe_entrepot(text, text, jsonb) from public, anon;
grant execute on function public.enregistrer_vente_groupe_entrepot(text, text, jsonb) to authenticated, service_role;
revoke execute on function public.proteger_vente_groupe_entrepot() from public, anon, authenticated;
