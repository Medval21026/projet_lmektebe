-- =====================================================================
-- DAR AL-TAYSIR — Tests : vente par groupe de l'ENTREPÔT
-- (migration 20261223090000_ventes_groupe_entrepot.sql)
--
-- Exécution (base locale ou de développement, JAMAIS la production) :
--   psql "<url-de-connexion>" -v ON_ERROR_STOP=1 -f supabase/tests/ventes_groupe_entrepot.sql
-- Transaction annulée à la fin : aucune donnée conservée. Rôle `authenticated`
-- (RLS comprise). Fonctionne sur une base vide ou déjà remplie (comptes relatifs).
-- Le script s'arrête à la première assertion échouée.
-- =====================================================================
\set ON_ERROR_STOP 1
begin;

-- E0 : la migration est bien appliquée (cause de l'erreur « vente par groupe » en production :
--      fonction et table absentes -> PGRST202 / PGRST200)
do $$
begin
  assert to_regclass('public.ventes_groupe_entrepot') is not null, 'E0 table ventes_groupe_entrepot absente';
  assert to_regprocedure('public.enregistrer_vente_groupe_entrepot(text,text,jsonb)') is not null, 'E0 fonction enregistrer_vente_groupe_entrepot absente';
  raise notice 'OK  E0 : table ventes_groupe_entrepot et fonction enregistrer_vente_groupe_entrepot présentes';
end $$;

set local role authenticated;

-- Deux livres de l'entrepôt avec du stock, et un livre de Ma librairie et d'une bibliothèque (témoins)
create temp table t_livres (cle text primary key, id bigint);
grant select, insert on t_livres to authenticated, service_role;
do $$
declare a bigint; b bigint; lib bigint; bib bigint; aut bigint;
begin
  insert into public.livres_entrepot (nom, type, prix_vente) values ('TEST Entrepôt A', 'moyen', 300) returning id into a;
  insert into public.livres_entrepot (nom, type, prix_vente) values ('TEST Entrepôt B', 'grand', 2000) returning id into b;
  insert into public.livres_librairie (nom, type, prix_vente) values ('TEST Entrepôt A', 'moyen', 300) returning id into lib;
  insert into public.bibliotheques_autres (nom, pourcentage_commission) values ('TEST Bibliothèque entrepôt', 10) returning id into bib;
  insert into public.livres_autres (bibliotheque_id, nom, type, prix_vente) values (bib, 'TEST Entrepôt A', 'moyen', 300) returning id into aut;
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite) values
    ('entrepot', a, 'ajustement', 10), ('entrepot', b, 'ajustement', 5),
    ('librairie', lib, 'ajustement', 4), ('autres', aut, 'ajustement', 6);
  insert into t_livres values ('a', a), ('b', b), ('lib', lib), ('aut', aut);
end $$;

create temp table t_ref as
select (select count(*) from public.ventes_entrepot)          as ventes,
       (select count(*) from public.ventes_groupe_entrepot)   as groupes,
       (select count(*) from public.ventes_librairie)         as ventes_lib,
       (select count(*) from public.mouvements_stock where systeme <> 'entrepot') as mvts_autres;
grant select on t_ref to authenticated, service_role;
create temp table t_vente (id bigint, vente_id bigint, reference text);
grant select, insert on t_vente to authenticated, service_role;

-- E1 : vente de 2 livres (prix modifié sur une ligne), total, référence, client
do $$
declare a bigint := (select id from t_livres where cle = 'a'); b bigint := (select id from t_livres where cle = 'b'); g record;
begin
  select * into g from public.enregistrer_vente_groupe_entrepot('  Ahmed Mohamed ', '22 33 44 55', jsonb_build_array(
    jsonb_build_object('livre_id', a, 'quantite', 3, 'prix_unitaire', 250),
    jsonb_build_object('livre_id', b, 'quantite', 1, 'prix_unitaire', 1900)));
  insert into t_vente values (g.id, g.vente_id, g.reference);
  assert g.reference ~ '^VE-\d{8}-\d{5}$', 'E1 référence ' || g.reference;
  assert (select nom_client = 'Ahmed Mohamed' and telephone_client = '22 33 44 55' from public.ventes_groupe_entrepot where id = g.id), 'E1 client';
  assert (select count(*) = 2 and sum(quantite * prix_unitaire) = 2650 from public.details_ventes_entrepot where vente_id = g.vente_id), 'E1 lignes / total 2650';
  raise notice 'OK  E1 : vente de 2 livres, total 2650 MRU, référence %, client enregistré', g.reference;
