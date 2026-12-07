-- =====================================================================
-- DAR AL-TAYSIR — Tests : achats pour clients (الشراء حسب طلب الزبون)
--
-- Exécution (base locale ou de développement, JAMAIS la production) :
--   psql "<url-de-connexion>" -v ON_ERROR_STOP=1 -f supabase/tests/demandes_clients.sql
-- Transaction annulée à la fin : aucune donnée conservée. Rôle `authenticated`
-- (RLS comprise). Le script s'arrête à la première assertion échouée.
-- =====================================================================
\set ON_ERROR_STOP 1
begin;
set local role authenticated;

create temp table t_ref as
select (select count(*) from public.achats_librairie)                                   as achats,
       (select coalesce(sum(quantite), 0) from public.details_achats_librairie)         as qte_achetee,
       (select coalesce(sum(quantite * prix_achat_unitaire), 0) from public.details_achats_librairie) as depense,
       (select count(*) from public.ventes_librairie)                                   as ventes,
       (select coalesce(sum(quantite), 0) from public.details_ventes_librairie)         as qte_vendue,
       (select coalesce(sum(quantite * prix_unitaire), 0) from public.details_ventes_librairie) as ca,
       (select count(*) from public.livres_librairie where not reserve_client)          as livres_visibles,
       (select count(*) from public.mouvements_stock where systeme <> 'librairie')      as mvt_autres_espaces;
grant select on t_ref to authenticated;

-- D1 : la demande seule n'est ni un achat ni une vente
do $$
declare v_id bigint; r record;
begin
  insert into public.demandes_clients_librairie (telephone_client, nom_livre, quantite_demandee, prix_convenu)
  values ('+222 22 33 44 55', 'TEST ألفية ابن مالك', 2, 400) returning id into v_id;
  select * into r from public.suivi_demandes_clients_librairie where id = v_id;
  assert r.statut = 'en_attente', 'D1 statut ' || r.statut;
  assert r.quantite_vendue = 0 and r.livre_id is null, 'D1 vendu/livre';
  assert (select count(*) from public.achats_librairie) = (select achats from t_ref), 'D1 un achat a été créé';
  assert (select count(*) from public.ventes_librairie) = (select ventes from t_ref), 'D1 une vente a été créée';
  raise notice 'OK  D1 : demande enregistrée « en attente », aucun achat ni vente comptés';
end $$;

-- D2 : achat de 5 pour 2 demandés, supplément REFUSÉ -> une ligne de 5 sur le livre réservé
do $$
declare v_id bigint; v_achat bigint; r record;
begin
  select id into v_id from public.demandes_clients_librairie where nom_livre = 'TEST ألفية ابن مالك';
  v_achat := public.enregistrer_achat_demande_client_librairie(v_id, 5, 250, 'moyen', null, '  Librairie   Al-Kitab ', false);
  select * into r from public.suivi_demandes_clients_librairie where id = v_id;
  assert r.statut = 'achete', 'D2 statut ' || r.statut;
  assert r.achat_id = v_achat and r.quantite_reservee = 2 and r.quantite_supplementaire = 3 and not r.supplement_ajoute and r.livre_supplement_id is null, 'D2 quantités';
  assert r.vendeur = 'Librairie Al-Kitab', 'D2 vendeur normalisé : ' || coalesce(r.vendeur, 'null');
  assert (select reserve_client and prix_vente = 400 and type = 'moyen' and nom = 'TEST ألفية ابن مالك' from public.livres_librairie where id = r.livre_id), 'D2 livre réservé (prix = prix convenu)';
  assert (select count(*) from public.details_achats_librairie where achat_id = v_achat) = 1, 'D2 nombre de lignes';
  assert (select quantite = 5 and prix_achat_unitaire = 250 from public.details_achats_librairie where achat_id = v_achat), 'D2 ligne d''achat';
  assert (select quantite from public.stocks_librairie where livre_id = r.livre_id) = 5, 'D2 stock du livre réservé';
  assert (select count(*) from public.mouvements_stock where livre_librairie_id = r.livre_id and type_mouvement = 'entree' and quantite = 5) = 1, 'D2 mouvement d''entrée';
  assert (select count(*) from public.livres_librairie where not reserve_client) = (select livres_visibles from t_ref), 'D2 le livre réservé est visible dans les listes';
  raise notice 'OK  D2 : achat 5 pour 2 demandés, supplément refusé -> 1 ligne de 5 (réservée, hors stock normal), entrée +5';
