"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Dropdown } from "react-bootstrap";
import { CircleUserRound, LogOut, UserCog } from "lucide-react";
import { seDeconnecter } from "@/app/connexion/actions";

/** Menu du compte dans l'en-tête : adresse connectée, « Mon compte », déconnexion. */
export function MenuCompte({ email }: { email: string }) {
  const t = useTranslations("account");
  return (
    <Dropdown align="end" data-menu-compte>
      <Dropdown.Toggle variant="link" bsPrefix="menu-compte"
        className="flex items-center gap-1.5 rounded-lg p-2 text-header-muted no-underline transition-colors hover:bg-header-hover hover:text-header-fg"
        aria-label={t("menu")} title={email} data-ouvrir-menu-compte>
        <CircleUserRound className="size-6" aria-hidden="true" />
      </Dropdown.Toggle>
      <Dropdown.Menu className="min-w-60 py-1.5 shadow-lg">
        <div className="px-3 pb-2 pt-1">
          <p className="m-0 text-xs text-page-muted">{t("signedInAs")}</p>
          <p className="m-0 truncate text-sm font-semibold text-page-fg" dir="ltr" data-email-menu>{email}</p>
        </div>
        <Dropdown.Divider />
        <Dropdown.Item as={Link} href="/compte" className="flex items-center gap-2 py-2" data-lien-compte>
          <UserCog className="size-4" aria-hidden="true" />{t("myAccount")}
        </Dropdown.Item>
        <form action={seDeconnecter}>
          <Dropdown.Item as="button" type="submit" className="flex items-center gap-2 py-2 text-[#a3302a]" data-se-deconnecter>
            <LogOut className="size-4 rtl:rotate-180" aria-hidden="true" />{t("logout")}
          </Dropdown.Item>
        </form>
      </Dropdown.Menu>
    </Dropdown>
  );
}