end $$;

-- E2 : stock et mouvements de chaque livre, prix des fiches inchangés
do $$
declare a bigint := (select id from t_livres where cle = 'a'); b bigint := (select id from t_livres where cle = 'b');
begin
  assert (select quantite from public.stocks_entrepot where livre_id = a) = 7, 'E2 stock A <> 7';
  assert (select quantite from public.stocks_entrepot where livre_id = b) = 4, 'E2 stock B <> 4';
  assert (select count(*) from public.mouvements_stock where systeme = 'entrepot' and livre_id = a and type_mouvement = 'sortie' and quantite = 3) = 1, 'E2 mouvement A';
  assert (select count(*) from public.mouvements_stock where systeme = 'entrepot' and livre_id = b and type_mouvement = 'sortie' and quantite = 1) = 1, 'E2 mouvement B';
  assert (select prix_vente from public.livres_entrepot where id = b) = 2000, 'E2 prix de la fiche modifié';
  raise notice 'OK  E2 : stock 10->7 et 5->4, une sortie par livre, prix des fiches inchangés';
end $$;

-- E3 : stock insuffisant -> rien n'est enregistré (ni vente, ni client, ni stock)
do $$
declare a bigint := (select id from t_livres where cle = 'a'); b bigint := (select id from t_livres where cle = 'b');
begin
  begin
    perform public.enregistrer_vente_groupe_entrepot('Client', null, jsonb_build_array(
      jsonb_build_object('livre_id', a, 'quantite', 1, 'prix_unitaire', 300),
      jsonb_build_object('livre_id', b, 'quantite', 9, 'prix_unitaire', 2000)));
    assert false, 'E3 stock insuffisant accepté';
  exception when check_violation then null;
  end;
  assert (select count(*) from public.ventes_entrepot) = (select ventes from t_ref) + 1, 'E3 vente partielle enregistrée';
  assert (select count(*) from public.ventes_groupe_entrepot) = (select groupes from t_ref) + 1, 'E3 client enregistré';
  assert (select quantite from public.stocks_entrepot where livre_id = a) = 7, 'E3 stock A modifié';
  raise notice 'OK  E3 : stock insuffisant refusé (23514), aucune modification partielle';
end $$;

-- E4 : saisies invalides refusées
do $$
declare a bigint := (select id from t_livres where cle = 'a'); lib bigint := (select id from t_livres where cle = 'lib');
begin
  begin perform public.enregistrer_vente_groupe_entrepot('  ', null, jsonb_build_array(jsonb_build_object('livre_id', a, 'quantite', 1, 'prix_unitaire', 1)));
    assert false, 'E4 nom vide'; exception when invalid_parameter_value then null; end;
  begin perform public.enregistrer_vente_groupe_entrepot('X', null, '[]'::jsonb);
    assert false, 'E4 aucune ligne'; exception when invalid_parameter_value then null; end;
  begin perform public.enregistrer_vente_groupe_entrepot('X', null, jsonb_build_array(jsonb_build_object('livre_id', a, 'quantite', 1, 'prix_unitaire', 1), jsonb_build_object('livre_id', a, 'quantite', 1, 'prix_unitaire', 1)));
    assert false, 'E4 doublon'; exception when unique_violation then null; end;
  begin perform public.enregistrer_vente_groupe_entrepot('X', null, jsonb_build_array(jsonb_build_object('livre_id', a, 'quantite', 1.5, 'prix_unitaire', 1)));
    assert false, 'E4 quantité décimale'; exception when invalid_parameter_value then null; end;
  begin perform public.enregistrer_vente_groupe_entrepot('X', null, jsonb_build_array(jsonb_build_object('livre_id', a, 'quantite', 1, 'prix_unitaire', -1)));
    assert false, 'E4 prix négatif'; exception when invalid_parameter_value then null; end;
  -- livre inexistant dans l'entrepôt (l'id d'un livre de Ma librairie n'est pas accepté s'il n'existe pas dans l'entrepôt)
  begin perform public.enregistrer_vente_groupe_entrepot('X', null, jsonb_build_array(jsonb_build_object('livre_id', (select coalesce(max(id), 0) + 1000 from public.livres_entrepot), 'quantite', 1, 'prix_unitaire', 1)));
    assert false, 'E4 livre inconnu'; exception when foreign_key_violation then null; end;
  assert (select count(*) from public.ventes_entrepot) = (select ventes from t_ref) + 1, 'E4 une vente refusée a été enregistrée';
  raise notice 'OK  E4 : nom vide, aucune ligne, doublon, quantité décimale, prix négatif, livre inconnu refusés';
