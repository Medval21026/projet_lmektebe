-- =====================================================================
-- DAR AL-TAYSIR — Tests : Bibliothèques associées
-- (migration 20261224090000_bibliotheques_associees.sql)
--
-- Exécution (base locale ou jetable, JAMAIS la production) :
--   psql "<url-de-connexion>" -v ON_ERROR_STOP=1 -f supabase/tests/bibliotheques_associees.sql
-- Transaction annulée à la fin : aucune donnée conservée. Rôle `authenticated`
-- (RLS comprise). Comptes relatifs : fonctionne sur une base vide ou remplie.
-- Le script s'arrête à la première assertion échouée.
-- =====================================================================
\set ON_ERROR_STOP 1
begin;

-- A0 : migration présente
do $$
begin
  assert to_regclass('public.bibliotheques_associees') is not null, 'A0 table bibliotheques_associees absente';
  assert to_regclass('public.livres_associes') is not null, 'A0 table livres_associes absente';
  assert to_regclass('public.stocks_associes') is not null, 'A0 table stocks_associes absente';
  assert to_regclass('public.transferts_associes') is not null, 'A0 table transferts_associes absente';
  assert to_regclass('public.details_transferts_associes') is not null, 'A0 table details_transferts_associes absente';
  assert to_regprocedure('public.transferer_livres_associes(bigint,jsonb)') is not null, 'A0 fonction transferer_livres_associes absente';
  raise notice 'OK  A0 : tables et fonction présentes';
end $$;

set local role authenticated;

create temp table t_ids (cle text primary key, id bigint);
grant select, insert, update on t_ids to authenticated, service_role, anon;

-- Livres de l'Entrepôt (A : 100 ex. à 300 ; B : 10 ex. à 500) + témoins Ma librairie et partenaires
do $$
declare a bigint; b bigint; lib bigint; bib bigint; aut bigint;
begin
  insert into public.livres_entrepot (nom, type, prix_vente) values ('TEST Associé A', 'moyen', 300) returning id into a;
  insert into public.livres_entrepot (nom, type, prix_vente) values ('TEST Associé B', 'grand', 500) returning id into b;
  insert into public.livres_librairie (nom, type, prix_vente) values ('TEST Associé A', 'moyen', 300) returning id into lib;
  insert into public.bibliotheques_autres (nom, pourcentage_commission) values ('TEST Partenaire', 10) returning id into bib;
  insert into public.livres_autres (bibliotheque_id, nom, type, prix_vente) values (bib, 'TEST Associé A', 'moyen', 300) returning id into aut;
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite) values
    ('entrepot', a, 'ajustement', 100), ('entrepot', b, 'ajustement', 10),
    ('librairie', lib, 'ajustement', 4), ('autres', aut, 'ajustement', 6);
  insert into t_ids values ('a', a), ('b', b), ('lib', lib), ('aut', aut), ('bib', bib);
end $$;

-- Témoins : rien de tout cela ne doit bouger
create temp table t_ref as
select (select count(*) from public.ventes_entrepot) as ventes_e, (select count(*) from public.details_ventes_entrepot) as lignes_e,
       (select count(*) from public.ventes_librairie) as ventes_l, (select count(*) from public.ventes_livres_autres) as ventes_a,
       (select count(*) from public.reglements_bibliotheques_autres) as reglements,
       (select count(*) from public.mouvements_stock where systeme <> 'entrepot') as mvts_autres,
       (select coalesce(sum(quantite), 0) from public.stocks_librairie) as stock_l,
       (select coalesce(sum(quantite), 0) from public.stocks_autres) as stock_a,
       (select count(*) from public.bibliotheques_autres) as partenaires;
grant select on t_ref to authenticated, service_role;

-- A1 : création, modification (nom, téléphone, commission), contraintes
do $$
declare b1 bigint; b2 bigint;
begin
  insert into public.bibliotheques_associees (nom, telephone, pourcentage_commission, date_creation)
  values ('TEST Associée 1', '22 11 22 33', 15, date '2026-12-01') returning id into b1;
  insert into public.bibliotheques_associees (nom, pourcentage_commission) values ('TEST Associée 2', 20) returning id into b2;
  insert into t_ids values ('b1', b1), ('b2', b2);
  assert (select date_creation = current_date from public.bibliotheques_associees where id = b2), 'A1 date de création par défaut';
  update public.bibliotheques_associees set nom = 'TEST Associée Un', telephone = '44 55 66 77', pourcentage_commission = 12.5 where id = b1;
  assert (select nom = 'TEST Associée Un' and telephone = '44 55 66 77' and pourcentage_commission = 12.5 and date_creation = date '2026-12-01'
          from public.bibliotheques_associees where id = b1), 'A1 modification';
  begin
    insert into public.bibliotheques_associees (nom, pourcentage_commission) values ('X', 120);
    assert false, 'A1 commission 120 % acceptée';
  exception when check_violation then null; end;
  begin
    insert into public.bibliotheques_associees (nom, pourcentage_commission) values ('   ', 10);
    assert false, 'A1 nom vide accepté';
  exception when check_violation then null; end;
  begin
    delete from public.bibliotheques_associees where id = b1;
    assert false, 'A1 suppression permise';
  exception when insufficient_privilege then null; end;
  raise notice 'OK  A1 : création, modification du nom / téléphone / commission ; commission 120 %%, nom vide et suppression refusés';
