-- =====================================================================
-- DAR AL-TAYSIR — Tests des scénarios métier
--
-- Exécution (base locale ou de développement, JAMAIS la production) :
--   psql "<url-de-connexion>" -v ON_ERROR_STOP=1 -f supabase/tests/scenarios_metier.sql
-- Tout se déroule dans une transaction annulée à la fin : aucune donnée
-- n'est conservée. Les tests s'exécutent avec le rôle `authenticated`
-- pour vérifier aussi les politiques RLS.
-- Le script s'arrête à la première assertion échouée.
-- =====================================================================
\set ON_ERROR_STOP 1
begin;
set local role authenticated;

-- Catégories : propres à chaque espace, 7 catégories initiales (migration 20261208090100)
do $$
declare espace text; n integer;
begin
  foreach espace in array array['entrepot', 'librairie', 'autres'] loop
    execute format('select count(*) from public.categories_%s where nom_ar is not null and nom_fr is not null', espace) into n;
    assert n = 7, format('C1 %s : %s catégories initiales bilingues au lieu de 7', espace, n);
  end loop;
  assert (select nom_ar from public.categories_librairie where nom_fr = 'Hadith et ses sciences') = 'الحديث وعلومه', 'C1 traduction';
  raise notice 'OK  C1 : 7 catégories initiales AR/FR dans chacun des 3 espaces';
end $$;

-- C2 : doublons refusés (casse et espaces superflus ignorés), noms normalisés
do $$
begin
  begin
    insert into public.categories_librairie (nom_fr) values ('   fIQH  ');
    raise exception 'ECHEC C2 : doublon « fIQH » accepté';
  exception when unique_violation then null;
  end;
  begin
    insert into public.categories_librairie (nom_ar) values (' الفقه ');
    raise exception 'ECHEC C2 : doublon arabe accepté';
  exception when unique_violation then null;
  end;
  insert into public.categories_librairie (nom_fr) values ('  Grammaire    arabe  ');
  assert exists (select 1 from public.categories_librairie where nom_fr = 'Grammaire arabe' and nom_ar is null), 'C2 normalisation';
  begin
    insert into public.categories_librairie (nom_ar, nom_fr) values ('   ', null);
    raise exception 'ECHEC C2 : catégorie sans nom acceptée';
  exception when check_violation then null;
  end;
  raise notice 'OK  C2 : doublons refusés (casse/espaces), noms normalisés, nom obligatoire';
end $$;

-- C3 : indépendance des espaces
do $$
begin
  assert not exists (select 1 from public.categories_entrepot where nom_fr = 'Grammaire arabe'), 'C3 catégorie visible dans l''entrepôt';
  assert not exists (select 1 from public.categories_autres where nom_fr = 'Grammaire arabe'), 'C3 catégorie visible chez les autres';
  insert into public.categories_entrepot (nom_fr) values ('Grammaire arabe'); -- même nom autorisé dans un autre espace
  raise notice 'OK  C3 : une catégorie ajoutée en librairie n''apparaît pas dans les autres espaces';
end $$;

-- C4 : un livre ne peut utiliser qu'une catégorie de son propre espace
do $$
declare v_id bigint := (select id from public.categories_entrepot where nom_fr = 'Grammaire arabe');
begin
  assert not exists (select 1 from public.categories_librairie where id = v_id), 'C4 précondition';
  begin
    insert into public.livres_librairie (nom, categorie_id, type, prix_vente) values ('Livre C4', v_id, 'petit', 10);
    raise exception 'ECHEC C4 : catégorie d''un autre espace acceptée';
  exception when foreign_key_violation then null;
  end;
  raise notice 'OK  C4 : catégorie d''un autre espace refusée (clé étrangère)';
end $$;

-- Test 1 : livre dans l'entrepôt
insert into public.livres_entrepot (nom, categorie_id, type, image_url, prix_vente)
select 'Riyad as-Salihin', id, 'moyen', 'entrepot/riyad.jpg', 300 from public.categories_entrepot where nom_fr = 'Hadith et ses sciences';

-- Test 2 : même livre dans ma librairie, prix et image différents
insert into public.livres_librairie (nom, categorie_id, type, image_url, prix_vente)
select 'Riyad as-Salihin', id, 'moyen', 'librairie/riyad-couverture-2.jpg', 350 from public.categories_librairie where nom_fr = 'Hadith et ses sciences';

