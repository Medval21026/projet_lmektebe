import type { NextRequest } from "next/server";
import { lireRapport } from "@/lib/livres/rapports";
import { nomFichierRapport } from "@/lib/livres/rapports-types";

/*
 * PDF d'un rapport de ventes, servi par l'application (le bucket est privé).
 * ?telecharger=1 : téléchargement ; sinon affichage (consultation, impression).
 * Nom du fichier : « 2026-11-01 - 2026-11-30.pdf ».
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/librairie/rapports/[id]/pdf">) {
  const { id } = await ctx.params;
  if (!/^\d{1,15}$/.test(id)) return new Response("Introuvable", { status: 404 });

  let pdf;
  try {
    pdf = await lireRapport(Number(id));
  } catch (e) {
    console.error("PDF rapport :", e);
    return new Response("Erreur", { status: 500 });
  }
  if (!pdf) return new Response("Introuvable", { status: 404 });

  const nom = nomFichierRapport(pdf.debut, pdf.fin);
  const disposition = request.nextUrl.searchParams.get("telecharger") === "1" ? "attachment" : "inline";
  return new Response(pdf.contenu, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${nom}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
