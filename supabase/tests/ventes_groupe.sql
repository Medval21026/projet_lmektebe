-- =====================================================================
-- DAR AL-TAYSIR — Tests : vente par groupe (Ma librairie)
--
-- Exécution (base locale ou de développement, JAMAIS la production) :
--   psql "<url-de-connexion>" -v ON_ERROR_STOP=1 -f supabase/tests/ventes_groupe.sql
-- Transaction annulée à la fin : aucune donnée conservée. Rôle `authenticated`
-- (RLS comprise). Le script s'arrête à la première assertion échouée.
-- =====================================================================
\set ON_ERROR_STOP 1
begin;
set local role authenticated;

-- Deux livres de test avec du stock (ajustements), et un livre réservé à un client
create temp table t_livres (cle text primary key, id bigint);
grant select, insert on t_livres to authenticated;
do $$
declare a bigint; b bigint; r bigint;
begin
  insert into public.livres_librairie (nom, type, prix_vente) values ('TEST ألفية ابن مالك', 'petit', 300) returning id into a;
  insert into public.livres_librairie (nom, type, prix_vente, propriete) values ('TEST Riyad as-Salihin', 'grand', 1500, 'achete') returning id into b;
  insert into public.livres_librairie (nom, type, prix_vente, reserve_client) values ('TEST réservé', 'moyen', 500, true) returning id into r;
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite) values
    ('librairie', a, 'ajustement', 10), ('librairie', b, 'ajustement', 4), ('librairie', r, 'ajustement', 3);
  insert into t_livres values ('a', a), ('b', b), ('r', r);
end $$;

create temp table t_ref as
select (select count(*) from public.ventes_librairie)                         as ventes,
       (select count(*) from public.details_ventes_librairie)                 as lignes,
       (select count(*) from public.ventes_groupe_librairie)                  as groupes,
       (select count(*) from public.mouvements_stock)                         as mouvements,
       (select count(*) from public.mouvements_stock where systeme <> 'librairie') as mvt_autres_espaces;
grant select on t_ref to authenticated;

create function pg_temp.stock(p_cle text) returns integer language sql as
  $$ select s.quantite from public.stocks_librairie s join t_livres t on t.id = s.livre_id where t.cle = p_cle $$;
create function pg_temp.lignes(a integer, pa numeric, b integer, pb numeric) returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('livre_id', (select id from t_livres where cle = 'a'), 'quantite', a, 'prix_unitaire', pa),
    jsonb_build_object('livre_id', (select id from t_livres where cle = 'b'), 'quantite', b, 'prix_unitaire', pb)) $$;

-- G1 : 2 livres vendus au même client en UNE vente, prix modifiés, fiche inchangée
do $$
declare r record; d record;
begin
  select * into r from public.enregistrer_vente_groupe_librairie('  Ahmed Mohamed ', ' +222 22 33 44 55 ', pg_temp.lignes(3, 250, 2, 1400.5));
  assert r.reference ~ '^VG-\d{8}-\d{5}$', 'G1 référence ' || r.reference;
  assert r.reference = 'VG-' || to_char(r.date_vente at time zone 'UTC', 'YYYYMMDD') || '-' || lpad(r.vente_id::text, 5, '0'), 'G1 référence/vente';
  assert (select count(*) from public.ventes_librairie) = (select ventes from t_ref) + 1, 'G1 une seule vente';
  assert (select count(*) from public.details_ventes_librairie where vente_id = r.vente_id) = 2, 'G1 deux lignes';
  assert (select sum(quantite * prix_unitaire) from public.details_ventes_librairie where vente_id = r.vente_id) = 3 * 250 + 2 * 1400.5, 'G1 total';
  assert pg_temp.stock('a') = 7 and pg_temp.stock('b') = 2, 'G1 stocks ' || pg_temp.stock('a') || '/' || pg_temp.stock('b');
  assert (select prix_vente from public.livres_librairie where id = (select id from t_livres where cle = 'a')) = 300
     and (select prix_vente from public.livres_librairie where id = (select id from t_livres where cle = 'b')) = 1500, 'G1 prix de la fiche modifié';
  assert (select count(*) from public.mouvements_stock) = (select mouvements from t_ref) + 2, 'G1 deux mouvements de sortie';
  assert (select count(*) from public.mouvements_stock where systeme <> 'librairie') = (select mvt_autres_espaces from t_ref), 'G1 autre espace touché';
  select * into d from public.ventes_groupe_librairie where id = r.id;
  assert d.vente_id = r.vente_id and d.nom_client = 'Ahmed Mohamed' and d.telephone_client = '+222 22 33 44 55' and d.pdf_chemin is null, 'G1 client';
  raise notice 'OK  G1 : une vente, deux lignes, stock déduit, prix de la fiche inchangé, client et référence %', r.reference;