-- Test 3 : même livre chez une autre bibliothèque (commission 20 %)
insert into public.bibliotheques_autres (nom, telephone, adresse, pourcentage_commission)
values ('Bibliothèque Test A', '+222 00 00 00 00', 'Nouakchott', 20),
       ('Bibliothèque Test B', null, null, 10);
insert into public.livres_autres (nom, categorie_id, type, image_url, prix_vente, bibliotheque_id)
select 'Riyad as-Salihin', c.id, 'grand', 'autres/riyad.jpg', 100, b.id
from public.categories_autres c, public.bibliotheques_autres b
where c.nom_fr = 'Hadith et ses sciences' and b.nom = 'Bibliothèque Test A';

do $$
begin
  assert (select count(*) from public.livres_entrepot  where nom = 'Riyad as-Salihin') = 1, 'T1 livre entrepôt absent';
  assert (select prix_vente from public.livres_librairie where nom = 'Riyad as-Salihin') = 350, 'T2 prix librairie incorrect';
  assert (select image_url from public.livres_librairie where nom = 'Riyad as-Salihin') <> (select image_url from public.livres_entrepot where nom = 'Riyad as-Salihin'), 'T2 images identiques';
  assert (select count(*) from public.livres_autres where nom = 'Riyad as-Salihin') = 1, 'T3 livre autres absent';
  -- Une ligne de stock à 0 a été créée automatiquement dans chaque espace
  assert (select quantite from public.stocks_entrepot  s join public.livres_entrepot  l on l.id = s.livre_id where l.nom = 'Riyad as-Salihin') = 0, 'stock initial entrepôt';
  assert (select quantite from public.stocks_librairie s join public.livres_librairie l on l.id = s.livre_id where l.nom = 'Riyad as-Salihin') = 0, 'stock initial librairie';
  assert (select quantite from public.stocks_autres    s join public.livres_autres    l on l.id = s.livre_id where l.nom = 'Riyad as-Salihin') = 0, 'stock initial autres';
  raise notice 'OK  T1-T3 : livre créé indépendamment dans les 3 espaces (stocks initiaux à 0)';
end $$;

-- Test 4 : achat entrepôt (500) + achat librairie (100)
do $$
declare
  v_e bigint := (select id from public.livres_entrepot  where nom = 'Riyad as-Salihin');
  v_l bigint := (select id from public.livres_librairie where nom = 'Riyad as-Salihin');
begin
  perform public.enregistrer_achat_entrepot(jsonb_build_array(jsonb_build_object('livre_id', v_e, 'quantite', 500, 'prix_achat_unitaire', 200)));
  perform public.enregistrer_achat_librairie(jsonb_build_array(jsonb_build_object('livre_id', v_l, 'quantite', 100, 'prix_achat_unitaire', 210)));
  assert (select quantite from public.stocks_entrepot  where livre_id = v_e) = 500, 'T4 stock entrepôt <> 500';
  assert (select quantite from public.stocks_librairie where livre_id = v_l) = 100, 'T4 stock librairie <> 100';
  assert (select prix_achat_unitaire from public.details_achats_entrepot where livre_id = v_e) = 200, 'T4 prix achat non conservé';
  raise notice 'OK  T4 : achat entrepôt 500 ex. à 200 MRU (et achat librairie 100 ex.)';
end $$;

-- Tests 5 et 6 : vente de 20 ex. en librairie, les autres stocks ne bougent pas
do $$
declare
  v_e bigint := (select id from public.livres_entrepot  where nom = 'Riyad as-Salihin');
  v_l bigint := (select id from public.livres_librairie where nom = 'Riyad as-Salihin');
  v_a bigint := (select id from public.livres_autres    where nom = 'Riyad as-Salihin');
  v_vente bigint;
