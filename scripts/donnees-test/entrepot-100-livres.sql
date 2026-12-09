-- =====================================================================
-- DAR AL-TAYSIR — DONNÉES DE TEST : 100 livres dans l'ENTREPÔT
--
-- ⚠ UNIQUEMENT pour une base LOCALE (supabase start) : JAMAIS en production.
--   Ce fichier n'est PAS une migration (il n'est pas dans supabase/migrations)
--   et n'est jamais appliqué par « supabase db push ».
--
-- Exécution (base locale uniquement) :
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 \
--        -c "set app.donnees_test = 'local'" -f scripts/donnees-test/entrepot-100-livres.sql
--
-- Garde-fous :
--   * refuse de s'exécuter sans « set app.donnees_test = 'local' » ;
--   * refuse si des livres de test existent déjà (pas de doublons) ;
--   * n'écrit QUE dans livres_entrepot et mouvements_stock (systeme = 'entrepot') :
--     aucun livre existant n'est modifié ni supprimé ; Ma librairie et les
--     bibliothèques partenaires ne sont pas touchées.
--
-- Identification : chaque titre commence par « [TEST] » et l'édition est
-- « Données de test ». Le stock initial est enregistré comme mouvement
-- d'« ajustement » (comme le bouton Quantité de l'application).
--
-- Répartition : 34 petits, 33 moyens, 33 grands ; stocks couvrant les seuils
-- de l'entrepôt : rupture (≤ 30, dont 0, 1 et 30), stock faible (31 à 70,
-- dont 31 et 70) et normal (> 70, dont 71).
-- =====================================================================

do $$
begin
  if current_setting('app.donnees_test', true) is distinct from 'local' then
    raise exception 'Refusé : données de test réservées à une base locale (set app.donnees_test = ''local'')';
  end if;
  if exists (select 1 from public.livres_entrepot where nom like '[TEST] %') then
    raise exception 'Refusé : des livres [TEST] existent déjà dans l''entrepôt';
  end if;
end;
$$;

with titres (n, titre) as (
  select row_number() over (), t from unnest(array[
    'رياض الصالحين', 'الأربعون النووية', 'تفسير ابن كثير — الجزء الأول', 'صحيح البخاري — المجلد الأول', 'الرحيق المختوم',
    'مختصر صحيح مسلم', 'بلوغ المرام', 'عمدة الأحكام', 'زاد المعاد', 'فقه السنة',
    'الأدب المفرد', 'حصن المسلم', 'متن الآجرومية', 'ألفية ابن مالك', 'قطر الندى وبل الصدى',
    'شرح ابن عقيل', 'مقدمة ابن خلدون', 'البداية والنهاية — الجزء الأول', 'السيرة النبوية لابن هشام', 'قصص الأنبياء',
    'تاريخ موريتانيا الحديث', 'ديوان المتنبي', 'المعلقات السبع', 'كليلة ودمنة', 'البيان والتبيين',
    'معجم مقاييس اللغة', 'لسان العرب — المجلد الأول', 'القاموس المحيط', 'أطلس العالم المدرسي', 'الرياضيات للسنة الأولى إعدادي',
    'الفيزياء والكيمياء — السنة الرابعة', 'علوم الطبيعة والحياة', 'قواعد اللغة العربية الميسرة', 'الإملاء الواضح', 'النحو الواضح',
    'قصص الأطفال: الأرنب الذكي', 'حكايات جدتي', 'مغامرات سندباد', 'كتاب التلوين: الحروف العربية', 'تعلم الحساب باللعب',
    'المرشد في التجويد', 'تحفة الأطفال', 'متن الشاطبية', 'نور اليقين في سيرة سيد المرسلين', 'إحياء علوم الدين — الجزء الأول',
    'الوجيز في أصول الفقه', 'مختصر خليل', 'الرسالة لابن أبي زيد القيرواني', 'منظومة ابن عاشر', 'الأخضري في العبادات',
    'Le Petit Prince', 'L''Étranger', 'Les Misérables — Tome I', 'Le Comte de Monte-Cristo', 'Germinal',
    'Madame Bovary', 'Le Rouge et le Noir', 'Candide', 'Les Fleurs du mal', 'Notre-Dame de Paris',
    'Vingt mille lieues sous les mers', 'Le Tour du monde en quatre-vingts jours', 'L''Aventure ambiguë', 'Une si longue lettre', 'Le Vieux Nègre et la Médaille',
    'Les Soleils des indépendances', 'Sous l''orage', 'Le Monde s''effondre', 'L''Enfant noir', 'Batouala',
    'Mathématiques — Terminale C', 'Physique-Chimie — 1re S', 'Sciences de la vie et de la Terre — 2de', 'Histoire-Géographie — 3e', 'Grammaire française — CM2',
    'Bescherelle : la conjugaison', 'Dictionnaire Larousse de poche', 'Atlas de l''Afrique', 'Le français au collège — 6e', 'Cahier d''exercices de calcul — CE1',
    'Initiation à l''informatique', 'Apprendre à programmer en Python', 'Comptabilité générale', 'Introduction à l''économie', 'Droit commercial mauritanien',
    'Guide pratique de la santé familiale', 'Cuisine mauritanienne traditionnelle', 'La géographie du Sahara', 'Histoire de Chinguetti', 'Les manuscrits de Ouadane',
    'Contes du désert', 'Le livre de la jungle', 'Les Fables de La Fontaine', 'Alice au pays des merveilles', 'Le Petit Nicolas',
    'Mon premier imagier', 'J''apprends à lire avec Sami', 'Les animaux de la savane', 'Le corps humain expliqué aux enfants', 'Mes premières histoires du soir'
  ]) as t
)
insert into public.livres_entrepot (nom, type, edition, prix_vente)
select
  '[TEST] ' || titre,
  -- 34 petits, 33 moyens, 33 grands
  (case when n <= 34 then 'petit' when n <= 67 then 'moyen' else 'grand' end)::public.type_livre,
  'Données de test',
  -- prix variés (150 à 3 450 MRU), quelques centimes
  round((150 + ((n * 37) % 34) * 100 + case when n % 7 = 0 then 0.5 else 0 end)::numeric, 2)
from titres
order by n;

-- Stock initial : mouvements d'ajustement (le stock est mis à jour par la base, jamais négatif)
with livres as (
  select id, row_number() over (order by id) as n
  from public.livres_entrepot where nom like '[TEST] %'
), stocks (n, quantite) as (
  select n,
         case
           when n = 4 then 71                                                                   -- limite exacte « normal »
           when n % 10 = 1 then (array[0, 1, 30, 15, 0, 25, 5, 30, 12, 20])[(n / 10) + 1]   -- rupture (≤ 30)
           when n % 10 in (2, 3) then (array[31, 70, 45, 50, 60, 35, 65, 40, 55, 69])[(n / 10) + 1]  -- stock faible (31 à 70)
           else 71 + ((n * 53) % 430)                                                          -- normal (> 70)
         end
  from livres
)
insert into public.mouvements_stock (systeme, livre_id, type_mouvement, quantite)
select 'entrepot', l.id, 'ajustement', s.quantite
from livres l join stocks s using (n)
where s.quantite > 0;