end $$;

-- G2 : stock insuffisant sur une ligne -> rien n'est enregistré
do $$
declare n_v bigint := (select count(*) from public.ventes_librairie); n_g bigint := (select count(*) from public.ventes_groupe_librairie);
begin
  begin
    perform public.enregistrer_vente_groupe_librairie('Mohamed Salem', null, pg_temp.lignes(1, 300, 5, 1500));
    assert false, 'G2 vente acceptée malgré le stock';
  exception when check_violation then null;
  end;
  assert (select count(*) from public.ventes_librairie) = n_v and (select count(*) from public.ventes_groupe_librairie) = n_g, 'G2 enregistré';
  assert pg_temp.stock('a') = 7 and pg_temp.stock('b') = 2, 'G2 stock modifié';
  raise notice 'OK  G2 : stock insuffisant -> aucune vente, aucun stock modifié';
end $$;

-- G3 : saisies refusées (nom vide, aucune ligne, quantité 0 ou décimale, prix négatif, prix absent, livre en double, livre réservé, livre inconnu)
do $$
declare n_v bigint := (select count(*) from public.ventes_librairie); cas jsonb; nom text; refus integer := 0;
  a bigint := (select id from t_livres where cle = 'a'); r bigint := (select id from t_livres where cle = 'r');
begin
  for nom, cas in values
    ('', pg_temp.lignes(1, 300, 1, 1500)),
    ('   ', pg_temp.lignes(1, 300, 1, 1500)),
    ('X', '[]'::jsonb),
    ('X', pg_temp.lignes(0, 300, 1, 1500)),
    ('X', pg_temp.lignes(1, 300, 1, 1500) || jsonb_build_array(jsonb_build_object('livre_id', a, 'quantite', 1.5, 'prix_unitaire', 1))),
    ('X', pg_temp.lignes(1, -1, 1, 1500)),
    ('X', jsonb_build_array(jsonb_build_object('livre_id', a, 'quantite', 1))),
    ('X', jsonb_build_array(jsonb_build_object('livre_id', a, 'quantite', 1, 'prix_unitaire', 1), jsonb_build_object('livre_id', a, 'quantite', 1, 'prix_unitaire', 1))),
    ('X', jsonb_build_array(jsonb_build_object('livre_id', r, 'quantite', 1, 'prix_unitaire', 1))),
    ('X', jsonb_build_array(jsonb_build_object('livre_id', -1, 'quantite', 1, 'prix_unitaire', 1)))
  loop
    begin
      perform public.enregistrer_vente_groupe_librairie(nom, null, cas);
      raise exception 'G3 accepté : % %', nom, cas;
    exception when invalid_parameter_value or foreign_key_violation or unique_violation then refus := refus + 1;
    end;
  end loop;
  assert refus = 10, 'G3 refus ' || refus;
  assert (select count(*) from public.ventes_librairie) = n_v, 'G3 vente créée';
  raise notice 'OK  G3 : 10 saisies invalides refusées, aucune vente';
end $$;

