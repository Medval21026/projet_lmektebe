import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BRAND_NAME } from "@/i18n/brand";
import { PageHeader } from "@/components/ui/page-header";
import { DefinirFilAriane } from "@/components/layout/fil-ariane";
import { FormulaireCreationCompte, FormulaireEmail, FormulaireMotDePasse, FormulaireSuppression } from "@/components/auth/formulaires-compte";
import { exigerUtilisateur } from "@/lib/supabase/auth";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: { absolute: `${t("title")} · ${BRAND_NAME}` } };
}

/** Mon compte : adresse e-mail, mot de passe, création d'un compte, suppression du compte (connecté uniquement). */
export default async function ComptePage() {
  const utilisateur = await exigerUtilisateur();
  const t = await getTranslations("account");
  const email = utilisateur.email ?? "";
  return (
    <div className="space-y-6" data-page-compte>
      <DefinirFilAriane libelle={t("title")} />
      <PageHeader titre={t("title")} description={t("description")} />
      <FormulaireEmail emailActuel={email} />
      <FormulaireMotDePasse />
      <FormulaireCreationCompte />
      <FormulaireSuppression emailActuel={email} />
    </div>
  );
}
