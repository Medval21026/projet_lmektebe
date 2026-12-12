import type { NextRequest } from "next/server";
import { reponseNonConnecte } from "@/lib/supabase/auth";
import { lirePdfVenteGroupe } from "@/lib/livres/vente-groupe";
import { nomFichierPdf } from "@/lib/livres/vente-groupe-types";

/*
 * PDF d'une vente par groupe, servi par l'application (le bucket est privé).
 * ?telecharger=1 : téléchargement ; sinon affichage (consultation, impression).
 * Le nom du fichier est celui du client : « Ahmed Mohamed.pdf ».
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/librairie/paiements/[id]/pdf">) {
  const refus = await reponseNonConnecte();
  if (refus) return refus;
  const { id } = await ctx.params;
  if (!/^\d{1,15}$/.test(id)) return new Response("Introuvable", { status: 404 });

  let pdf;
  try {
    pdf = await lirePdfVenteGroupe(Number(id));
  } catch (e) {
    console.error("PDF vente par groupe :", e);
    return new Response("Erreur", { status: 500 });
  }
  if (!pdf) return new Response("Introuvable", { status: 404 });

  const nom = nomFichierPdf(pdf.nomClient);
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
