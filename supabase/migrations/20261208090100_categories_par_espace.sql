-- =====================================================================
-- DAR AL-TAYSIR — Catégories propres à chaque espace, bilingues (AR/FR)
--
-- Avant : une table commune « categories » (colonne « nom ») référencée
--         par les livres des trois espaces.
-- Après : trois tables indépendantes, chacune avec nom_ar et nom_fr :
--           categories_entrepot  <- livres_entrepot.categorie_id
--           categories_librairie <- livres_librairie.categorie_id
--           categories_autres    <- livres_autres.categorie_id
--
-- Aucune donnée supprimée : les catégories déjà utilisées par des livres
-- sont recopiées (même id) dans la table de leur espace avant de changer
-- la clé étrangère. L'ancienne table « categories » est conservée (plus
-- référencée) ; sa suppression demandera une autorisation explicite.
--
-- Doublons : les noms sont normalisés (espaces en début/fin retirés,
-- espaces multiples réduits) puis l'unicité ignore la casse, par espace.
-- =====================================================================

-- Normalisation commune des noms (fonction de trigger, sans état partagé)
create function public.normaliser_noms_categorie()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.nom_ar := nullif(regexp_replace(btrim(new.nom_ar), '\s+', ' ', 'g'), '');
  new.nom_fr := nullif(regexp_replace(btrim(new.nom_fr), '\s+', ' ', 'g'), '');
  return new;
end;
$$;

do $$
declare
  espace text;
begin
  foreach espace in array array['entrepot', 'librairie', 'autres'] loop
    -- 1) Table des catégories de l'espace
    execute format($f$
      create table public.categories_%1$s (
        id         bigint generated always as identity primary key,
        nom_ar     text,
        nom_fr     text,
        created_at timestamptz not null default now(),
        constraint categories_%1$s_au_moins_un_nom check (nom_ar is not null or nom_fr is not null)
      )$f$, espace);
    execute format('create unique index categories_%1$s_nom_ar_unique on public.categories_%1$s (lower(nom_ar))', espace);
    execute format('create unique index categories_%1$s_nom_fr_unique on public.categories_%1$s (lower(nom_fr))', espace);
    execute format($f$
      create trigger categories_%1$s_normaliser
        before insert or update on public.categories_%1$s
        for each row execute function public.normaliser_noms_categorie()$f$, espace);

    -- 2) Reprise des catégories déjà utilisées par les livres de l'espace (même id)
    execute format($f$
      insert into public.categories_%1$s (id, nom_fr)
      overriding system value
      select c.id, c.nom from public.categories c
      where c.id in (select categorie_id from public.livres_%1$s)$f$, espace);
    execute format($f$
      select setval(pg_get_serial_sequence('public.categories_%1$s', 'id'),
                    coalesce((select max(id) from public.categories_%1$s), 0) + 1, false)$f$, espace);

    -- 3) La clé étrangère des livres pointe désormais vers la table de l'espace
    execute format('alter table public.livres_%1$s drop constraint livres_%1$s_categorie_id_fkey', espace);
    execute format($f$
      alter table public.livres_%1$s
        add constraint livres_%1$s_categorie_id_fkey foreign key (categorie_id)
        references public.categories_%1$s (id) on delete restrict$f$, espace);

    -- 4) Catégories initiales (Mahadra), sans doublon avec l'existant.
    --    a) une catégorie reprise qui correspond déjà reçoit le nom manquant
    execute format($f$
      update public.categories_%1$s c
         set nom_ar = coalesce(c.nom_ar, v.nom_ar),
             nom_fr = coalesce(c.nom_fr, v.nom_fr)
      from (values
        ('الفقه', 'Fiqh'),
        ('أصول الفقه', 'Fondements du Fiqh'),
        ('العقيدة والتوحيد', 'Croyance et Tawhid'),
        ('الحديث وعلومه', 'Hadith et ses sciences'),
        ('التفسير وعلوم القرآن', 'Exégèse et sciences du Coran'),
        ('السيرة والتاريخ الإسلامي', 'Biographie prophétique et histoire islamique'),
        ('الشعر والأدب العربي', 'Poésie et littérature arabe')
      ) as v (nom_ar, nom_fr)
      where (lower(c.nom_ar) = lower(v.nom_ar) or lower(c.nom_fr) = lower(v.nom_fr))
        and (c.nom_ar is null or c.nom_fr is null)$f$, espace);
    --    b) les autres sont créées
    execute format($f$
      insert into public.categories_%1$s (nom_ar, nom_fr)
      select v.nom_ar, v.nom_fr
      from (values
        ('الفقه', 'Fiqh'),
        ('أصول الفقه', 'Fondements du Fiqh'),
        ('العقيدة والتوحيد', 'Croyance et Tawhid'),
        ('الحديث وعلومه', 'Hadith et ses sciences'),
        ('التفسير وعلوم القرآن', 'Exégèse et sciences du Coran'),
        ('السيرة والتاريخ الإسلامي', 'Biographie prophétique et histoire islamique'),
        ('الشعر والأدب العربي', 'Poésie et littérature arabe')
      ) as v (nom_ar, nom_fr)
      where not exists (
        select 1 from public.categories_%1$s c
        where lower(c.nom_ar) = lower(v.nom_ar) or lower(c.nom_fr) = lower(v.nom_fr)
      )$f$, espace);

    -- 5) Accès : comme les autres référentiels (utilisateurs connectés uniquement)
    execute format('alter table public.categories_%1$s enable row level security', espace);
    execute format('revoke all on public.categories_%1$s from anon', espace);
    execute format('revoke all on public.categories_%1$s from authenticated', espace);
    execute format('grant select, insert, update, delete on public.categories_%1$s to authenticated', espace);
    execute format('create policy "categories_%1$s_lecture" on public.categories_%1$s for select to authenticated using (true)', espace);
    execute format('create policy "categories_%1$s_creation" on public.categories_%1$s for insert to authenticated with check (true)', espace);
    execute format('create policy "categories_%1$s_modification" on public.categories_%1$s for update to authenticated using (true) with check (true)', espace);
    execute format('create policy "categories_%1$s_suppression" on public.categories_%1$s for delete to authenticated using (true)', espace);
  end loop;
end;
$$;

revoke execute on function public.normaliser_noms_categorie() from public, anon, authenticated;