end $$;

-- E5 : nouvelle tentative = nouvelle vente distincte (référence unique), jamais une fusion
do $$
declare a bigint := (select id from t_livres where cle = 'a'); g record;
begin
  select * into g from public.enregistrer_vente_groupe_entrepot('Ahmed Mohamed', null, jsonb_build_array(jsonb_build_object('livre_id', a, 'quantite', 1, 'prix_unitaire', 300)));
  assert g.reference <> (select reference from t_vente), 'E5 référence réutilisée';
  assert (select count(*) from public.ventes_groupe_entrepot where reference = g.reference) = 1, 'E5 référence en double';
  assert (select quantite from public.stocks_entrepot where livre_id = a) = 6, 'E5 stock A <> 6';
  raise notice 'OK  E5 : seconde vente = référence distincte, stock 7->6';
end $$;

-- E6 : vente définitive ; PDF ajouté une seule fois
--      authenticated : la RLS masque la ligne dès que le PDF existe (0 ligne modifiée)
--      service_role (utilisé par l'application, sans RLS) : le trigger refuse (23514)
do $$
declare v bigint := (select id from t_vente); n int;
begin
  update public.ventes_groupe_entrepot set pdf_chemin = 'entrepot/' || reference || '.pdf', pdf_date = now() where id = v and pdf_chemin is null;
  assert (select pdf_chemin is not null from public.ventes_groupe_entrepot where id = v), 'E6 PDF non attaché';
  update public.ventes_groupe_entrepot set pdf_chemin = 'autre.pdf' where id = v;
  get diagnostics n = row_count;
  assert n = 0, 'E6 PDF remplacé par authenticated';
  begin update public.ventes_groupe_entrepot set nom_client = 'Autre' where id = v;
    assert false, 'E6 client modifié'; exception when insufficient_privilege then null; end;
  begin delete from public.ventes_groupe_entrepot where id = v;
    assert false, 'E6 suppression'; exception when insufficient_privilege then null; end;
  raise notice 'OK  E6a : (authenticated) PDF non remplaçable, client non modifiable, suppression interdite';
end $$;
set local role service_role;
do $$
declare v bigint := (select id from t_vente);
begin
  begin update public.ventes_groupe_entrepot set pdf_chemin = 'autre.pdf' where id = v;
    assert false, 'E6 PDF remplacé par service_role'; exception when check_violation then null; end;
  begin update public.ventes_groupe_entrepot set nom_client = 'Autre' where id = v;
    assert false, 'E6 client modifié par service_role'; exception when check_violation then null; end;
  begin delete from public.ventes_groupe_entrepot where id = v;
    assert false, 'E6 suppression par service_role'; exception when others then null; end;
  assert (select pdf_chemin = 'entrepot/' || reference || '.pdf' and nom_client = 'Ahmed Mohamed' from public.ventes_groupe_entrepot where id = v), 'E6 vente modifiée';
  raise notice 'OK  E6b : (service_role) le trigger refuse PDF remplacé, client modifié et suppression';
end $$;
set local role authenticated;

-- E7 : indépendance — Ma librairie et les bibliothèques n'ont pas bougé
do $$
begin
  assert (select quantite from public.stocks_librairie where livre_id = (select id from t_livres where cle = 'lib')) = 4, 'E7 stock librairie modifié';
  assert (select quantite from public.stocks_autres where livre_id = (select id from t_livres where cle = 'aut')) = 6, 'E7 stock bibliothèque modifié';
  assert (select count(*) from public.ventes_librairie) = (select ventes_lib from t_ref), 'E7 vente librairie créée';
  assert (select count(*) from public.mouvements_stock where systeme <> 'entrepot') = (select mvts_autres from t_ref), 'E7 mouvement hors entrepôt';
  raise notice 'OK  E7 : Ma librairie et les bibliothèques inchangées (même titre, stocks séparés)';
end $$;

-- E8 : anon n'a aucun accès
set local role anon;
do $$
begin
  begin perform public.enregistrer_vente_groupe_entrepot('X', null, '[{"livre_id":1,"quantite":1,"prix_unitaire":1}]');
    assert false, 'E8 anon exécute'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.ventes_groupe_entrepot;
    assert false, 'E8 anon lit'; exception when insufficient_privilege then null; end;
  raise notice 'OK  E8 : anon ne peut ni vendre ni lire les ventes par groupe de l''entrepôt';
end $$;

rollback;
