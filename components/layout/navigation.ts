import {
  ArrowLeftRight,
  LayoutDashboard,
  Library,
  Store,
  Warehouse,
  type LucideIcon,
} from "lucide-react";

/** Clé de rubrique : sert pour les traductions (nav.* et pages.*). */
export type SectionKey = "dashboard" | "warehouse" | "bookstore" | "otherLibraries" | "movements";

export type NavigationItem = {
  key: SectionKey;
  href: string;
  icon: LucideIcon;
};

/** Rubriques principales de l'application (sans sous-menus). */
export const navigation: NavigationItem[] = [
  { key: "dashboard", href: "/", icon: LayoutDashboard },
  { key: "warehouse", href: "/entrepot", icon: Warehouse },
  { key: "bookstore", href: "/librairie", icon: Store },
  { key: "otherLibraries", href: "/bibliotheques-autres", icon: Library },
  { key: "movements", href: "/mouvements", icon: ArrowLeftRight },
];

export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function getCurrentItem(pathname: string): NavigationItem | undefined {
  return navigation.find((item) => isActive(pathname, item.href));
}
