import { NextResponse, type NextRequest } from "next/server";
import { clientAuth, OPTIONS_COOKIES_SESSION } from "@/lib/supabase/auth";

/** Seule page accessible sans session : la connexion (pas d'inscription publique). */
const PAGES_PUBLIQUES = ["/connexion"];
/** Pages réservées aux visiteurs non connectés. */
const PAGES_INVITE = ["/connexion"];

const correspond = (chemin: string, liste: string[]) => liste.some((p) => chemin === p || chemin.startsWith(`${p}/`));

/**
 * Proxy (ex-middleware) : rafraîchit la session Supabase (cookies httpOnly) et redirige
 * les visiteurs non connectés vers la connexion. Contrôle de premier niveau seulement :
 * chaque page, action serveur et route vérifie aussi la session (exigerUtilisateur).
 */
export async function proxy(request: NextRequest) {
  let reponse = NextResponse.next({ request });

  const supabase = clientAuth({
    getAll: () => request.cookies.getAll(),
    setAll: (liste) => {
      for (const { name, value } of liste) request.cookies.set(name, value);
      reponse = NextResponse.next({ request });
      for (const { name, value, options } of liste) reponse.cookies.set(name, value, { ...options, ...OPTIONS_COOKIES_SESSION });
    },
  });

  let connecte = false;
  try {
    const { data } = await supabase.auth.getUser();
    connecte = !!data.user;
  } catch {
    connecte = false;
  }

  const chemin = request.nextUrl.pathname;
  // Actions serveur (POST) : elles vérifient elles-mêmes la session et renvoient vers la connexion.
  const actionServeur = request.method === "POST" && request.headers.has("next-action");

  const copierCookies = (cible: NextResponse) => {
    for (const cookie of reponse.cookies.getAll()) cible.cookies.set(cookie);
    return cible;
  };

  if (!connecte && !correspond(chemin, PAGES_PUBLIQUES) && !actionServeur) {
    const url = request.nextUrl.clone();
    url.pathname = "/connexion";
    url.search = "";
    if (chemin !== "/") url.searchParams.set("suivant", chemin + request.nextUrl.search);
    return copierCookies(NextResponse.redirect(url));
  }

  if (connecte && correspond(chemin, PAGES_INVITE) && !actionServeur) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return copierCookies(NextResponse.redirect(url));
  }

  return reponse;
}

export const config = {
  matcher: [
    // Tout sauf les fichiers statiques publics (scripts, styles, icônes, PWA)
    "/((?!_next/static|_next/image|favicon\\.ico|icon\\.png|apple-icon\\.png|manifest\\.webmanifest|sw\\.js|offline\\.html|icons/|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|woff2?)$).*)",
  ],
};
