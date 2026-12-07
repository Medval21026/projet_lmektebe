-- =====================================================================
-- DAR AL-TAYSIR — Row Level Security et privilèges
--
-- Application interne : seuls les utilisateurs connectés (rôle
-- `authenticated` de Supabase Auth) accèdent aux données ; le rôle `anon`
-- (clé publique) n'a aucun accès. Aucun rôle métier (admin, vendeur...)
-- n'existe encore : toutes les personnes connectées ont les mêmes droits.
--
--   Référentiels (catégories, livres, bibliothèques) : lecture + écriture
--   Opérations (achats, ventes, dépôts, règlements)  : lecture + création
--   Stocks                                           : lecture seule
--   Mouvements                                       : lecture + création
--                                                      d'AJUSTEMENTS seulement
-- Les entrées/sorties sont créées par les triggers (SECURITY DEFINER).
-- Le rôle service_role de Supabase contourne la RLS (usage serveur).
-- =====================================================================

do $$
declare
  t text;
  referentiels text[] := array[
    'categories',
    'livres_entrepot', 'livres_librairie', 'livres_autres',
    'bibliotheques_autres'
  ];
  operations text[] := array[
    'achats_entrepot', 'details_achats_entrepot', 'ventes_entrepot', 'details_ventes_entrepot',
    'achats_librairie', 'details_achats_librairie', 'ventes_librairie', 'details_ventes_librairie',
    'depots_autres', 'details_depots_autres', 'ventes_livres_autres', 'details_ventes_livres_autres',
    'reglements_bibliotheques_autres'
  ];
  stocks text[] := array['stocks_entrepot', 'stocks_librairie', 'stocks_autres'];
begin
  foreach t in array referentiels || operations || stocks || array['mouvements_stock'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke all on public.%I from authenticated', t);
    execute format('create policy "%s_lecture" on public.%I for select to authenticated using (true)', t, t);
  end loop;

  foreach t in array referentiels loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "%s_creation" on public.%I for insert to authenticated with check (true)', t, t);
    execute format('create policy "%s_modification" on public.%I for update to authenticated using (true) with check (true)', t, t);
    execute format('create policy "%s_suppression" on public.%I for delete to authenticated using (true)', t, t);
  end loop;

  foreach t in array operations loop
    execute format('grant select, insert on public.%I to authenticated', t);
    execute format('create policy "%s_creation" on public.%I for insert to authenticated with check (true)', t, t);
  end loop;

  foreach t in array stocks loop
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end;
$$;

grant select, insert on public.mouvements_stock to authenticated;
create policy "mouvements_stock_ajustement" on public.mouvements_stock
  for insert to authenticated
  with check (type_mouvement = 'ajustement');

-- Vue (security_invoker : la RLS des tables sous-jacentes s'applique).
revoke all on public.soldes_bibliotheques_autres from anon;
grant select on public.soldes_bibliotheques_autres to authenticated;

-- Fonctions : exécutables uniquement par les utilisateurs connectés.
revoke execute on function
  public.verifier_lignes(jsonb),
  public.enregistrer_achat_entrepot(jsonb, timestamptz),
  public.enregistrer_vente_entrepot(jsonb, timestamptz),
  public.enregistrer_achat_librairie(jsonb, timestamptz),
  public.enregistrer_vente_librairie(jsonb, timestamptz),
  public.enregistrer_depot_autres(bigint, jsonb, timestamptz),
  public.enregistrer_vente_livres_autres(jsonb, timestamptz)
from public, anon;

grant execute on function
  public.verifier_lignes(jsonb),
  public.enregistrer_achat_entrepot(jsonb, timestamptz),
  public.enregistrer_vente_entrepot(jsonb, timestamptz),
  public.enregistrer_achat_librairie(jsonb, timestamptz),
  public.enregistrer_vente_librairie(jsonb, timestamptz),
  public.enregistrer_depot_autres(bigint, jsonb, timestamptz),
  public.enregistrer_vente_livres_autres(jsonb, timestamptz)
to authenticated;

-- Fonctions de trigger : jamais appelables directement via l'API.
revoke execute on function
  public.interdire_modification(),
  public.creer_stock_livre_entrepot(), public.preparer_detail_vente_entrepot(),
  public.creer_stock_livre_librairie(), public.preparer_detail_vente_librairie(),
  public.creer_stock_livre_autres(), public.preparer_detail_depot_autres(), public.preparer_detail_vente_autres(),
  public.router_mouvement_stock(), public.appliquer_mouvement_stock(),
  public.mouvement_achat_entrepot(), public.mouvement_vente_entrepot(),
  public.mouvement_achat_librairie(), public.mouvement_vente_librairie(),
  public.mouvement_depot_autres(), public.mouvement_vente_autres()
from public, anon, authenticated;