begin
  v_vente := public.enregistrer_vente_librairie(jsonb_build_array(jsonb_build_object('livre_id', v_l, 'quantite', 20)));
  assert (select quantite from public.stocks_librairie where livre_id = v_l) = 80, 'T5 stock librairie <> 80';
  assert (select prix_unitaire from public.details_ventes_librairie where vente_id = v_vente) = 350, 'T5 prix par défaut <> prix librairie';
  assert (select quantite from public.stocks_entrepot where livre_id = v_e) = 500, 'T6 stock entrepôt modifié !';
  assert (select quantite from public.stocks_autres   where livre_id = v_a) = 0,   'T6 stock autres modifié !';
  raise notice 'OK  T5 : vente librairie de 20 ex. au prix librairie (350) -> stock librairie 80';
  raise notice 'OK  T6 : stock entrepôt toujours 500, stock autres toujours 0';
end $$;

-- Test 7 : dépôt de 30 ex. par la bibliothèque A
do $$
declare
  v_a   bigint := (select id from public.livres_autres where nom = 'Riyad as-Salihin');
  v_bib bigint := (select id from public.bibliotheques_autres where nom = 'Bibliothèque Test A');
begin
  perform public.enregistrer_depot_autres(v_bib, jsonb_build_array(jsonb_build_object('livre_id', v_a, 'quantite', 30)));
  assert (select quantite from public.stocks_autres where livre_id = v_a) = 30, 'T7 stock autres <> 30';
  assert (select quantite from public.stocks_entrepot s join public.livres_entrepot l on l.id = s.livre_id where l.nom = 'Riyad as-Salihin') = 500, 'T7 entrepôt modifié';
  raise notice 'OK  T7 : dépôt de 30 ex. -> stock autres 30, entrepôt inchangé';
end $$;

-- Test 8 : vente de 2 ex. à 100 MRU avec commission 20 %
do $$
declare
  v_a bigint := (select id from public.livres_autres where nom = 'Riyad as-Salihin');
  v_vente bigint;
  r record;
begin
  v_vente := public.enregistrer_vente_livres_autres(jsonb_build_array(jsonb_build_object('livre_id', v_a, 'quantite', 2)));
  select * into r from public.details_ventes_livres_autres where vente_id = v_vente;
  assert r.pourcentage_commission = 20, 'T8 taux <> 20';
  assert r.montant_total = 200 and r.montant_commission = 40 and r.montant_proprietaire = 160, 'T8 montants incorrects';
  assert (select quantite from public.stocks_autres where livre_id = v_a) = 28, 'T8 stock autres <> 28';
  raise notice 'OK  T8 : 2 x 100 MRU à 20 %% -> commission 40, propriétaire 160, stock autres 28';
end $$;

-- Test 9 : commission passe à 25 %, l'ancienne vente garde 20 %
do $$
declare
  v_a bigint := (select id from public.livres_autres where nom = 'Riyad as-Salihin');
  v_vente bigint;
begin
  update public.bibliotheques_autres set pourcentage_commission = 25 where nom = 'Bibliothèque Test A';
  v_vente := public.enregistrer_vente_livres_autres(jsonb_build_array(jsonb_build_object('livre_id', v_a, 'quantite', 1)));
  assert (select pourcentage_commission from public.details_ventes_livres_autres where vente_id = v_vente) = 25, 'T9 nouvelle vente <> 25';
  assert (select montant_commission from public.details_ventes_livres_autres where vente_id = v_vente) = 25, 'T9 commission nouvelle vente <> 25';
  assert (select count(*) from public.details_ventes_livres_autres where pourcentage_commission = 20 and montant_commission = 40) = 1, 'T9 ancienne vente modifiée !';
  assert (select total_du_proprietaire from public.soldes_bibliotheques_autres where nom = 'Bibliothèque Test A') = 235, 'T9 solde dû <> 160 + 75';
  raise notice 'OK  T9 : nouvelle vente à 25 %%, ancienne vente conserve 20 %% (40 MRU) ; dû au propriétaire = 235';
end $$;

-- Règlement partiel au propriétaire
insert into public.reglements_bibliotheques_autres (bibliotheque_id, montant)
select id, 100 from public.bibliotheques_autres where nom = 'Bibliothèque Test A';
do $$
begin
  assert (select solde_restant from public.soldes_bibliotheques_autres where nom = 'Bibliothèque Test A') = 135, 'solde restant <> 135';
  raise notice 'OK  Règlement de 100 MRU -> solde restant 135';
end $$;

-- Test 10 : mouvements des trois espaces, cohérents avec les stocks
do $$
declare
  v_ecarts integer;
