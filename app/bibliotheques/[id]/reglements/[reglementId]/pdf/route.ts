import type { NextRequest } from "next/server";
import { reponseNonConnecte } from "@/lib/supabase/auth";
import { lirePdfReglement } from "@/lib/livres/reglements";
import { nomFichierReglement } from "@/lib/livres/reglements-types";

/*
 * PDF d'un règlement de bibliothèque, servi par l'application (le bucket est
 * privé). ?telecharger=1 : téléchargement ; sinon affichage.
 * Nom du fichier : « Reglement_2026-11-20_2026-12-08.pdf ».
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/bibliotheques/[id]/reglements/[reglementId]/pdf">) {
  const refus = await reponseNonConnecte();
  if (refus) return refus;
  const { id, reglementId } = await ctx.params;
  if (!/^\d{1,15}$/.test(id) || !/^\d{1,15}$/.test(reglementId)) return new Response("Introuvable", { status: 404 });

  let pdf;
  try {
    pdf = await lirePdfReglement(Number(id), Number(reglementId));
  } catch (e) {
    console.error("PDF règlement :", e);
    return new Response("Erreur", { status: 500 });
  }
  if (!pdf) return new Response("Introuvable", { status: 404 });

  const disposition = request.nextUrl.searchParams.get("telecharger") === "1" ? "attachment" : "inline";
  return new Response(pdf.contenu, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${nomFichierReglement(pdf.debut, pdf.fin)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
