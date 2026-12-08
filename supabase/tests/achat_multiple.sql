-- =====================================================================
-- DAR AL-TAYSIR — Tests : enregistrement de plusieurs livres (Ma librairie)
--
-- Exécution (base locale ou de développement, JAMAIS la production) :
--   psql "<url-de-connexion>" -v ON_ERROR_STOP=1 -f supabase/tests/achat_multiple.sql
-- Transaction annulée à la fin : aucune donnée conservée. Rôle `authenticated`
-- (RLS comprise). Le script s'arrête à la première assertion échouée.
-- =====================================================================
\set ON_ERROR_STOP 1
begin;
set local role authenticated;

-- Un livre existant (stock 4) et un livre réservé à un client portant un autre nom
create temp table t_livres (cle text primary key, id bigint);
grant select, insert on t_livres to authenticated;
do $$
declare a bigint; r bigint;
begin
  insert into public.livres_librairie (nom, type, prix_vente, propriete) values ('TEST ألفية ابن مالك', 'moyen', 900, 'personnel') returning id into a;
  insert into public.livres_librairie (nom, type, prix_vente, reserve_client) values ('TEST Réservé client', 'petit', 300, true) returning id into r;
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite) values ('librairie', a, 'ajustement', 4);
  insert into t_livres values ('a', a), ('r', r);
end $$;

create temp table t_ref as
select (select count(*) from public.livres_librairie) as livres,
       (select count(*) from public.achats_librairie) as achats,
       (select count(*) from public.details_achats_librairie) as lignes,
       (select count(*) from public.mouvements_stock) as mouvements,
       (select count(*) from public.mouvements_stock where systeme <> 'librairie') as mouvements_autres_espaces,
       (select coalesce(sum(quantite), 0) from public.stocks_entrepot) as stock_entrepot,
       (select coalesce(sum(quantite), 0) from public.stocks_autres) as stock_autres;
grant select on t_ref to authenticated;

-- M1 : nom existant -> un DEUXIÈME livre est créé (nouveau prix, nouvelle quantité) ; l'ancien n'est pas touché
do $$
declare a bigint := (select id from t_livres where cle = 'a'); r record; nouveau bigint;
begin
  select * into r from public.enregistrer_achat_multiple_librairie(
    '[{"nom": "  TEST   ألفية ابن مالك ", "quantite": 5, "prix_achat_unitaire": 100}]');
  assert r.livres_crees = 1, 'M1 livre non créé';
  select livre_id into nouveau from public.details_achats_librairie where achat_id = r.achat_id;
  assert nouveau <> a, 'M1 exemplaires ajoutés à l''ancien livre';
  assert (select nom = 'TEST ألفية ابن مالك' and prix_vente = 100 and type = 'petit' and propriete = 'achete' and not reserve_client from public.livres_librairie where id = nouveau), 'M1 nouvelle fiche';
  assert (select quantite from public.stocks_librairie where livre_id = nouveau) = 5, 'M1 stock du nouveau livre';
  assert (select quantite from public.stocks_librairie where livre_id = a) = 4, 'M1 stock de l''ancien livre modifié';
  assert (select prix_vente = 900 and type = 'moyen' and propriete = 'personnel' from public.livres_librairie where id = a), 'M1 ancienne fiche modifiée';
  assert (select count(*) from public.livres_librairie where nom = 'TEST ألفية ابن مالك') = 2, 'M1 deux livres du même nom';
  assert (select count(*) from public.mouvements_stock where livre_id = nouveau and type_mouvement = 'entree' and quantite = 5) = 1, 'M1 mouvement d''entrée';
  raise notice 'OK  M1 : nom existant -> deuxième livre (prix 100, quantité 5, livres de commerce) ; ancien livre inchangé (stock 4, prix 900)';
end $$;

-- M2 : livres nouveaux -> « Les livres de commerce », prix de vente = prix unitaire, type déduit du prix
do $$
declare r record;
begin
  select * into r from public.enregistrer_achat_multiple_librairie('[
    {"nom": "TEST Nouveau 300",  "quantite": 5, "prix_achat_unitaire": 300},
    {"nom": "TEST Nouveau 500",  "quantite": 3, "prix_achat_unitaire": 500},
    {"nom": "TEST Nouveau 1500", "quantite": 2, "prix_achat_unitaire": 1500},
    {"nom": "TEST Nouveau 1501", "quantite": 1, "prix_achat_unitaire": 1501},
    {"nom": "TEST Nouveau choisi", "quantite": 1, "prix_achat_unitaire": 100, "type": "grand"}
  ]');
  assert r.livres_crees = 5, 'M2 livres créés';
  assert (select string_agg(nom || '=' || type || '/' || prix_vente || '/' || propriete, ', ' order by id) from public.livres_librairie where nom like 'TEST Nouveau%')
       = 'TEST Nouveau 300=petit/300.00/achete, TEST Nouveau 500=moyen/500.00/achete, TEST Nouveau 1500=moyen/1500.00/achete, TEST Nouveau 1501=grand/1501.00/achete, TEST Nouveau choisi=grand/100.00/achete',
         'M2 fiches : ' || (select string_agg(nom || '=' || type || '/' || prix_vente || '/' || propriete, ', ' order by id) from public.livres_librairie where nom like 'TEST Nouveau%');
  assert (select sum(s.quantite) from public.stocks_librairie s join public.livres_librairie l on l.id = s.livre_id where l.nom like 'TEST Nouveau%') = 12, 'M2 stocks';
  -- Total de l'opération = somme des quantités × prix unitaires
  assert (select sum(quantite * prix_achat_unitaire) from public.details_achats_librairie where achat_id = r.achat_id) = 1500 + 1500 + 3000 + 1501 + 100, 'M2 total';
  raise notice 'OK  M2 : 5 livres nouveaux en un seul achat (livres de commerce, prix de vente = prix unitaire, type auto < 500 / ≤ 1500 / > 1500 ou choisi), total exact';
