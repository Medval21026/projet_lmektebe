-- =====================================================================
-- DAR AL-TAYSIR — Tests : Bibliothèques des autres (par bibliothèque)
-- Exécution (base locale ou de développement, JAMAIS la production) :
--   psql "<url-de-connexion>" -v ON_ERROR_STOP=1 -f supabase/tests/bibliotheques_autres.sql
-- Transaction annulée à la fin. Rôle `authenticated`.
-- =====================================================================
\set ON_ERROR_STOP 1
begin;
set local role authenticated;

create temp table t_ref as
select (select coalesce(sum(quantite), 0) from public.stocks_librairie) stock_librairie,
       (select coalesce(sum(quantite), 0) from public.stocks_entrepot) stock_entrepot;
grant select on t_ref to authenticated;

-- B1 : deux bibliothèques ; un livre + son premier dépôt en une opération
do $$
declare b1 bigint; b2 bigint; r record;
begin
  insert into public.bibliotheques_autres (nom, telephone, pourcentage_commission, logo_url) values ('TEST Nasr', '12345678', 20, 'bibliotheques/x.png') returning id into b1;
  insert into public.bibliotheques_autres (nom, pourcentage_commission) values ('TEST مكتبة الأمل', 15) returning id into b2;
  select * into r from public.creer_livre_depot_autres(b1, ' TEST  Riyad ', 'grand', 'Dar Al-Fikr', 100, null, 10, '2026-12-01 10:00+00');
  assert (select nom = 'TEST Riyad' and bibliotheque_id = b1 and edition = 'Dar Al-Fikr' and prix_vente = 100 from public.livres_autres where id = r.livre_id), 'B1 fiche';
  assert (select quantite from public.stocks_autres where livre_id = r.livre_id) = 10, 'B1 stock';
  assert (select date_depot = '2026-12-01 10:00+00' and bibliotheque_id = b1 from public.depots_autres where id = r.depot_id), 'B1 dépôt daté';
  assert (select count(*) from public.mouvements_stock where systeme = 'autres' and livre_id = r.livre_id and type_mouvement = 'entree' and quantite = 10) = 1, 'B1 mouvement';
  -- Même titre dans l'autre bibliothèque : prix et quantité différents, indépendant
  perform public.creer_livre_depot_autres(b2, 'TEST Riyad', 'grand', null, 150, null, 4);
  assert (select count(*) from public.livres_autres where nom = 'TEST Riyad') = 2, 'B1 même titre';
  assert (select quantite from public.stocks_autres where livre_id = r.livre_id) = 10, 'B1 stock de l''autre bibliothèque modifié';
  raise notice 'OK  B1 : livre + premier dépôt (stock 10, date, mouvement) ; même titre dans une autre bibliothèque, indépendant';
end $$;

-- B2 : commission figée à la vente (20 % puis 25 %)
do $$
declare b1 bigint := (select id from public.bibliotheques_autres where nom = 'TEST Nasr');
        l1 bigint := (select id from public.livres_autres where nom = 'TEST Riyad' and bibliotheque_id = b1);
        v1 bigint; v2 bigint;
begin
  v1 := public.enregistrer_vente_livres_autres(jsonb_build_array(jsonb_build_object('livre_id', l1, 'quantite', 2, 'prix_unitaire', 100)));
  assert (select pourcentage_commission = 20 and montant_total = 200 and montant_commission = 40 and montant_proprietaire = 160 from public.details_ventes_livres_autres where vente_id = v1), 'B2 vente 20 %';
  update public.bibliotheques_autres set pourcentage_commission = 25 where id = b1;
  v2 := public.enregistrer_vente_livres_autres(jsonb_build_array(jsonb_build_object('livre_id', l1, 'quantite', 1, 'prix_unitaire', 100)));
  assert (select pourcentage_commission from public.details_ventes_livres_autres where vente_id = v1) = 20, 'B2 ancienne vente modifiée';
  assert (select pourcentage_commission = 25 and montant_commission = 25 and montant_proprietaire = 75 from public.details_ventes_livres_autres where vente_id = v2), 'B2 vente 25 %';
  assert (select quantite from public.stocks_autres where livre_id = l1) = 7, 'B2 stock après ventes';
  assert (select total_ventes = 300 and total_commission = 65 and total_du_proprietaire = 235 from public.soldes_bibliotheques_autres where bibliotheque_id = b1), 'B2 soldes';
  raise notice 'OK  B2 : 100 MRU à 20 %% -> 20/80 ; taux passé à 25 %% : ancienne vente à 20 %%, nouvelle à 25 %% ; soldes 300 / 65 / 235';
end $$;

-- B3 : pas de mélange : dépôt ou vente au-delà du stock refusés ; livre d'une autre bibliothèque refusé
do $$
declare b2 bigint := (select id from public.bibliotheques_autres where nom = 'TEST مكتبة الأمل');
        l1 bigint := (select l.id from public.livres_autres l join public.bibliotheques_autres b on b.id = l.bibliotheque_id where b.nom = 'TEST Nasr');
