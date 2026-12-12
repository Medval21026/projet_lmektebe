import type { NextRequest } from "next/server";
import { reponseNonConnecte } from "@/lib/supabase/auth";
import { lirePdfVenteGroupeEntrepot } from "@/lib/livres/entrepot";
import { nomFichierDate } from "@/lib/livres/vente-groupe-types";

/*
 * PDF d'une vente par groupe de l'ENTREPÔT, servi par l'application (le bucket est privé).
 * ?telecharger=1 : téléchargement ; sinon affichage (consultation, impression).
 * Le nom du fichier est la date du rapport : « 10-12-2026 14h05.pdf ».
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/entrepot/ventes/[id]/pdf">) {
  const refus = await reponseNonConnecte();
  if (refus) return refus;
  const { id } = await ctx.params;
  if (!/^\d{1,15}$/.test(id)) return new Response("Introuvable", { status: 404 });

  let pdf;
  try {
    pdf = await lirePdfVenteGroupeEntrepot(Number(id));
  } catch (e) {
    console.error("PDF vente par groupe (entrepôt) :", e);
    return new Response("Erreur", { status: 500 });
  }
  if (!pdf) return new Response("Introuvable", { status: 404 });

  const nom = nomFichierDate(pdf.date);
  const ascii = nom.replace(/[^\x20-\x7e]+/g, "_").replace(/"/g, "");
  const disposition = request.nextUrl.searchParams.get("telecharger") === "1" ? "attachment" : "inline";
  return new Response(pdf.contenu, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nom)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
