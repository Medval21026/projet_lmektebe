import type { ReactNode } from "react";

/** Contenu provisoire d'une rubrique, en attendant ses fonctionnalités. */
export function PagePlaceholder({ description }: { description: ReactNode }) {
  return (
    <section className="space-y-6">
      <p className="max-w-2xl text-sm leading-6 text-stone-600">{description}</p>
      <div className="flex min-h-64 items-center justify-center rounded-xl border border-dashed border-stone-300 bg-white text-sm text-stone-400">
        Contenu à venir
      </div>
    </section>
  );
}
