import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Bloc « rien à afficher » : icône dans une pastille, message, action facultative. */
export function EtatVide({ icone: Icone, message, detail, action, ...rest }: { icone: LucideIcon; message: ReactNode; detail?: ReactNode; action?: ReactNode } & { [data: `data-${string}`]: string | boolean | undefined }) {
  return (
    <div className="card" {...rest}>
      <div className="card-body flex flex-col items-center gap-3 px-6 py-14 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-[#eef2ee] text-page-subtle">
          <Icone className="size-7" aria-hidden="true" />
        </span>
        <p className="m-0 max-w-md text-sm font-medium text-page-fg">{message}</p>
        {detail && <p className="m-0 max-w-md text-sm text-page-muted">{detail}</p>}
        {action}
      </div>
    </div>
  );
}
