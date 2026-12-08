-- =====================================================================
-- DAR AL-TAYSIR — Tests : suppression des livres ajoutés par groupe
--
-- Exécution (base locale ou de développement, JAMAIS la production) :
--   psql "<url-de-connexion>" -v ON_ERROR_STOP=1 -f supabase/tests/suppression_ajout_groupe.sql
-- Transaction annulée à la fin : aucune donnée conservée. Rôle `authenticated`.
-- =====================================================================
\set ON_ERROR_STOP 1
begin;
set local role authenticated;

create temp table t_ids (cle text primary key, id bigint);
grant select, insert on t_ids to authenticated;

-- Un achat de 2 livres par l'ajout multiple + un livre ordinaire avec du stock
do $$
declare r record; a bigint; b bigint; n bigint;
begin
  select * into r from public.enregistrer_achat_multiple_librairie('[
    {"nom": "TEST Groupe A", "quantite": 4, "prix_achat_unitaire": 200},
    {"nom": "TEST Groupe B", "quantite": 3, "prix_achat_unitaire": 300}]');
  select id into a from public.livres_librairie where nom = 'TEST Groupe A';
  select id into b from public.livres_librairie where nom = 'TEST Groupe B';
  insert into public.livres_librairie (nom, type, prix_vente, propriete) values ('TEST Ordinaire', 'petit', 100, 'achete') returning id into n;
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite) values ('librairie', n, 'ajustement', 5);
  insert into t_ids values ('achat', r.achat_id), ('a', a), ('b', b), ('n', n);
  assert (select bool_and(ajout_groupe) from public.livres_librairie where id in (a, b)), 'S0 marque ajout_groupe absente';
  assert not (select ajout_groupe from public.livres_librairie where id = n), 'S0 livre ordinaire marqué';
end $$;

create temp table t_ref as
select (select count(*) from public.ventes_librairie) ventes, (select count(*) from public.details_ventes_librairie) lignes_ventes,
       (select count(*) from public.mouvements_stock where systeme <> 'librairie') mvts_autres;
grant select on t_ref to authenticated;

-- S1 : supprimer A -> ses mouvements, sa ligne d'achat, son stock et le livre ; l'achat reste (B y est encore)
do $$
declare a bigint := (select id from t_ids where cle = 'a'); b bigint := (select id from t_ids where cle = 'b');
        achat bigint := (select id from t_ids where cle = 'achat');
begin
  perform public.supprimer_livre_ajout_groupe_librairie(a);
  assert not exists (select 1 from public.livres_librairie where id = a), 'S1 livre';
  assert not exists (select 1 from public.stocks_librairie where livre_id = a), 'S1 stock';
  assert not exists (select 1 from public.mouvements_stock where livre_librairie_id = a), 'S1 mouvements';
  assert not exists (select 1 from public.details_achats_librairie where livre_id = a), 'S1 ligne d''achat';
  assert exists (select 1 from public.achats_librairie where id = achat), 'S1 achat supprimé alors que B y est';
  assert (select quantite from public.stocks_librairie where livre_id = b) = 3
     and (select count(*) from public.details_achats_librairie where achat_id = achat) = 1, 'S1 livre B touché';
  raise notice 'OK  S1 : livre A supprimé (mouvement, ligne d''achat, stock) ; achat conservé pour B, B intact';
end $$;

-- S2 : supprimer B -> l'achat devenu vide est supprimé aussi
do $$
declare achat bigint := (select id from t_ids where cle = 'achat');
begin
  perform public.supprimer_livre_ajout_groupe_librairie((select id from t_ids where cle = 'b'));
  assert not exists (select 1 from public.achats_librairie where id = achat), 'S2 achat vide conservé';
  raise notice 'OK  S2 : dernier livre supprimé -> achat vide supprimé';
end $$;