end $$;

-- M3 : une ligne invalide -> rien n'est enregistré (ni livre, ni achat, ni stock)
do $$
declare avant record;
begin
  select (select count(*) from public.livres_librairie) l, (select count(*) from public.achats_librairie) a,
         (select coalesce(sum(quantite), 0) from public.stocks_librairie) s into avant;
  begin
    perform public.enregistrer_achat_multiple_librairie('[
      {"nom": "TEST Annulé 1", "quantite": 2, "prix_achat_unitaire": 100},
      {"nom": "TEST ألفية ابن مالك", "quantite": 1, "prix_achat_unitaire": 100},
      {"nom": "TEST Annulé 2", "quantite": 0, "prix_achat_unitaire": 100}
    ]');
    assert false, 'M3 quantité 0 acceptée';
  exception when check_violation then null;
  end;
  begin
    perform public.enregistrer_achat_multiple_librairie('[{"nom": "TEST Annulé 3", "quantite": 1, "prix_achat_unitaire": -5}]');
    assert false, 'M3 prix négatif accepté';
  exception when check_violation then null;
  end;
  begin
    perform public.enregistrer_achat_multiple_librairie('[{"nom": "   ", "quantite": 1, "prix_achat_unitaire": 5}]');
    assert false, 'M3 nom vide accepté';
  exception when check_violation then null;
  end;
  begin
    perform public.enregistrer_achat_multiple_librairie('[]');
    assert false, 'M3 opération vide acceptée';
  exception when invalid_parameter_value then null;
  end;
  assert (select count(*) from public.livres_librairie) = avant.l and (select count(*) from public.achats_librairie) = avant.a
     and (select coalesce(sum(quantite), 0) from public.stocks_librairie) = avant.s, 'M3 enregistrement partiel';
  raise notice 'OK  M3 : quantité 0, prix négatif, nom vide ou opération vide -> tout annulé (aucun livre, achat ni stock)';
end $$;

-- M4 : le même nom deux fois dans une opération -> deux livres, chacun avec son prix et sa quantité
do $$
declare r record;
begin
  select * into r from public.enregistrer_achat_multiple_librairie('[
    {"nom": "TEST Double", "quantite": 1, "prix_achat_unitaire": 100},
    {"nom": "test  double", "quantite": 2, "prix_achat_unitaire": 120}
  ]');
  assert r.livres_crees = 2, 'M4 livres créés';
  assert (select string_agg(l.prix_vente || 'x' || s.quantite, ',' order by l.id) from public.livres_librairie l join public.stocks_librairie s on s.livre_id = l.id
           where public.normaliser_nom_livre(l.nom) = 'test double') = '100.00x1,120.00x2', 'M4 fiches';
  raise notice 'OK  M4 : même nom deux fois -> deux livres (100 × 1 et 120 × 2)';
end $$;

-- M5 : un livre réservé à un client du même nom n'est jamais touché
do $$
declare res bigint := (select id from t_livres where cle = 'r'); r record;
begin
  select * into r from public.enregistrer_achat_multiple_librairie('[{"nom": "TEST Réservé client", "quantite": 2, "prix_achat_unitaire": 300}]');
  assert r.livres_crees = 1, 'M5 livre de commerce non créé';
  assert (select quantite from public.stocks_librairie where livre_id = res) = 0 and (select reserve_client from public.livres_librairie where id = res), 'M5 livre réservé modifié';
  raise notice 'OK  M5 : un livre réservé à un client n''est pas touché (nouveau livre de commerce créé)';
end $$;

-- M6 : l'Entrepôt et les Bibliothèques des autres ne sont pas touchés
do $$
begin
  assert (select mouvements_autres_espaces = (select count(*) from public.mouvements_stock where systeme <> 'librairie')
             and stock_entrepot = (select coalesce(sum(quantite), 0) from public.stocks_entrepot)
             and stock_autres = (select coalesce(sum(quantite), 0) from public.stocks_autres) from t_ref), 'M6 autres espaces modifiés';
  raise notice 'OK  M6 : Entrepôt et Bibliothèques des autres inchangés (mouvements et stocks)';
end $$;

-- M7 : anon ne peut pas exécuter
set local role anon;
do $$
begin
  begin
    perform public.enregistrer_achat_multiple_librairie('[{"nom": "X", "quantite": 1, "prix_achat_unitaire": 1}]');
    assert false, 'M7 anon exécute';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK  M7 : anon ne peut pas enregistrer';
end $$;

rollback;