begin
  begin
    perform public.enregistrer_depot_autres(b2, jsonb_build_array(jsonb_build_object('livre_id', l1, 'quantite', 1)));
    assert false, 'B3 dépôt du livre d''une autre bibliothèque';
  exception when foreign_key_violation then null;
  end;
  begin
    perform public.enregistrer_vente_livres_autres(jsonb_build_array(jsonb_build_object('livre_id', l1, 'quantite', 99, 'prix_unitaire', 100)));
    assert false, 'B3 vente au-delà du stock';
  exception when check_violation then null;
  end;
  assert (select total_ventes from public.soldes_bibliotheques_autres where bibliotheque_id = b2) = 0, 'B3 ventes mélangées';
  raise notice 'OK  B3 : livre d''une autre bibliothèque refusé, vente > stock refusée, statistiques séparées';
end $$;

-- B4 : création invalide -> rien n'est créé (ni livre, ni dépôt)
do $$
declare b1 bigint := (select id from public.bibliotheques_autres where nom = 'TEST Nasr'); n bigint := (select count(*) from public.livres_autres);
begin
  begin perform public.creer_livre_depot_autres(b1, 'TEST Zéro', 'petit', null, 50, null, 0); assert false, 'B4 quantité 0'; exception when check_violation then null; end;
  begin perform public.creer_livre_depot_autres(b1, '  ', 'petit', null, 50, null, 3); assert false, 'B4 nom vide'; exception when check_violation then null; end;
  begin perform public.creer_livre_depot_autres(b1, 'TEST Prix', 'petit', null, -1, null, 3); assert false, 'B4 prix négatif'; exception when check_violation then null; end;
  begin perform public.creer_livre_depot_autres(-1, 'TEST', 'petit', null, 5, null, 3); assert false, 'B4 bibliothèque inconnue'; exception when foreign_key_violation then null; end;
  assert (select count(*) from public.livres_autres) = n, 'B4 livre créé';
  raise notice 'OK  B4 : quantité 0, nom vide, prix négatif, bibliothèque inconnue -> rien créé';
end $$;

-- B5 : Ma librairie et Entrepôt non touchés ; anon sans accès
do $$
begin
  assert (select stock_librairie = (select coalesce(sum(quantite), 0) from public.stocks_librairie)
             and stock_entrepot = (select coalesce(sum(quantite), 0) from public.stocks_entrepot) from t_ref), 'B5 autres stocks';
  raise notice 'OK  B5 : stocks de Ma librairie et de l''Entrepôt inchangés';
end $$;
-- B7 : suppression d'un livre jamais vendu (dépôts, ajustement, stock) ; livre vendu refusé ; protection intacte
do $$
declare b2 bigint := (select id from public.bibliotheques_autres where nom = 'TEST مكتبة الأمل');
        l2 bigint := (select id from public.livres_autres where nom = 'TEST Riyad' and bibliotheque_id = b2);
        l1 bigint := (select l.id from public.livres_autres l join public.bibliotheques_autres b on b.id = l.bibliotheque_id where b.nom = 'TEST Nasr');
        nb_depots bigint;
begin
  perform public.enregistrer_depot_autres(b2, jsonb_build_array(jsonb_build_object('livre_id', l2, 'quantite', 3)));
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite) values ('autres', l2, 'ajustement', -2);
  assert (select quantite from public.stocks_autres where livre_id = l2) = 5, 'B7 stock avant';
  begin delete from public.details_depots_autres where livre_id = l2; assert false, 'B7 suppression directe d''un dépôt'; exception when insufficient_privilege or sqlstate 'DT001' then null; end;
  select count(*) into nb_depots from public.depots_autres where bibliotheque_id = b2;
  perform public.supprimer_livre_autres(l2);
  assert not exists (select 1 from public.livres_autres where id = l2) and not exists (select 1 from public.stocks_autres where livre_id = l2), 'B7 livre';
  assert not exists (select 1 from public.mouvements_stock where systeme = 'autres' and livre_autre_id = l2), 'B7 mouvements';
  assert not exists (select 1 from public.details_depots_autres where livre_id = l2) and (select count(*) from public.depots_autres where bibliotheque_id = b2) = 0, 'B7 dépôts vides restants (' || nb_depots || ')';
  begin perform public.supprimer_livre_autres(l1); assert false, 'B7 livre vendu supprimé'; exception when sqlstate 'DT002' then null; end;
  assert (select count(*) from public.details_ventes_livres_autres where livre_id = l1) = 2, 'B7 ventes touchées';
  raise notice 'OK  B7 : livre jamais vendu supprimé (2 dépôts, ajustement, stock) ; livre vendu refusé, ventes intactes ; dépôts protégés hors fonction';
end $$;

set local role anon;
do $$
begin
  begin perform public.creer_livre_depot_autres(1, 'X', 'petit', null, 1, null, 1); assert false, 'B6 anon'; exception when insufficient_privilege then null; end;
  begin perform public.supprimer_livre_autres(1); assert false, 'B6 anon supprime'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.bibliotheques_autres; assert false, 'B6 anon lit'; exception when insufficient_privilege then null; end;
  raise notice 'OK  B6 : anon ne peut ni lire ni créer';
end $$;

rollback;
