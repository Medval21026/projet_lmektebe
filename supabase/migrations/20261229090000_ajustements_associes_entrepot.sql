-- =====================================================================
-- DAR AL-TAYSIR — Bibliothèques associées : « + / − » synchronisés avec l'Entrepôt
--
-- Demande de l'utilisateur (2026-12-12) :
--   * « + » : transfère des unités supplémentaires DEPUIS l'Entrepôt
--             (Entrepôt − n, bibliothèque associée + n) ;
--   * « − » : retourne des unités VERS l'Entrepôt
--             (bibliothèque associée − n, Entrepôt + n) ;
--   * opérations atomiques, jamais de stock négatif (ni dans l'Entrepôt ni
--     dans la bibliothèque) ;
--   * mouvement enregistré dans l'historique des DEUX espaces :
--       - Entrepôt : mouvements_stock (sortie pour « + », entrée pour « − ») ;
--       - bibliothèque associée : ajustements_associes, relié au mouvement de
--         l'Entrepôt (mouvement_entrepot_id, unique : pas de doublon) ;
--   * aucune autre bibliothèque ni aucun autre espace n'est modifié ;
--   * les livres vendus lors d'un règlement restent des sorties définitives
--     (regler_bibliotheque_associee n'est pas modifiée) ;
--   * l'ajustement est reporté dans le bon (PDF) du DERNIER transfert du livre :
--     « + » s'ajoute à la ligne du dernier transfert, « − » s'en retranche (si
--     elle ne suffit pas, le reste est retranché des transferts précédents, du
--     plus récent au plus ancien). Les lignes de transfert restent définitives :
--     la répartition est enregistrée à part (repartition_ajustements_associes)
--     et la quantité du bon = quantité transférée + ajustements reportés.
--
-- Migration NON destructive :
--   * ajustements_associes : ajout d'une colonne facultative ; les ajustements
--     déjà enregistrés (2 en production) gardent une valeur NULL ; aucune donnée
--     modifiée ni supprimée (pas de report sur les bons pour ces anciens ajustements) ;
--   * repartition_ajustements_associes : table nouvelle ;
--   * ajuster_stock_associe : même signature et mêmes droits (service_role),
--     nouveau corps.
-- =====================================================================

-- 1) Lien vers le mouvement de l'Entrepôt (un mouvement = un ajustement au plus)
alter table public.ajustements_associes
  add column mouvement_entrepot_id bigint references public.mouvements_stock (id) on delete restrict;
alter table public.ajustements_associes
  add constraint ajustements_associes_mouvement_unique unique (mouvement_entrepot_id);
comment on column public.ajustements_associes.mouvement_entrepot_id is
  'Mouvement de l''Entrepôt correspondant (sortie pour un ajout depuis l''Entrepôt, entrée pour un retour vers l''Entrepôt)';

-- 1 bis) Report des ajustements sur les lignes de transfert (bons PDF)
create table public.repartition_ajustements_associes (
  id                  bigint generated always as identity primary key,
  ajustement_id       bigint not null references public.ajustements_associes (id) on delete restrict,
  detail_transfert_id bigint not null references public.details_transferts_associes (id) on delete restrict,
  quantite            integer not null,   -- positif : ajouté au bon ; négatif : retranché
  constraint repartition_ajustements_associes_non_nul check (quantite <> 0),
  constraint repartition_ajustements_associes_unique unique (ajustement_id, detail_transfert_id)
);
create index repartition_ajustements_associes_detail_idx on public.repartition_ajustements_associes (detail_transfert_id);
comment on table public.repartition_ajustements_associes is
  'Part d''un ajustement (− / +) reportée sur une ligne de transfert : quantité du bon = quantité transférée + somme des reports';

create trigger repartition_ajustements_associes_definitif
  before update or delete on public.repartition_ajustements_associes
  for each row execute function public.interdire_modification();

alter table public.repartition_ajustements_associes enable row level security;
revoke all on public.repartition_ajustements_associes from anon, authenticated;
grant select on public.repartition_ajustements_associes to authenticated;
create policy "repartition_ajustements_associes_lecture" on public.repartition_ajustements_associes for select to authenticated using (true);

