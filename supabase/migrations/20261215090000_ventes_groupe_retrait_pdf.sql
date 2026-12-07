-- =====================================================================
-- DAR AL-TAYSIR — Historique des paiements : retrait d'un PDF de vente par groupe
--
-- Accord de l'utilisateur (2026-12-07) : la croix (x) de l'historique retire le
-- document. Le fichier PDF est effacé du bucket « ventes-groupe » par
-- l'application ; ici, la ligne reçoit seulement une date de retrait (une fois).
-- La VENTE reste entière et comptée (lignes, stock, chiffre d'affaires) : rien
-- n'est supprimé dans les tables, la ligne ventes_groupe_librairie est conservée.
--
-- Migration additive : une colonne, une contrainte, la fonction de protection
-- remplacée pour autoriser ce seul changement, et ses droits.
-- =====================================================================

alter table public.ventes_groupe_librairie
  add column date_retrait timestamptz,
  add constraint ventes_groupe_librairie_retrait_coherent check (date_retrait is null or pdf_chemin is not null);

comment on column public.ventes_groupe_librairie.date_retrait is
  'Document retiré de l''historique des paiements (fichier PDF effacé) ; la vente reste comptée';

-- Protection : client, référence et vente ne changent jamais ; le PDF est ajouté
-- une fois ; le retrait est posé une fois (sur un PDF existant) et jamais annulé.
create or replace function public.proteger_vente_groupe_librairie()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.vente_id is distinct from old.vente_id or new.reference is distinct from old.reference
     or new.nom_client is distinct from old.nom_client or new.telephone_client is distinct from old.telephone_client
     or new.date_creation is distinct from old.date_creation
     or (old.pdf_chemin is not null and new.pdf_chemin is distinct from old.pdf_chemin) then
    raise exception 'Vente par groupe définitive : seul le PDF peut être ajouté, une seule fois'
      using errcode = 'check_violation';
  end if;
  if old.date_retrait is not null and new.date_retrait is distinct from old.date_retrait then
    raise exception 'Document déjà retiré de l''historique' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke execute on function public.proteger_vente_groupe_librairie() from public, anon, authenticated;

-- Droits : retrait possible pour un PDF présent et pas encore retiré
grant update (date_retrait) on public.ventes_groupe_librairie to authenticated;
create policy "ventes_groupe_librairie_retrait" on public.ventes_groupe_librairie
  for update to authenticated using (pdf_chemin is not null and date_retrait is null) with check (true);