begin
  assert (select count(*) from public.mouvements_stock where systeme = 'entrepot')  = 1, 'T10 mouvements entrepôt <> 1';
  assert (select count(*) from public.mouvements_stock where systeme = 'librairie') = 2, 'T10 mouvements librairie <> 2';
  assert (select count(*) from public.mouvements_stock where systeme = 'autres')    = 3, 'T10 mouvements autres <> 3';
  -- Recalcul du stock à partir des mouvements, espace par espace
  select count(*) into v_ecarts from (
    select 'entrepot' as sys, s.livre_id, s.quantite,
           coalesce(sum(case m.type_mouvement when 'sortie' then -m.quantite else m.quantite end), 0) as calc
    from public.stocks_entrepot s left join public.mouvements_stock m on m.livre_entrepot_id = s.livre_id group by 1, 2, 3
    union all
    select 'librairie', s.livre_id, s.quantite,
           coalesce(sum(case m.type_mouvement when 'sortie' then -m.quantite else m.quantite end), 0)
    from public.stocks_librairie s left join public.mouvements_stock m on m.livre_librairie_id = s.livre_id group by 1, 2, 3
    union all
    select 'autres', s.livre_id, s.quantite,
           coalesce(sum(case m.type_mouvement when 'sortie' then -m.quantite else m.quantite end), 0)
    from public.stocks_autres s left join public.mouvements_stock m on m.livre_autre_id = s.livre_id group by 1, 2, 3
  ) x where x.quantite <> x.calc;
  assert v_ecarts = 0, 'T10 stock incohérent avec les mouvements';
  raise notice 'OK  T10 : 1 mouvement entrepôt, 2 librairie, 3 autres ; stocks = somme des mouvements';
end $$;

-- ---------------------------------------------------------------------
-- Tests de robustesse
-- ---------------------------------------------------------------------

-- R1 : ajustement manuel (inventaire : -5 à l'entrepôt)
do $$
declare v_e bigint := (select id from public.livres_entrepot where nom = 'Riyad as-Salihin');
begin
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite) values ('entrepot', v_e, 'ajustement', -5);
  assert (select quantite from public.stocks_entrepot where livre_id = v_e) = 495, 'R1 ajustement';
  assert (select quantite from public.stocks_librairie s join public.livres_librairie l on l.id = s.livre_id where l.nom = 'Riyad as-Salihin') = 80, 'R1 librairie modifiée';
  raise notice 'OK  R1 : ajustement -5 entrepôt -> 495 (librairie toujours 80)';
end $$;

-- Q1 : « Ajuster la quantité » de Ma librairie (même insertion que ajusterQuantiteLibrairie) :
--      la quantité visée devient le stock, seul cet espace bouge, l'historique garde l'écart,
--      et un ajustement qui rendrait le stock négatif est refusé (23514) sans rien changer.
do $$
declare
  v_l bigint := (select id from public.livres_librairie where nom = 'Riyad as-Salihin');
  v_e bigint := (select id from public.livres_entrepot  where nom = 'Riyad as-Salihin');
  v_stock_e integer := (select quantite from public.stocks_entrepot where livre_id = v_e);
  v_cible integer := 120;
  v_delta integer := v_cible - (select quantite from public.stocks_librairie where livre_id = v_l);
begin
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite) values ('librairie', v_l, 'ajustement', v_delta);
  assert (select quantite from public.stocks_librairie where livre_id = v_l) = v_cible, 'Q1 quantité visée non atteinte';
  assert (select quantite from public.stocks_entrepot where livre_id = v_e) = v_stock_e, 'Q1 entrepôt modifié';
  assert (select quantite from public.mouvements_stock where livre_librairie_id = v_l order by id desc limit 1) = v_delta, 'Q1 historique';
  begin
    insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite) values ('librairie', v_l, 'ajustement', -(v_cible + 1));
    raise exception 'ECHEC Q1 : stock négatif accepté';
  exception when check_violation then null;
  end;
  assert (select quantite from public.stocks_librairie where livre_id = v_l) = v_cible, 'Q1 stock modifié par un ajustement refusé';
  -- retour à la quantité précédente pour la suite des tests
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite) values ('librairie', v_l, 'ajustement', -v_delta);
  raise notice 'OK  Q1 : ajuster la quantité (librairie) -> %, écart % historisé, négatif refusé, entrepôt inchangé', v_cible, v_delta;
