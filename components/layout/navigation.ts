import {
  ArrowLeftRight,
  BookOpen,
  ChartColumn,
  ClipboardList,
  FileText,
  History,
  LayoutDashboard,
  LayoutGrid,
  Library,
  Receipt,
  Store,
  Warehouse,
  type LucideIcon,
} from "lucide-react";

/** Clé de rubrique : sert pour les traductions (nav.* et pages.*). */
export type SectionKey = "dashboard" | "warehouse" | "warehouseOverview" | "warehouseBooks" | "warehouseSales" | "warehouseMovements" | "bookstore" | "overview" | "myBooks" | "clientOrders" | "payments" | "reports" | "otherLibraries" | "movements";

export type NavigationItem = {
  key: SectionKey;
  href: string;
  icon: LucideIcon;
  /** Sous-rubriques (affichées sous la rubrique, en retrait) */
  children?: NavigationItem[];
};

/** Groupe du menu latéral (titre « Principal »). */
export type GroupeNavigation = { key: "main"; items: NavigationItem[] };

/**
 * Menu latéral : six rubriques principales ; l'Entrepôt a quatre sous-rubriques
 * (Vue d'ensemble, Livres, Ventes, Mouvements) et Ma librairie quatre aussi
 * (Vue d'ensemble, Livres, Achats pour clients, Historique des paiements).
 */
export const groupesNavigation: GroupeNavigation[] = [
  {
    key: "main",
    items: [
      { key: "dashboard", href: "/", icon: LayoutGrid },
      {
        key: "warehouse", href: "/entrepot", icon: Warehouse,
        children: [
          { key: "warehouseOverview", href: "/entrepot", icon: LayoutDashboard },
          { key: "warehouseBooks", href: "/entrepot/livres", icon: BookOpen },
          { key: "warehouseSales", href: "/entrepot/ventes", icon: Receipt },
          { key: "warehouseMovements", href: "/entrepot/mouvements", icon: History },
        ],
      },
      {
        key: "bookstore", href: "/librairie", icon: Store,
        children: [
          { key: "overview", href: "/librairie", icon: LayoutDashboard },
          { key: "myBooks", href: "/librairie/livres", icon: BookOpen },
          { key: "clientOrders", href: "/librairie/demandes-clients", icon: ClipboardList },
          { key: "payments", href: "/librairie/paiements", icon: FileText },
        ],
      },
      { key: "otherLibraries", href: "/bibliotheques", icon: Library },
      { key: "movements", href: "/mouvements", icon: ArrowLeftRight },
      { key: "reports", href: "/rapports", icon: ChartColumn },
    ],
  },
];

/** Rubrique parente de chaque sous-rubrique. */
const parents = new Map<NavigationItem, NavigationItem>(
  groupesNavigation.flatMap((g) => g.items.flatMap((p) => (p.children ?? []).map((c) => [c, p] as const))),
);

/** Rubriques et sous-rubriques, à plat (une rubrique ayant des sous-rubriques est représentée par elles). */
export const navigation: NavigationItem[] = groupesNavigation.flatMap((g) => g.items.flatMap((i) => i.children ?? [i]));

/** L'URL est dans la rubrique (elle-même ou une de ses pages). */
export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Rubrique courante : la plus précise correspondant à l'URL (ex. /librairie/livres -> Livres). */
export function getCurrentItem(pathname: string): NavigationItem | undefined {
  return navigation
    .filter((item) => isActive(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

/** Rubrique parente (ex. Ma librairie pour Livres), si c'est une sous-rubrique. */
export const getParent = (item: NavigationItem): NavigationItem | undefined => parents.get(item);

/** La rubrique est la rubrique courante. */
export function isCurrent(pathname: string, item: NavigationItem): boolean {
  return getCurrentItem(pathname) === item;
}
