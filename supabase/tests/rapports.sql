-- =====================================================================
-- DAR AL-TAYSIR — Tests : rapports de ventes (Ma librairie)
--
-- Exécution (base locale ou de développement, JAMAIS la production) :
--   psql "<url-de-connexion>" -v ON_ERROR_STOP=1 -f supabase/tests/rapports.sql
-- Transaction annulée à la fin : aucune donnée conservée. Rôle `authenticated`
-- (RLS comprise). Le script s'arrête à la première assertion échouée.
-- =====================================================================
\set ON_ERROR_STOP 1
begin;

-- R1 : bucket privé, PDF seulement, 50 Mo (migration 20261217090000)
do $$
begin
  assert (select not public and file_size_limit = 52428800 and allowed_mime_types = array['application/pdf']
          from storage.buckets where id = 'rapports'), 'R1 bucket rapports';
  raise notice 'OK  R1 : bucket « rapports » privé, PDF, 50 Mo';
end $$;

set local role authenticated;

create temp table t_ref as
select (select count(*) from public.ventes_librairie) as ventes,
       (select count(*) from public.details_ventes_librairie) as lignes;

-- R2 : création d'un rapport ; une période = un seul rapport
do $$
declare r bigint;
begin
  insert into public.rapports_librairie (date_debut, date_fin, pdf_chemin, chiffre_affaires, nombre_transactions, quantite_vendue)
    values ('2026-11-01', '2026-11-30', 'TEST_2026-11-01_2026-11-30.pdf', 1500, 3, 15) returning id into r;
  assert (select nombre_generations = 1 and date_regeneration is null from public.rapports_librairie where id = r), 'R2 valeurs par défaut';
  begin
    insert into public.rapports_librairie (date_debut, date_fin, pdf_chemin) values ('2026-11-01', '2026-11-30', 'TEST_autre.pdf');
    assert false, 'R2 doublon de période accepté';
  exception when unique_violation then null;
  end;
  begin
    insert into public.rapports_librairie (date_debut, date_fin, pdf_chemin) values ('2026-12-01', '2026-12-31', 'TEST_2026-11-01_2026-11-30.pdf');
    assert false, 'R2 doublon de fichier accepté';
  exception when unique_violation then null;
  end;
  -- Une autre période (même jour de début) reste possible
  insert into public.rapports_librairie (date_debut, date_fin, pdf_chemin) values ('2026-11-01', '2026-11-15', 'TEST_2026-11-01_2026-11-15.pdf');
  raise notice 'OK  R2 : un rapport par période et par fichier ; les autres périodes restent possibles';
end $$;

-- R3 : période et totaux cohérents
do $$
begin
  begin
    insert into public.rapports_librairie (date_debut, date_fin, pdf_chemin) values ('2026-11-30', '2026-11-01', 'TEST_inverse.pdf');
    assert false, 'R3 fin avant début acceptée';
  exception when check_violation then null;
  end;
  begin
    insert into public.rapports_librairie (date_debut, date_fin, pdf_chemin, chiffre_affaires) values ('2025-01-01', '2025-01-31', 'TEST_negatif.pdf', -1);
    assert false, 'R3 chiffre négatif accepté';
  exception when check_violation then null;
  end;
  -- Période d'un seul jour : autorisée
  insert into public.rapports_librairie (date_debut, date_fin, pdf_chemin) values ('2026-12-07', '2026-12-07', 'TEST_un_jour.pdf');
  raise notice 'OK  R3 : fin avant début et totaux négatifs refusés ; une période d''un jour est acceptée';
end $$;

-- R4 : régénération (mise à jour des totaux) ; la période ne change pas
do $$
declare r bigint;
begin
  select id into r from public.rapports_librairie where pdf_chemin = 'TEST_2026-11-01_2026-11-30.pdf';
  update public.rapports_librairie
     set chiffre_affaires = 1800, nombre_transactions = 4, quantite_vendue = 17, date_regeneration = now(), nombre_generations = nombre_generations + 1
   where id = r;
  assert (select chiffre_affaires = 1800 and nombre_generations = 2 and date_regeneration is not null from public.rapports_librairie where id = r), 'R4 régénération';
  begin
    update public.rapports_librairie set date_debut = '2026-10-01' where id = r;
    assert false, 'R4 période modifiée';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.rapports_librairie set date_generation = now() where id = r;
    assert false, 'R4 date de génération modifiée';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK  R4 : régénération sur la même ligne ; la période et la date de création ne changent pas';
end $$;

-- R5 : un rapport peut être supprimé (migration 20261217090000) ; les autres et les ventes restent
do $$
declare n bigint;
begin
  select count(*) into n from public.rapports_librairie;
  delete from public.rapports_librairie where pdf_chemin = 'TEST_un_jour.pdf';
  assert (select count(*) from public.rapports_librairie) = n - 1, 'R5 suppression';
  assert exists (select 1 from public.rapports_librairie where pdf_chemin = 'TEST_2026-11-01_2026-11-30.pdf'), 'R5 autre rapport supprimé';
  assert (select ventes = (select count(*) from public.ventes_librairie)
             and lignes = (select count(*) from public.details_ventes_librairie) from t_ref), 'R5 ventes modifiées';
  raise notice 'OK  R5 : suppression d''un seul rapport ; les autres rapports, les ventes et les lignes restent';
end $$;

-- R6 : anon n'a aucun accès
set local role anon;
do $$
begin
  begin
    perform 1 from public.rapports_librairie;
    assert false, 'R6 anon lit';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.rapports_librairie (date_debut, date_fin, pdf_chemin) values ('2024-01-01', '2024-01-31', 'TEST_anon.pdf');
    assert false, 'R6 anon crée';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.rapports_librairie;
    assert false, 'R6 anon supprime';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK  R6 : anon ne peut ni lire, ni créer, ni supprimer de rapport';
end $$;

rollback;