end $$;

-- V1 : bouton « Vendre » de Ma librairie (même appel que vendreLivreLibrairie) :
--      vente à un prix SUPÉRIEUR au prix du livre -> prix figé sur la ligne,
--      stock diminué, chiffres du tableau de bord (exemplaires vendus, CA) à jour.
do $$
declare
  v_l bigint := (select id from public.livres_librairie where nom = 'Riyad as-Salihin');
  v_prix_livre numeric := (select prix_vente from public.livres_librairie where nom = 'Riyad as-Salihin');
  v_stock integer := (select quantite from public.stocks_librairie where livre_id = v_l);
  v_vendus bigint := (select coalesce(sum(quantite), 0) from public.details_ventes_librairie);
  v_ca numeric := (select coalesce(sum(quantite * prix_unitaire), 0) from public.details_ventes_librairie);
  v_vente bigint;
begin
  v_vente := public.enregistrer_vente_librairie(jsonb_build_array(
    jsonb_build_object('livre_id', v_l, 'quantite', 2, 'prix_unitaire', v_prix_livre + 50)));
  assert (select prix_unitaire from public.details_ventes_librairie where vente_id = v_vente) = v_prix_livre + 50, 'V1 prix saisi non conservé';
  assert (select quantite from public.stocks_librairie where livre_id = v_l) = v_stock - 2, 'V1 stock non diminué';
  assert (select sum(quantite) from public.details_ventes_librairie) = v_vendus + 2, 'V1 exemplaires vendus';
  assert (select sum(quantite * prix_unitaire) from public.details_ventes_librairie) = v_ca + 2 * (v_prix_livre + 50), 'V1 chiffre d''affaires';
  assert (select type_mouvement from public.mouvements_stock where livre_librairie_id = v_l order by id desc limit 1) = 'sortie', 'V1 mouvement de sortie';
  -- retour au stock précédent pour la suite des tests
  insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite) values ('librairie', v_l, 'ajustement', 2);
  raise notice 'OK  V1 : vente de 2 ex. à % (prix du livre %) -> prix figé, stock -2, ventes et CA à jour', v_prix_livre + 50, v_prix_livre;
end $$;

-- R2 : survente refusée, et la vente entière est annulée (atomicité)
do $$
declare
  v_l bigint := (select id from public.livres_librairie where nom = 'Riyad as-Salihin');
  v_nb_ventes bigint := (select count(*) from public.ventes_librairie);
begin
  insert into public.livres_librairie (nom, categorie_id, type, prix_vente)
  select 'Livre sans stock', id, 'petit', 50 from public.categories_librairie where nom_fr = 'Hadith et ses sciences';
  begin
    perform public.enregistrer_vente_librairie(jsonb_build_array(
      jsonb_build_object('livre_id', v_l, 'quantite', 5),
      jsonb_build_object('livre_id', (select id from public.livres_librairie where nom = 'Livre sans stock'), 'quantite', 1)));
    raise exception 'ECHEC R2 : survente acceptée';
  exception when check_violation then null;
  end;
  assert (select quantite from public.stocks_librairie where livre_id = v_l) = 80, 'R2 première ligne non annulée';
  assert (select count(*) from public.ventes_librairie) = v_nb_ventes, 'R2 en-tête de vente non annulé';
  raise notice 'OK  R2 : survente refusée, vente entière annulée (stock librairie toujours 80)';
end $$;

-- R3 : mouvement vers un livre inexistant dans l'espace indiqué
do $$
declare v_max bigint := (select max(id) from public.livres_librairie);
begin
  -- v_max existe en librairie mais pas à l'entrepôt (1 seul livre entrepôt)
  assert not exists (select 1 from public.livres_entrepot where id = v_max), 'R3 précondition';
  begin
    insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite) values ('entrepot', v_max, 'ajustement', 1);
    raise exception 'ECHEC R3 : mouvement vers un livre d''un autre espace accepté';
  exception when foreign_key_violation then null;
  end;
  raise notice 'OK  R3 : mouvement référençant un livre absent de l''espace refusé (clé étrangère)';
end $$;

