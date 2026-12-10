-- =====================================================================
-- DAR AL-TAYSIR — Bibliothèques associées : ajustement manuel des quantités
--
-- Demande de l'utilisateur (2026-12-10) : dans les livres de chaque
-- bibliothèque associée, gérer directement la quantité avec − / +, comme
-- dans les autres espaces :
--   * la quantité est mise à jour immédiatement après validation ;
--   * jamais de quantité négative ;
--   * chaque modification est enregistrée dans l'historique des mouvements du
--     livre (entrée si +, sortie si −), de façon définitive ;
--   * seul le stock de CE livre dans CETTE bibliothèque change : l'Entrepôt,
--     Ma librairie, les Bibliothèques partenaires et les autres bibliothèques
--     associées ne sont ni lus ni modifiés.
--
-- Migration ADDITIVE : une table et une fonction nouvelles ; aucune table,
-- colonne, fonction ni donnée existante n'est modifiée ou supprimée.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Historique des ajustements (un mouvement par validation)
-- ---------------------------------------------------------------------
create table public.ajustements_associes (
  id               bigint generated always as identity primary key,
  bibliotheque_id  bigint not null,
  livre_associe_id bigint not null,
  date_ajustement  timestamptz not null default now(),
  quantite         integer not null,   -- écart : positif = entrée, négatif = sortie
  stock_avant      integer not null,
  stock_apres      integer not null,
  constraint ajustements_associes_ecart_non_nul check (quantite <> 0),
  constraint ajustements_associes_stock_coherent check (stock_avant >= 0 and stock_apres >= 0 and stock_apres = stock_avant + quantite),
  constraint ajustements_associes_livre_fk foreign key (livre_associe_id, bibliotheque_id)
    references public.livres_associes (id, bibliotheque_id) on delete restrict
);
create index ajustements_associes_livre_date_idx on public.ajustements_associes (livre_associe_id, date_ajustement);

comment on table public.ajustements_associes is
  'Ajustements manuels (− / +) de la quantité d''un livre dans une bibliothèque associée (historique définitif)';

create trigger ajustements_associes_definitif
  before update or delete on public.ajustements_associes
  for each row execute function public.interdire_modification();

-- ---------------------------------------------------------------------
-- 2) Ajuster la quantité (une transaction ; contrôle de la quantité affichée)
--    p_quantite_attendue : quantité affichée à l'utilisateur ; si elle a changé
--    entre-temps (transfert, règlement, autre ajustement), rien n'est fait (DT040).
--    p_nouvelle : nouvelle quantité (0 à 1 000 000). Identique : rien n'est enregistré.
-- ---------------------------------------------------------------------
create function public.ajuster_stock_associe(p_livre_id bigint, p_quantite_attendue integer, p_nouvelle integer)
returns table (ajustement_id bigint, nouvelle_quantite integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actuelle integer;
  v_bib      bigint;
  v_id       bigint;
begin
  if p_nouvelle is null or p_nouvelle < 0 or p_nouvelle > 1000000 then
    raise exception 'Quantité invalide (0 à 1 000 000).' using errcode = 'invalid_parameter_value';
  end if;

  select s.quantite, a.bibliotheque_id into v_actuelle, v_bib
  from public.stocks_associes s
  join public.livres_associes a on a.id = s.livre_id
  where s.livre_id = p_livre_id
  for update of s;
  if not found then
    raise exception 'Livre % introuvable dans les bibliothèques associées.', p_livre_id using errcode = 'foreign_key_violation';
  end if;
  if p_quantite_attendue is null or v_actuelle <> p_quantite_attendue then
    raise exception 'La quantité a changé (% au lieu de %).', v_actuelle, p_quantite_attendue using errcode = 'DT040';
  end if;

  if p_nouvelle <> v_actuelle then
    insert into public.ajustements_associes (bibliotheque_id, livre_associe_id, quantite, stock_avant, stock_apres)
    values (v_bib, p_livre_id, p_nouvelle - v_actuelle, v_actuelle, p_nouvelle)
    returning id into v_id;

    update public.stocks_associes s
       set quantite = p_nouvelle, updated_at = now()
     where s.livre_id = p_livre_id;
  end if;

  ajustement_id := v_id;
  nouvelle_quantite := p_nouvelle;
  return next;
end;
$$;

-- ---------------------------------------------------------------------
-- 3) RLS et privilèges (même modèle que les règlements) : lecture pour les
--    utilisateurs connectés ; écriture uniquement par la fonction, appelée par
--    le serveur de l'application.
-- ---------------------------------------------------------------------
alter table public.ajustements_associes enable row level security;
revoke all on public.ajustements_associes from anon, authenticated;
grant select on public.ajustements_associes to authenticated;
create policy "ajustements_associes_lecture" on public.ajustements_associes for select to authenticated using (true);

revoke execute on function public.ajuster_stock_associe(bigint, integer, integer) from public, anon, authenticated;
grant execute on function public.ajuster_stock_associe(bigint, integer, integer) to service_role;
