import {
  ArrowLeftRight,
  BookOpen,
  ChartColumn,
  ClipboardList,
  FileText,
  LayoutGrid,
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

/** Groupes du menu latéral (titres « Principal » / « Librairie »), comme le design de référence. */
export type GroupeNavigation = { key: "main" | "library"; items: NavigationItem[] };

export const groupesNavigation: GroupeNavigation[] = [
  {
    key: "main",
    items: [
      { key: "dashboard", href: "/", icon: LayoutGrid },
      { key: "warehouse", href: "/entrepot", icon: Warehouse },
      { key: "bookstore", href: "/librairie", icon: Store },
    ],
  },
  {
    key: "library",
    items: [
      { key: "myBooks", href: "/librairie/livres", icon: BookOpen },
      { key: "clientOrders", href: "/librairie/demandes-clients", icon: ClipboardList },
      { key: "payments", href: "/librairie/paiements", icon: FileText },
      { key: "reports", href: "/librairie/rapports", icon: ChartColumn },
      { key: "otherLibraries", href: "/bibliotheques-autres", icon: Library },
      { key: "movements", href: "/mouvements", icon: ArrowLeftRight },
    ],
  },
];

/** Toutes les rubriques, à plat. */
export const navigation: NavigationItem[] = groupesNavigation.flatMap((g) => g.items);

/** L'URL est dans la rubrique (elle-même ou une de ses pages). */
export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Rubrique courante : la plus précise correspondant à l'URL (ex. /librairie/livres -> Livres, pas Ma librairie). */
export function getCurrentItem(pathname: string): NavigationItem | undefined {
  return navigation
    .filter((item) => isActive(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

/** La rubrique est la rubrique courante. */
export function isCurrent(pathname: string, item: NavigationItem): boolean {
  return getCurrentItem(pathname)?.href === item.href;
}