-- S3 : un livre ajouté par groupe puis vendu ne peut pas être supprimé ; rien n'est effacé
do $$
declare r record; c bigint; v bigint;
begin
  select * into r from public.enregistrer_achat_multiple_librairie('[{"nom": "TEST Groupe vendu", "quantite": 5, "prix_achat_unitaire": 100}]');
  select id into c from public.livres_librairie where nom = 'TEST Groupe vendu';
  v := public.enregistrer_vente_librairie(jsonb_build_array(jsonb_build_object('livre_id', c, 'quantite', 1, 'prix_unitaire', 100)));
  begin
    perform public.supprimer_livre_ajout_groupe_librairie(c);
    assert false, 'S3 livre vendu supprimé';
  exception when sqlstate 'DT002' then null;
  end;
  assert exists (select 1 from public.livres_librairie where id = c)
     and (select count(*) from public.mouvements_stock where livre_librairie_id = c) = 2
     and exists (select 1 from public.details_achats_librairie where livre_id = c)
     and exists (select 1 from public.details_ventes_librairie where vente_id = v), 'S3 historique modifié';
  raise notice 'OK  S3 : livre déjà vendu -> refusé, achat, vente et mouvements intacts';
end $$;

-- S4 : un livre ordinaire (non ajouté par groupe) est refusé
do $$
begin
  begin
    perform public.supprimer_livre_ajout_groupe_librairie((select id from t_ids where cle = 'n'));
    assert false, 'S4 livre ordinaire supprimé';
  exception when object_not_in_prerequisite_state then null;
  end;
  assert (select count(*) from public.mouvements_stock where livre_librairie_id = (select id from t_ids where cle = 'n')) = 1, 'S4 mouvement effacé';
  raise notice 'OK  S4 : livre ordinaire -> refusé, son historique reste';
end $$;

-- S5 : la protection des lignes définitives reste active hors de la fonction
do $$
declare c bigint := (select id from public.livres_librairie where nom = 'TEST Groupe vendu');
begin
  begin
    delete from public.details_achats_librairie where livre_id = c;
    assert false, 'S5 suppression directe d''une ligne d''achat';
  exception when insufficient_privilege or sqlstate 'DT001' then null;
  end;
  begin
    delete from public.mouvements_stock where livre_librairie_id = c;
    assert false, 'S5 suppression directe d''un mouvement';
  exception when insufficient_privilege or sqlstate 'DT001' then null;
  end;
  begin
    update public.details_ventes_librairie set quantite = 2 where livre_id = c;
    assert false, 'S5 vente modifiée';
  exception when insufficient_privilege or sqlstate 'DT001' then null;
  end;
  assert (select ventes = (select count(*) from public.ventes_librairie) - 1 and lignes_ventes = (select count(*) from public.details_ventes_librairie) - 1
             and mvts_autres = (select count(*) from public.mouvements_stock where systeme <> 'librairie') from t_ref), 'S5 autres données touchées';
  raise notice 'OK  S5 : lignes d''achat, mouvements et ventes toujours protégés hors de la fonction ; autres espaces intacts';
end $$;

-- S6 : la protection ignore un réglage posé à la main pour un autre usage (table de ventes)
set local role postgres;
do $$
declare c bigint := (select id from public.livres_librairie where nom = 'TEST Groupe vendu');
begin
  perform set_config('dar.suppression_livre_groupe', c::text, true);
  begin
    delete from public.details_ventes_librairie where livre_id = c;
    assert false, 'S6 vente supprimée avec le réglage';
  exception when sqlstate 'DT001' then null;
  end;
  perform set_config('dar.suppression_livre_groupe', '', true);
  raise notice 'OK  S6 : même avec le réglage posé, une vente reste impossible à supprimer';
end $$;

-- S7 : anon ne peut pas supprimer
set local role anon;
do $$
begin
  begin
    perform public.supprimer_livre_ajout_groupe_librairie(1);
    assert false, 'S7 anon';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK  S7 : anon ne peut pas supprimer';
end $$;

rollback;
