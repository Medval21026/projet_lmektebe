import {
  ArrowLeftRight,
  BookCopy,
  ClipboardList,
  FileChartColumn,
  FileText,
  LayoutDashboard,
  Library,
  Store,
  Warehouse,
  type LucideIcon,
} from "lucide-react";

/** Clé de rubrique : sert pour les traductions (nav.* et pages.*). */
export type SectionKey = "dashboard" | "warehouse" | "bookstore" | "myBooks" | "clientOrders" | "payments" | "reports" | "otherLibraries" | "movements";

export type NavigationItem = {
  key: SectionKey;
  href: string;
  icon: LucideIcon;
  /** Sous-rubriques (affichées sous la rubrique, en retrait) */
  children?: NavigationItem[];
};

/** Rubriques de l'application. « Ma librairie » a quatre sous-rubriques : livres, achats pour clients, historique des paiements, rapports. */
export const navigation: NavigationItem[] = [
  { key: "dashboard", href: "/", icon: LayoutDashboard },
  { key: "warehouse", href: "/entrepot", icon: Warehouse },
  {
    key: "bookstore",
    href: "/librairie",
    icon: Store,
    children: [
      { key: "myBooks", href: "/librairie/livres", icon: BookCopy },
      { key: "clientOrders", href: "/librairie/demandes-clients", icon: ClipboardList },
      { key: "payments", href: "/librairie/paiements", icon: FileText },
      { key: "reports", href: "/librairie/rapports", icon: FileChartColumn },
    ],
  },
  { key: "otherLibraries", href: "/bibliotheques-autres", icon: Library },
  { key: "movements", href: "/mouvements", icon: ArrowLeftRight },
];

/** L'URL est dans la rubrique (elle-même ou une de ses pages). */
export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Rubrique « courante » au sens strict : une rubrique parente n'est courante
 * que si aucune de ses sous-rubriques ne l'est (ex. /librairie/livres/3 -> Mes livres).
 */
export function isCurrent(pathname: string, item: NavigationItem): boolean {
  return isActive(pathname, item.href) && !item.children?.some((enfant) => isActive(pathname, enfant.href));
}

/** Rubrique la plus précise correspondant à l'URL (sous-rubrique d'abord). */
export function getCurrentItem(pathname: string): NavigationItem | undefined {
  for (const item of navigation) {
    const enfant = item.children?.find((c) => isActive(pathname, c.href));
    if (enfant) return enfant;
    if (isActive(pathname, item.href)) return item;
  }
  return undefined;
}
