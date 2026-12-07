import {
  ArrowLeftRight,
  LayoutDashboard,
  Library,
  Store,
  Warehouse,
  type LucideIcon,
} from "lucide-react";

export type NavigationItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

/** Rubriques principales de l'application (sans sous-menus). */
export const navigation: NavigationItem[] = [
  { href: "/", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/entrepot", label: "Entrepôt", icon: Warehouse },
  { href: "/librairie", label: "Ma librairie", icon: Store },
  { href: "/bibliotheques-autres", label: "Bibliothèques des autres", icon: Library },
  { href: "/mouvements", label: "Mouvements", icon: ArrowLeftRight },
];

export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function getCurrentItem(pathname: string): NavigationItem | undefined {
  return navigation.find((item) => isActive(pathname, item.href));
}