end $$;

-- D3 : achat de 5 pour 2 demandés, supplément CONFIRMÉ -> 2 livres, 2 lignes (2 + 3)
do $$
declare v_id bigint; v_achat bigint; r record;
begin
  insert into public.demandes_clients_librairie (nom_livre, quantite_demandee)
  values ('TEST متن الأخضري', 2) returning id into v_id;
  v_achat := public.enregistrer_achat_demande_client_librairie(v_id, 5, 100, 'petit', 180, null, true);
  select * into r from public.suivi_demandes_clients_librairie where id = v_id;
  assert r.statut = 'achete' and r.supplement_ajoute and r.quantite_reservee = 2 and r.quantite_supplementaire = 3, 'D3 demande';
  assert r.telephone_client is null and r.prix_convenu is null and r.vendeur is null, 'D3 facultatifs';
  assert (select count(*) from public.details_achats_librairie where achat_id = v_achat) = 2, 'D3 deux lignes';
  assert (select quantite from public.details_achats_librairie where achat_id = v_achat and livre_id = r.livre_id) = 2, 'D3 ligne réservée';
  assert (select quantite from public.details_achats_librairie where achat_id = v_achat and livre_id = r.livre_supplement_id) = 3, 'D3 ligne supplément';
  assert (select quantite from public.stocks_librairie where livre_id = r.livre_id) = 2, 'D3 stock réservé';
  assert (select quantite from public.stocks_librairie where livre_id = r.livre_supplement_id) = 3, 'D3 stock supplément';
  assert (select propriete = 'achete' and not reserve_client and prix_vente = 180 from public.livres_librairie where id = r.livre_supplement_id), 'D3 supplément dans « Livres de commerce »';
  assert (select count(*) from public.livres_librairie where not reserve_client) = (select livres_visibles from t_ref) + 1, 'D3 un seul livre visible ajouté';
  raise notice 'OK  D3 : supplément confirmé -> 2 réservés + 3 dans « Livres de commerce », même achat, 2 lignes';
end $$;

-- D4 : ventes au client avec le système de vente existant -> états automatiques
do $$
declare v_id bigint; r record; v_v1 bigint; v_v2 bigint;
begin
  select id into v_id from public.demandes_clients_librairie where nom_livre = 'TEST ألفية ابن مالك';
  select * into r from public.suivi_demandes_clients_librairie where id = v_id;
  v_v1 := public.enregistrer_vente_librairie(jsonb_build_array(jsonb_build_object('livre_id', r.livre_id, 'quantite', 1, 'prix_unitaire', 400)));
  select * into r from public.suivi_demandes_clients_librairie where id = v_id;
  assert r.statut = 'partiellement_livre' and r.quantite_vendue = 1 and r.montant_vendu = 400, 'D4 après 1 : ' || r.statut;
  v_v2 := public.enregistrer_vente_librairie(jsonb_build_array(jsonb_build_object('livre_id', r.livre_id, 'quantite', 1)));
  select * into r from public.suivi_demandes_clients_librairie where id = v_id;
  assert r.statut = 'termine' and r.quantite_vendue = 2 and r.montant_vendu = 800, 'D4 après 2 : ' || r.statut;
  assert (select quantite from public.stocks_librairie where livre_id = r.livre_id) = 3, 'D4 stock 5 - 2';
  assert (select count(*) from public.mouvements_stock where livre_librairie_id = r.livre_id and type_mouvement = 'sortie') = 2, 'D4 mouvements de sortie';
  raise notice 'OK  D4 : vente 1 puis 1 (même RPC que « Vendre ») -> partiellement livré, puis terminé ; stock 3';
