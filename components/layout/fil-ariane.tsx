"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

/** Dernier niveau facultatif du fil d'Ariane (ex. le nom d'une bibliothèque), fourni par la page. */
const Contexte = createContext<{ libelle: string | null; definir: (l: string | null) => void }>({ libelle: null, definir: () => {} });

export function FilArianeProvider({ children }: { children: ReactNode }) {
  const [libelle, definir] = useState<string | null>(null);
  return <Contexte.Provider value={{ libelle, definir }}>{children}</Contexte.Provider>;
}

export const useFilAriane = () => useContext(Contexte).libelle;

/** À placer dans une page : ajoute « › libellé » au fil d'Ariane de l'en-tête, retiré en quittant la page. */
export function DefinirFilAriane({ libelle }: { libelle: string }) {
  const { definir } = useContext(Contexte);
  useEffect(() => { definir(libelle); return () => definir(null); }, [libelle, definir]);
  return null;
}
