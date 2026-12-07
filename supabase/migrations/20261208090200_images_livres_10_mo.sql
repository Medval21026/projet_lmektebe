-- =====================================================================
-- DAR AL-TAYSIR — Couvertures des livres : limite portée de 5 Mo à 10 Mo
--
-- Ne modifie que la taille maximale du bucket « livres » (aucune donnée
-- supprimée). L'application applique la même limite (IMAGE_TAILLE_MAX).
-- =====================================================================

update storage.buckets
   set file_size_limit = 10485760 -- 10 Mo
 where id = 'livres';