end $$;

-- D5 : statistiques — chaque opération comptée une fois, bénéfice réel
do $$
declare t record;
begin
  select * into t from t_ref;
  assert (select count(*) from public.achats_librairie) = t.achats + 2, 'D5 nombre d''achats';
  assert (select sum(quantite) from public.details_achats_librairie) = t.qte_achetee + 10, 'D5 quantités achetées';
  assert (select sum(quantite * prix_achat_unitaire) from public.details_achats_librairie) = t.depense + 5 * 250 + 5 * 100, 'D5 dépense';
  assert (select count(*) from public.ventes_librairie) = t.ventes + 2, 'D5 nombre de ventes';
  assert (select sum(quantite) from public.details_ventes_librairie) = t.qte_vendue + 2, 'D5 quantités vendues';
  assert (select sum(quantite * prix_unitaire) from public.details_ventes_librairie) = t.ca + 800, 'D5 chiffre d''affaires';
  -- Bénéfice des ventes au client : prix de vente réel - prix d'achat réel
  assert (select sum(dv.quantite * (dv.prix_unitaire - d.prix_achat_unitaire))
          from public.details_ventes_librairie dv join public.demandes_clients_librairie d on d.livre_id = dv.livre_id) = 2 * (400 - 250), 'D5 bénéfice';
  assert (select count(*) from public.mouvements_stock where systeme <> 'librairie') = t.mvt_autres_espaces, 'D5 autres espaces touchés';
  raise notice 'OK  D5 : stats — +2 achats (10 ex., 1 750), +2 ventes (2 ex., 800), bénéfice 300, autres espaces intacts';
end $$;

-- D6 : refus (double achat, vente au-delà du stock, saisies invalides)
do $$
declare v_id bigint; v_livre bigint;
begin
  select id, livre_id into v_id, v_livre from public.demandes_clients_librairie where nom_livre = 'TEST متن الأخضري';
  begin
    perform public.enregistrer_achat_demande_client_librairie(v_id, 1, 10, 'petit');
    raise exception 'ECHEC D6 : double achat accepté';
  exception when object_not_in_prerequisite_state then null;
  end;
  begin
    perform public.enregistrer_vente_librairie(jsonb_build_array(jsonb_build_object('livre_id', v_livre, 'quantite', 3)));
    raise exception 'ECHEC D6 : vente au-delà des 2 réservés acceptée';
  exception when check_violation then null;
  end;
  insert into public.demandes_clients_librairie (nom_livre, quantite_demandee) values ('TEST invalide', 1) returning id into v_id;
  begin
    perform public.enregistrer_achat_demande_client_librairie(v_id, 0, 10, 'petit');
    raise exception 'ECHEC D6 : quantité 0 acceptée';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.enregistrer_achat_demande_client_librairie(v_id, 1, -1, 'petit');
    raise exception 'ECHEC D6 : prix d''achat négatif accepté';
  exception when invalid_parameter_value then null;
  end;
  begin
    insert into public.demandes_clients_librairie (nom_livre, quantite_demandee, telephone_client) values ('TEST', 1, '   ');
    raise exception 'ECHEC D6 : téléphone blanc accepté';
  exception when check_violation then null;
  end;
  begin
    insert into public.demandes_clients_librairie (nom_livre, quantite_demandee) values ('TEST', 0);
    raise exception 'ECHEC D6 : quantité demandée 0 acceptée';
  exception when check_violation then null;
  end;
  begin
    update public.demandes_clients_librairie set quantite_reservee = 1 where id = v_id;
    raise exception 'ECHEC D6 : achat partiel incohérent accepté';
  exception when check_violation then null;
  end;
  raise notice 'OK  D6 : double achat, survente des réservés, quantités/prix invalides et incohérences refusés';