-- 2) Ajustement synchronisé avec l'Entrepôt (une transaction, tout ou rien)
--    p_quantite_attendue : quantité affichée dans la bibliothèque ; si elle a
--    changé entre-temps (transfert, règlement, autre ajustement) : DT040.
--    p_nouvelle : nouvelle quantité dans la bibliothèque (0 à 1 000 000).
--    Stock de l'Entrepôt insuffisant pour « + » : DT041 (rien n'est modifié).
create or replace function public.ajuster_stock_associe(p_livre_id bigint, p_quantite_attendue integer, p_nouvelle integer)
returns table (ajustement_id bigint, nouvelle_quantite integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actuelle   integer;
  v_bib        bigint;
  v_entrepot   bigint;
  v_stock_ent  integer;
  v_ecart      integer;
  v_mouvement  bigint;
  v_id         bigint;
  v_reste      integer;
  v_part       integer;
  v_ligne      record;
begin
  if p_nouvelle is null or p_nouvelle < 0 or p_nouvelle > 1000000 then
    raise exception 'Quantité invalide (0 à 1 000 000).' using errcode = 'invalid_parameter_value';
  end if;

  -- Verrou sur le stock de CE livre dans CETTE bibliothèque
  select s.quantite, a.bibliotheque_id, a.livre_entrepot_id into v_actuelle, v_bib, v_entrepot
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

  v_ecart := p_nouvelle - v_actuelle;
  if v_ecart <> 0 then
    -- Verrou sur le stock du livre d'origine dans l'Entrepôt
    select s.quantite into v_stock_ent from public.stocks_entrepot s where s.livre_id = v_entrepot for update;
    if not found then
      raise exception 'Livre % introuvable dans l''Entrepôt.', v_entrepot using errcode = 'foreign_key_violation';
    end if;
    if v_ecart > 0 and v_stock_ent < v_ecart then
      raise exception 'Stock de l''Entrepôt insuffisant (% disponible(s), % demandé(s)).', v_stock_ent, v_ecart using errcode = 'DT041';
    end if;

    -- Historique de l'Entrepôt (le trigger met à jour stocks_entrepot, jamais en négatif)
    insert into public.mouvements_stock (systeme, livre_id, livre_entrepot_id, type_mouvement, quantite)
    values ('entrepot', v_entrepot, v_entrepot, case when v_ecart > 0 then 'sortie' else 'entree' end::public.type_mouvement, abs(v_ecart))
    returning id into v_mouvement;

    -- Historique de la bibliothèque associée, relié au mouvement de l'Entrepôt
    insert into public.ajustements_associes (bibliotheque_id, livre_associe_id, quantite, stock_avant, stock_apres, mouvement_entrepot_id)
    values (v_bib, p_livre_id, v_ecart, v_actuelle, p_nouvelle, v_mouvement)
    returning id into v_id;

    update public.stocks_associes s
       set quantite = p_nouvelle, updated_at = now()
     where s.livre_id = p_livre_id;

    -- Report sur le bon du dernier transfert (le verrou sur le stock de ce livre
    -- sérialise les ajustements : les sommes lues ici sont stables)
    if v_ecart > 0 then
      insert into public.repartition_ajustements_associes (ajustement_id, detail_transfert_id, quantite)
      select v_id, d.id, v_ecart
      from public.details_transferts_associes d
      where d.livre_associe_id = p_livre_id and d.bibliotheque_id = v_bib
      order by d.transfert_id desc, d.id desc
      limit 1;
    else
      v_reste := -v_ecart;
      for v_ligne in
        select d.id, d.quantite + coalesce((select sum(r.quantite) from public.repartition_ajustements_associes r where r.detail_transfert_id = d.id), 0) as quantite_bon
        from public.details_transferts_associes d
        where d.livre_associe_id = p_livre_id and d.bibliotheque_id = v_bib
        order by d.transfert_id desc, d.id desc
      loop
        exit when v_reste = 0;
        v_part := least(v_reste, greatest(v_ligne.quantite_bon, 0));
        if v_part > 0 then
          insert into public.repartition_ajustements_associes (ajustement_id, detail_transfert_id, quantite)
          values (v_id, v_ligne.id, -v_part);
          v_reste := v_reste - v_part;
        end if;
      end loop;
    end if;
  end if;

  ajustement_id := v_id;
  nouvelle_quantite := p_nouvelle;
  return next;
end;
$$;

revoke execute on function public.ajuster_stock_associe(bigint, integer, integer) from public, anon, authenticated;
grant execute on function public.ajuster_stock_associe(bigint, integer, integer) to service_role;
