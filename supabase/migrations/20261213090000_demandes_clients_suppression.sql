-- =====================================================================
-- DAR AL-TAYSIR — Achats pour clients : suppression d'une demande
-- Annulée ou Terminée (à la demande de l'utilisateur, 2026-12-07)
--
-- La suppression directe de la table reste interdite (aucun droit DELETE) :
-- elle passe uniquement par supprimer_demande_client_librairie, qui vérifie :
--   * la demande est Annulée, ou Terminée (tout livré, ou clôturée) ;
--   * il ne reste aucun exemplaire réservé au client (sinon : « Libérer le
--     reste » d'abord, pour ne pas laisser de stock masqué sans demande).
-- Seule la ligne de la demande est supprimée : achats, ventes, livres,
-- stocks et mouvements restent intacts (les statistiques ne changent pas).
-- Aucune table ni colonne supprimée.
-- =====================================================================

create function public.supprimer_demande_client_librairie(p_demande_id bigint)
returns void
language plpgsql
security definer          -- seul chemin de suppression (la table n'a pas de droit DELETE)
set search_path = ''
as $$
declare
  d       public.demandes_clients_librairie;
  v_statut text;
  v_reserve integer;
begin
  select * into d from public.demandes_clients_librairie where id = p_demande_id for update;
  if not found then
    raise exception 'Demande % introuvable', p_demande_id using errcode = 'no_data_found';
  end if;

  select s.statut into v_statut from public.suivi_demandes_clients_librairie s where s.id = p_demande_id;
  if v_statut not in ('annule', 'termine') then
    raise exception 'Demande % : seules les demandes annulées ou terminées peuvent être supprimées', p_demande_id
      using errcode = 'object_not_in_prerequisite_state';
  end if;

  -- Exemplaires encore réservés au client (livre masqué) : à libérer d'abord
  select coalesce(st.quantite, 0) into v_reserve
    from public.livres_librairie l
    left join public.stocks_librairie st on st.livre_id = l.id
   where l.id = d.livre_id and l.reserve_client;
  if coalesce(v_reserve, 0) > 0 then
    raise exception 'Demande % : % exemplaire(s) encore réservé(s), libérez le reste avant de supprimer', p_demande_id, v_reserve
      using errcode = 'object_not_in_prerequisite_state';
  end if;

  delete from public.demandes_clients_librairie where id = p_demande_id;
end;
$$;

revoke execute on function public.supprimer_demande_client_librairie(bigint) from public, anon;
grant execute on function public.supprimer_demande_client_librairie(bigint) to authenticated, service_role;