end $$;

-- D7 : achat de MOINS que demandé (1 pour 3) -> rien de supplémentaire
do $$
declare v_id bigint; r record;
begin
  insert into public.demandes_clients_librairie (nom_livre, quantite_demandee) values ('TEST partiel', 3) returning id into v_id;
  perform public.enregistrer_achat_demande_client_librairie(v_id, 1, 50, 'grand', null, null, true);
  select * into r from public.suivi_demandes_clients_librairie where id = v_id;
  assert r.quantite_reservee = 1 and r.quantite_supplementaire = 0 and not r.supplement_ajoute and r.livre_supplement_id is null, 'D7 quantités';
  assert (select prix_vente from public.livres_librairie where id = r.livre_id) = 50, 'D7 prix de vente par défaut = prix d''achat';
  raise notice 'OK  D7 : achat de 1 pour 3 demandés -> 1 réservé, aucun supplément (même si demandé)';
end $$;

-- D8 : annulations
do $$
declare v_id bigint; v_livre bigint; r record;
begin
  -- a) en attente
  select id into v_id from public.demandes_clients_librairie where nom_livre = 'TEST invalide';
  perform public.annuler_demande_client_librairie(v_id);
  assert (select statut from public.suivi_demandes_clients_librairie where id = v_id) = 'annule', 'D8a';
  begin
    perform public.enregistrer_achat_demande_client_librairie(v_id, 1, 10, 'petit');
    raise exception 'ECHEC D8 : achat d''une demande annulée accepté';
  exception when object_not_in_prerequisite_state then null;
  end;
  -- b) achetée, rien vendu -> le livre rejoint « Livres de commerce », sans mouvement
  select id, livre_id into v_id, v_livre from public.demandes_clients_librairie where nom_livre = 'TEST partiel';
  perform public.annuler_demande_client_librairie(v_id);
  select * into r from public.suivi_demandes_clients_librairie where id = v_id;
  assert r.statut = 'annule', 'D8b statut';
  assert (select not reserve_client and propriete = 'achete' from public.livres_librairie where id = v_livre), 'D8b livre libéré';
  assert (select quantite from public.stocks_librairie where livre_id = v_livre) = 1, 'D8b stock conservé';
  assert (select count(*) from public.mouvements_stock where livre_librairie_id = v_livre) = 1, 'D8b aucun mouvement ajouté';
  -- une vente normale ultérieure ne compte pas pour la demande annulée
  perform pg_sleep(0.01);
  perform public.enregistrer_vente_librairie(jsonb_build_array(jsonb_build_object('livre_id', v_livre, 'quantite', 1)), now() + interval '1 second');
  assert (select quantite_vendue from public.suivi_demandes_clients_librairie where id = v_id) = 0, 'D8b vente ultérieure comptée pour la demande';
  -- c) déjà livrée -> refus
  select id into v_id from public.demandes_clients_librairie where nom_livre = 'TEST ألفية ابن مالك';
  begin
    perform public.annuler_demande_client_librairie(v_id);
    raise exception 'ECHEC D8 : annulation d''une demande livrée acceptée';
  exception when object_not_in_prerequisite_state then null;
  end;
  raise notice 'OK  D8 : annulation (en attente / achetée -> livre vers « Livres de commerce ») ; refusée après livraison';
end $$;

-- D9 : historique et droits
do $$
begin
  begin
    delete from public.demandes_clients_librairie;
    raise exception 'ECHEC D9 : suppression autorisée';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK  D9 : demandes non supprimables (historique)';
end $$;

reset role;
set local role anon;
do $$
begin
  begin
    perform 1 from public.demandes_clients_librairie limit 1;
    raise exception 'ECHEC D10 : anon lit les demandes';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.annuler_demande_client_librairie(1);
    raise exception 'ECHEC D10 : anon exécute la fonction';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK  D10 : rôle anonyme sans accès (table, vue, fonctions)';
end $$;

rollback;