-- G4 : PDF attaché une seule fois ; client, référence et vente définitifs ; aucune suppression
do $$
declare g bigint := (select max(id) from public.ventes_groupe_librairie);
begin
  update public.ventes_groupe_librairie set pdf_chemin = 'VG-test.pdf', pdf_date = now() where id = g;
  assert (select pdf_chemin from public.ventes_groupe_librairie where id = g) = 'VG-test.pdf', 'G4 PDF non attaché';
  -- 2e PDF : refusé (0 ligne visible pour la politique du PDF, ou refus du trigger
  -- depuis la politique de retrait 20261215090000) ; le PDF reste le même
  begin
    update public.ventes_groupe_librairie set pdf_chemin = 'autre.pdf', pdf_date = now() where id = g;
  exception when check_violation then null;
  end;
  assert (select pdf_chemin from public.ventes_groupe_librairie where id = g) = 'VG-test.pdf', 'G4 PDF remplacé';
  begin
    update public.ventes_groupe_librairie set nom_client = 'Autre' where id = g;
    assert false, 'G4 nom modifié';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.ventes_groupe_librairie where id = g;
    assert false, 'G4 supprimé';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK  G4 : PDF ajouté une fois, client non modifiable, aucune suppression';
end $$;

-- G5 : même avec tous les droits (service_role), le client et le PDF restent définitifs
reset role;
do $$
declare g bigint := (select max(id) from public.ventes_groupe_librairie);
begin
  begin
    update public.ventes_groupe_librairie set nom_client = 'Autre' where id = g;
    assert false, 'G5 nom modifié';
  exception when check_violation then null;
  end;
  begin
    update public.ventes_groupe_librairie set pdf_chemin = 'autre.pdf' where id = g;
    assert false, 'G5 PDF remplacé';
  exception when check_violation then null;
  end;
  begin
    delete from public.ventes_groupe_librairie where id = g;
    assert false, 'G5 supprimé';
  exception when others then null;
  end;
  assert (select count(*) from public.ventes_groupe_librairie where id = g) = 1, 'G5 ligne disparue';
  raise notice 'OK  G5 : ligne protégée par trigger (modification du client, du PDF et suppression refusées)';
end $$;

-- G7 : retrait d'un PDF (une seule fois, sur un PDF existant ; la vente reste)
do $$
declare
  g bigint := (select max(id) from public.ventes_groupe_librairie);
  v bigint := (select vente_id from public.ventes_groupe_librairie where id = g);
  lignes int := (select count(*) from public.details_ventes_librairie where vente_id = v);
begin
  if (select pdf_chemin from public.ventes_groupe_librairie where id = g) is null then
    update public.ventes_groupe_librairie set pdf_chemin = 'G7.pdf', pdf_date = now() where id = g;
  end if;
  update public.ventes_groupe_librairie set date_retrait = now() where id = g;
  assert (select date_retrait from public.ventes_groupe_librairie where id = g) is not null, 'G7 retrait non posé';
  begin
    update public.ventes_groupe_librairie set date_retrait = null where id = g;
    assert false, 'G7 retrait annulé';
  exception when check_violation then null;
  end;
  assert (select count(*) from public.details_ventes_librairie where vente_id = v) = lignes and lignes > 0, 'G7 lignes de vente touchées';
  begin
    insert into public.ventes_groupe_librairie (vente_id, reference, nom_client, date_retrait)
      values (-1, 'X', 'X', now());
    assert false, 'G7 retrait sans PDF';
  exception when check_violation or foreign_key_violation then null;
  end;
  raise notice 'OK  G7 : retrait du PDF posé une fois, définitif ; la vente et ses lignes restent';
end $$;

-- G6 : anon n'a aucun accès
set local role anon;
do $$
begin
  begin
    perform public.enregistrer_vente_groupe_librairie('X', null, '[{"livre_id":1,"quantite":1,"prix_unitaire":1}]');
    assert false, 'G6 anon exécute';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.ventes_groupe_librairie;
    assert false, 'G6 anon lit';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK  G6 : anon ne peut ni vendre ni lire les ventes par groupe';
end $$;

rollback;
