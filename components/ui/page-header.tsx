import type { ReactNode } from "react";

type PageHeaderProps = {
  titre: ReactNode;
  description?: ReactNode;
  /** Boutons d'action, à l'opposé du titre (à gauche en arabe) */
  actions?: ReactNode;
  /** Lien de retour ou fil secondaire, au-dessus du titre */
  avant?: ReactNode;
};

/**
 * En-tête de page de l'identité visuelle : grand titre, sous-titre gris et
 * actions à l'opposé. Utilisé par toutes les pages, pour une navigation cohérente.
 */
export function PageHeader({ titre, description, actions, avant }: PageHeaderProps) {
  return (
    <div className="space-y-3" data-page-header>
      {avant}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="m-0 text-2xl font-bold leading-tight text-page-fg sm:text-[2rem]">{titre}</h1>
          {description && <p className="m-0 mt-2 max-w-3xl text-sm leading-6 text-page-muted sm:text-[0.95rem]">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pt-1">{actions}</div>}
      </div>
    </div>
  );
}