-- R4 : un utilisateur ne peut pas insérer lui-même une entrée/sortie
do $$
declare v_e bigint := (select id from public.livres_entrepot where nom = 'Riyad as-Salihin');
begin
  begin
    insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite) values ('entrepot', v_e, 'sortie', 1);
    raise exception 'ECHEC R4 : sortie manuelle acceptée';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK  R4 : entrée/sortie manuelle refusée par la RLS (seuls les ajustements sont permis)';
end $$;

-- R5 : stocks non modifiables directement
do $$
begin
  begin
    update public.stocks_entrepot set quantite = 9999;
    raise exception 'ECHEC R5 : mise à jour directe du stock acceptée';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK  R5 : modification directe des stocks refusée';
end $$;

-- R6 : dépôt d'un livre appartenant à une autre bibliothèque
do $$
declare
  v_a    bigint := (select id from public.livres_autres where nom = 'Riyad as-Salihin'); -- appartient à A
  v_bibB bigint := (select id from public.bibliotheques_autres where nom = 'Bibliothèque Test B');
begin
  begin
    perform public.enregistrer_depot_autres(v_bibB, jsonb_build_array(jsonb_build_object('livre_id', v_a, 'quantite', 3)));
    raise exception 'ECHEC R6 : dépôt d''un livre d''une autre bibliothèque accepté';
  exception when foreign_key_violation then null;
  end;
  raise notice 'OK  R6 : dépôt d''un livre d''un autre propriétaire refusé';
end $$;

-- R7 : propriétaire d'un livre déjà vendu non modifiable
do $$
declare v_bibB bigint := (select id from public.bibliotheques_autres where nom = 'Bibliothèque Test B');
begin
  begin
    update public.livres_autres set bibliotheque_id = v_bibB where nom = 'Riyad as-Salihin';
    raise exception 'ECHEC R7 : changement de propriétaire accepté';
  exception when foreign_key_violation then null;
  end;
  raise notice 'OK  R7 : changement de propriétaire d''un livre déjà déposé/vendu refusé';
end $$;

-- R8 : quantités négatives / nulles refusées
do $$
declare v_e bigint := (select id from public.livres_entrepot where nom = 'Riyad as-Salihin');
begin
  begin
    perform public.enregistrer_achat_entrepot(jsonb_build_array(jsonb_build_object('livre_id', v_e, 'quantite', -3, 'prix_achat_unitaire', 10)));
    raise exception 'ECHEC R8 : quantité négative acceptée';
  exception when check_violation then null;
  end;
  raise notice 'OK  R8 : quantité négative refusée';
end $$;

-- R9 : historique définitif (même pour un rôle qui contourne la RLS)
reset role;
do $$
begin
  begin
    update public.details_ventes_livres_autres set pourcentage_commission = 25;
    raise exception 'ECHEC R9 : ligne de vente modifiée';
  exception when sqlstate 'DT001' then null;
  end;
  begin
    delete from public.mouvements_stock;
    raise exception 'ECHEC R9 : mouvements supprimés';
  exception when sqlstate 'DT001' then null;
  end;
  raise notice 'OK  R9 : lignes de vente et mouvements non modifiables / non supprimables';
end $$;

-- R10 : le rôle anonyme n'a aucun accès
set local role anon;
do $$
begin
  begin
    perform 1 from public.livres_entrepot;
    raise exception 'ECHEC R10 : anon peut lire les livres';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK  R10 : accès anonyme refusé';
end $$;
reset role;

-- Récapitulatif --------------------------------------------------------
select 'entrepot' as espace, l.nom, s.quantite from public.stocks_entrepot s join public.livres_entrepot l on l.id = s.livre_id
union all
select 'librairie', l.nom, s.quantite from public.stocks_librairie s join public.livres_librairie l on l.id = s.livre_id
union all
select 'autres', l.nom, s.quantite from public.stocks_autres s join public.livres_autres l on l.id = s.livre_id
order by 1, 2;

select systeme, livre_id, type_mouvement, quantite from public.mouvements_stock order by id;

select nom, pourcentage_commission as taux_actuel from public.bibliotheques_autres order by id;
select d.vente_id, d.quantite, d.prix_unitaire, d.pourcentage_commission, d.montant_commission, d.montant_proprietaire
from public.details_ventes_livres_autres d order by d.id;

rollback;
