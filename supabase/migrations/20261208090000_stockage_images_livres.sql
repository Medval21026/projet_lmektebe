-- =====================================================================
-- DAR AL-TAYSIR — Stockage des images de couverture des livres
--
-- Bucket public en lecture (les couvertures s'affichent par URL publique).
-- Aucune politique d'écriture : les envois se font côté serveur avec la
-- clé secrète (service_role), qui contourne la RLS de storage.objects.
-- Chemins utilisés : librairie/<uuid>.<ext> (puis entrepot/, autres/).
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'livres',
  'livres',
  true,
  5242880, -- 5 Mo
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;