end $$;

-- A2 : transfert de 20 ex. de A à 250 (prix de l'Entrepôt : 300)
do $$
declare a bigint := (select id from t_ids where cle = 'a'); b1 bigint := (select id from t_ids where cle = 'b1'); r record; la bigint;
begin
  select * into r from public.transferer_livres_associes(b1, jsonb_build_array(jsonb_build_object('livre_id', a, 'quantite', 20, 'prix_vente', 250)));
  insert into t_ids values ('t1', r.transfert_id);
  assert (select quantite from public.stocks_entrepot where livre_id = a) = 80, 'A2 stock Entrepôt 80';
  assert (select prix_vente from public.livres_entrepot where id = a) = 300, 'A2 prix Entrepôt inchangé';
  select id into la from public.livres_associes where bibliotheque_id = b1 and livre_entrepot_id = a;
  insert into t_ids values ('la1', la);
  assert (select prix_vente from public.livres_associes where id = la) = 250, 'A2 prix bibliothèque 250';
  assert (select quantite from public.stocks_associes where livre_id = la) = 20, 'A2 stock bibliothèque 20';
  assert (select count(*) from public.details_transferts_associes where transfert_id = r.transfert_id and livre_entrepot_id = a
          and quantite = 20 and prix_vente = 250 and stock_entrepot_apres = 80 and bibliotheque_id = b1 and livre_associe_id = la) = 1, 'A2 historique';
  assert (select count(*) from public.mouvements_stock where systeme = 'entrepot' and livre_id = a and type_mouvement = 'sortie' and quantite = 20) = 1, 'A2 mouvement de sortie Entrepôt';
  raise notice 'OK  A2 : Entrepôt 100 -> 80, bibliothèque 20 à 250 (Entrepôt toujours 300), historique avec stock restant 80';
end $$;

-- A3 : deux livres en un transfert ; A déjà présent (sans prix : prix conservé), B à 450
do $$
declare a bigint := (select id from t_ids where cle = 'a'); b bigint := (select id from t_ids where cle = 'b'); b1 bigint := (select id from t_ids where cle = 'b1'); r record;
begin
  select * into r from public.transferer_livres_associes(b1, jsonb_build_array(
    jsonb_build_object('livre_id', a, 'quantite', 5),
    jsonb_build_object('livre_id', b, 'quantite', 3, 'prix_vente', 450)));
  assert (select count(*) from public.livres_associes where bibliotheque_id = b1 and livre_entrepot_id = a) = 1, 'A3 doublon créé';
  assert (select s.quantite from public.stocks_associes s join public.livres_associes l on l.id = s.livre_id where l.bibliotheque_id = b1 and l.livre_entrepot_id = a) = 25, 'A3 stock A 25';
  assert (select prix_vente from public.livres_associes where bibliotheque_id = b1 and livre_entrepot_id = a) = 250, 'A3 prix A conservé';
  assert (select prix_vente from public.livres_associes where bibliotheque_id = b1 and livre_entrepot_id = b) = 450, 'A3 prix B 450';
  assert (select quantite from public.stocks_entrepot where livre_id = a) = 75 and (select quantite from public.stocks_entrepot where livre_id = b) = 7, 'A3 stocks Entrepôt 75 / 7';
  assert (select count(*) from public.details_transferts_associes where transfert_id = r.transfert_id) = 2, 'A3 deux lignes, un transfert';
  assert (select prix_vente from public.details_transferts_associes where transfert_id = r.transfert_id and livre_entrepot_id = a) = 250, 'A3 prix enregistré = prix conservé';
  raise notice 'OK  A3 : 2 livres en un transfert ; livre déjà présent : quantité 20 -> 25 sans doublon, prix 250 conservé';
end $$;

-- A4 : même livre dans une AUTRE bibliothèque, à 280 : prix indépendants
do $$
declare a bigint := (select id from t_ids where cle = 'a'); b1 bigint := (select id from t_ids where cle = 'b1'); b2 bigint := (select id from t_ids where cle = 'b2');
begin
  perform public.transferer_livres_associes(b2, jsonb_build_array(jsonb_build_object('livre_id', a, 'quantite', 10, 'prix_vente', 280)));
  assert (select prix_vente from public.livres_associes where bibliotheque_id = b2 and livre_entrepot_id = a) = 280, 'A4 prix B2 280';
  assert (select prix_vente from public.livres_associes where bibliotheque_id = b1 and livre_entrepot_id = a) = 250, 'A4 prix B1 inchangé';
  assert (select prix_vente from public.livres_entrepot where id = a) = 300, 'A4 prix Entrepôt inchangé';
  assert (select quantite from public.stocks_entrepot where livre_id = a) = 65, 'A4 stock Entrepôt 65';
  raise notice 'OK  A4 : même livre dans 2 bibliothèques : 250 et 280, Entrepôt 300 ; stock Entrepôt 65';
end $$;

-- A5 : quantité supérieure au stock, et transfert partiellement invalide : rien n'est conservé
create temp table t_avant as
select (select count(*) from public.transferts_associes) as transferts, (select count(*) from public.details_transferts_associes) as lignes,
       (select count(*) from public.livres_associes) as livres, (select sum(quantite) from public.stocks_associes) as stock_assoc,
       (select count(*) from public.mouvements_stock) as mvts,
       (select quantite from public.stocks_entrepot where livre_id = (select id from t_ids where cle = 'a')) as stock_a,
       (select quantite from public.stocks_entrepot where livre_id = (select id from t_ids where cle = 'b')) as stock_b;
grant select on t_avant to authenticated, service_role;
create or replace function pg_temp.inchange(etape text) returns void language plpgsql as $f$
begin
  assert (select row(v.transferts, v.lignes, v.livres, v.stock_assoc, v.mvts, v.stock_a, v.stock_b) =
                 row((select count(*) from public.transferts_associes), (select count(*) from public.details_transferts_associes),
                     (select count(*) from public.livres_associes), (select sum(quantite) from public.stocks_associes),
                     (select count(*) from public.mouvements_stock),
                     (select quantite from public.stocks_entrepot where livre_id = (select id from t_ids where cle = 'a')),
                     (select quantite from public.stocks_entrepot where livre_id = (select id from t_ids where cle = 'b')))
          from t_avant v), etape || ' : modification partielle conservée';
end $f$;
do $$
declare a bigint := (select id from t_ids where cle = 'a'); b bigint := (select id from t_ids where cle = 'b'); b2 bigint := (select id from t_ids where cle = 'b2');
begin
  begin
    perform public.transferer_livres_associes(b2, jsonb_build_array(jsonb_build_object('livre_id', b, 'quantite', 8, 'prix_vente', 500)));
    assert false, 'A5 8 ex. transférés alors que le stock est 7';
  exception when check_violation then null; end;
  perform pg_temp.inchange('A5 quantité > stock');
  -- Première ligne valide (nouveau livre pour B2), seconde impossible : tout est annulé
  begin
    perform public.transferer_livres_associes(b2, jsonb_build_array(
      jsonb_build_object('livre_id', b, 'quantite', 1, 'prix_vente', 500),
      jsonb_build_object('livre_id', a, 'quantite', 999, 'prix_vente', 300)));
    assert false, 'A5 transfert partiellement impossible accepté';
  exception when check_violation then null; end;
  perform pg_temp.inchange('A5 transfert partiel');
  assert not exists (select 1 from public.livres_associes where bibliotheque_id = b2 and livre_entrepot_id = b), 'A5 fiche B créée dans B2';
  raise notice 'OK  A5 : quantité > stock refusée ; transfert dont une ligne échoue : AUCUNE modification conservée';
end $$;

-- A6 : saisies invalides refusées, sans effet
do $$
declare a bigint := (select id from t_ids where cle = 'a'); b1 bigint := (select id from t_ids where cle = 'b1'); e text;
begin
  foreach e in array array[
    '[]', '[{"livre_id": %s, "quantite": 0}]', '[{"livre_id": %s, "quantite": 1.5}]', '[{"livre_id": %s, "quantite": 1, "prix_vente": -1}]',
    '[{"livre_id": %s, "quantite": "2"}]', '[{"livre_id": %s, "quantite": 1}, {"livre_id": %s, "quantite": 2}]'] loop
    begin
      perform public.transferer_livres_associes(b1, format(e, a, a)::jsonb);
      assert false, 'A6 accepté : ' || e;
    exception when invalid_parameter_value or unique_violation then null; end;
  end loop;
  begin
    perform public.transferer_livres_associes(-1, format('[{"livre_id": %s, "quantite": 1}]', a)::jsonb);
    assert false, 'A6 bibliothèque inconnue acceptée';
  exception when foreign_key_violation then null; end;
  begin
    perform public.transferer_livres_associes(b1, '[{"livre_id": -5, "quantite": 1}]'::jsonb);
    assert false, 'A6 livre inconnu accepté';
  exception when foreign_key_violation then null; end;
  perform pg_temp.inchange('A6');
  raise notice 'OK  A6 : liste vide, quantité 0 / décimale / texte, prix négatif, livre en double, bibliothèque ou livre inconnus : refusés sans effet';
end $$;

-- A7 : modification du prix dans UNE bibliothèque ; le reste est protégé
do $$
declare a bigint := (select id from t_ids where cle = 'a'); b1 bigint := (select id from t_ids where cle = 'b1'); b2 bigint := (select id from t_ids where cle = 'b2');
        la bigint := (select id from t_ids where cle = 'la1');
begin
  update public.livres_associes set prix_vente = 200 where id = la;
  assert (select prix_vente from public.livres_associes where id = la) = 200, 'A7 prix modifié';
  assert (select prix_vente from public.livres_associes where bibliotheque_id = b2 and livre_entrepot_id = a) = 280, 'A7 autre bibliothèque inchangée';
  assert (select prix_vente from public.livres_entrepot where id = a) = 300, 'A7 Entrepôt inchangé';
  begin update public.livres_associes set bibliotheque_id = b2 where id = la; assert false, 'A7 changement de bibliothèque permis';
  exception when insufficient_privilege then null; end;
  begin update public.stocks_associes set quantite = 999 where livre_id = la; assert false, 'A7 stock modifiable directement';
  exception when insufficient_privilege then null; end;
  begin delete from public.livres_associes where id = la; assert false, 'A7 suppression de livre permise';
  exception when insufficient_privilege then null; end;
  begin update public.details_transferts_associes set quantite = 1; assert false, 'A7 historique modifiable';
  exception when insufficient_privilege then null; end;
  begin delete from public.transferts_associes; assert false, 'A7 historique supprimable';
  exception when insufficient_privilege then null; end;
  begin update public.livres_associes set prix_vente = -3 where id = la; assert false, 'A7 prix négatif accepté';
  exception when check_violation then null; end;
  raise notice 'OK  A7 : prix 250 -> 200 dans une seule bibliothèque (autre : 280, Entrepôt : 300) ; stock, historique, appartenance protégés';
end $$;

-- A8 : un transfert n'est pas une vente ; autres systèmes intacts ; stocks = historique
do $$
declare a bigint := (select id from t_ids where cle = 'a');
begin
  assert (select row(ventes_e, lignes_e, ventes_l, ventes_a, reglements, mvts_autres, stock_l, stock_a, partenaires) = row(
    (select count(*) from public.ventes_entrepot), (select count(*) from public.details_ventes_entrepot),
    (select count(*) from public.ventes_librairie), (select count(*) from public.ventes_livres_autres),
    (select count(*) from public.reglements_bibliotheques_autres),
    (select count(*) from public.mouvements_stock where systeme <> 'entrepot'),
    (select coalesce(sum(quantite), 0) from public.stocks_librairie), (select coalesce(sum(quantite), 0) from public.stocks_autres),
    (select count(*) from public.bibliotheques_autres)) from t_ref), 'A8 ventes, règlements ou autres systèmes modifiés';
  -- Stock Entrepôt = somme de ses mouvements ; stock de chaque livre associé = somme de ses transferts
  assert not exists (select 1 from public.stocks_entrepot s where s.quantite <> coalesce((select sum(case when m.type_mouvement = 'sortie' then -m.quantite else m.quantite end)
    from public.mouvements_stock m where m.systeme = 'entrepot' and m.livre_id = s.livre_id), 0)), 'A8 stock Entrepôt ≠ mouvements';
  assert not exists (select 1 from public.stocks_associes s where s.quantite <> (select coalesce(sum(d.quantite), 0)
    from public.details_transferts_associes d where d.livre_associe_id = s.livre_id)), 'A8 stock associé ≠ transferts';
  -- Conservation : ce qui est sorti de l'Entrepôt par transfert est exactement ce qui est entré dans les bibliothèques
  assert (select sum(quantite) from public.stocks_associes) = (select sum(quantite) from public.details_transferts_associes), 'A8 conservation';
  raise notice 'OK  A8 : aucune vente, aucun règlement, aucune commission ; Ma librairie et partenaires intacts ; stocks = historiques';
end $$;

-- A9 : rôle anonyme sans aucun accès
reset role;
set local role anon;
do $$
begin
  begin perform 1 from public.bibliotheques_associees; assert false, 'A9 anon lit les bibliothèques';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.details_transferts_associes; assert false, 'A9 anon lit les transferts';
  exception when insufficient_privilege then null; end;
  begin perform public.transferer_livres_associes(1, '[{"livre_id": 1, "quantite": 1}]'::jsonb); assert false, 'A9 anon transfère';
  exception when insufficient_privilege then null; end;
  raise notice 'OK  A9 : rôle anonyme : aucune lecture, aucun transfert';
end $$;

rollback;
