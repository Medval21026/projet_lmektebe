import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import {
  RAPPORT_TAILLE_MAX,
  bornesPeriode,
  calculerRapport,
  cheminRapport,
  verifierPeriode,
  type DocumentRapport,
  type LigneVenteRapport,
  type Rapport,
  type ResultatEnregistrement,
  type ResultatEnvoi,
  type ResultatPreparation,
  type ResultatSuppression,
} from "./rapports-types";

/*
 * Rapports de ventes de « Ma librairie ».
 *
 * Source unique : les ventes réellement enregistrées de Ma librairie
 * (ventes_librairie + details_ventes_librairie). Les ventes normales, les
 * ventes par groupe et les ventes des livres achetés pour des clients y sont
 * toutes ; une demande pas encore vendue n'a aucune ligne de vente. L'Entrepôt
 * et les Bibliothèques des autres ont leurs propres tables : jamais lues ici.
 * Aucune vente n'est modifiée ni remise à zéro.
 *
 * Les PDF vont dans le bucket privé « rapports » (lu uniquement côté serveur) ;
 * une période = une ligne de rapports_librairie et un fichier (régénération :
 * même ligne, même fichier remplacé). Supprimer un rapport (x) retire sa ligne
 * et son fichier, jamais les ventes : il peut être régénéré à tout moment.
 */

export const BUCKET_RAPPORTS = "rapports";
const PAGE = 1000;

/**
 * TOUTES les lignes de vente de la période (début inclus, toute la journée de
 * fin incluse). Lecture par pages de 1000 (limite de Supabase par requête),
 * triées par id : aucune ligne n'est oubliée, même au-delà de 1000.
 */
async function lignesDeLaPeriode(debut: string, fin: string): Promise<LigneVenteRapport[]> {
  const db = supabaseServer();
  const { depuis, avant } = bornesPeriode(debut, fin);
  const lignes: LigneVenteRapport[] = [];
  for (let page = 0; ; page++) {
    const { data, error } = await db
      .from("details_ventes_librairie")
      .select("id, vente_id, livre_id, quantite, prix_unitaire, vente:ventes_librairie!inner(date_vente), livre:livres_librairie(nom)")
      .gte("vente.date_vente", depuis)
      .lt("vente.date_vente", avant)
      .order("id")
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw error;
    for (const d of data) {
      lignes.push({ venteId: d.vente_id, livreId: d.livre_id, nom: d.livre?.nom ?? `#${d.livre_id}`, quantite: d.quantite, prixUnitaire: Number(d.prix_unitaire) });
    }
    if (data.length < PAGE) break;
  }
  return lignes;
}

/** Calcule le rapport d'une période (période déjà vérifiée). */
export async function calculerRapportPeriode(debut: string, fin: string): Promise<Rapport> {
  return calculerRapport(debut, fin, await lignesDeLaPeriode(debut, fin));
}

async function rapportExistant(debut: string, fin: string) {
  const { data, error } = await supabaseServer()
    .from("rapports_librairie")
    .select("id, nombre_generations")
    .eq("date_debut", debut)
    .eq("date_fin", fin)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Données du rapport à dessiner, et si un rapport existe déjà pour cette période. */
export async function preparerRapport(debut: unknown, fin: unknown): Promise<ResultatPreparation> {
  const invalide = verifierPeriode(debut, fin);
  if (invalide) return { statut: "erreur", erreur: invalide };
  const d = debut as string, f = fin as string;
  try {
    const [rapport, existant] = await Promise.all([calculerRapportPeriode(d, f), rapportExistant(d, f)]);
    return { statut: "succes", rapport, existe: !!existant };
  } catch (e) {
    console.error("preparerRapport :", e);
    return { statut: "erreur", erreur: "generic" };
  }
}

/**
 * Étape 1 de l'enregistrement : vérifie la période et, si elle a déjà un
 * rapport, que le remplacement est confirmé ; renvoie une adresse signée où le
 * navigateur envoie le PDF directement dans le bucket privé (sans passer par le
 * serveur de l'application : un rapport de 1000 livres et plus pèse plusieurs Mo).
 * L'adresse ne vaut que pour le fichier de cette période ; le bucket n'accepte
 * que des PDF, jusqu'à RAPPORT_TAILLE_MAX.
 */
export async function preparerEnvoiRapport(debut: unknown, fin: unknown, remplacer: boolean): Promise<ResultatEnvoi> {
  const invalide = verifierPeriode(debut, fin);
  if (invalide) return { statut: "erreur", erreur: invalide };
  const d = debut as string, f = fin as string;
  try {
    if ((await rapportExistant(d, f)) && !remplacer) return { statut: "erreur", erreur: "exists" };
    const { data, error } = await supabaseServer().storage.from(BUCKET_RAPPORTS).createSignedUploadUrl(cheminRapport(d, f), { upsert: true });
    if (error) throw error;
    return { statut: "succes", url: data.signedUrl };
  } catch (e) {
    console.error("preparerEnvoiRapport :", e);
    return { statut: "erreur", erreur: "generic" };
  }
}

/** Début (5 octets) et taille du PDF envoyé, lus dans le bucket privé. */
async function lireEnTetePdf(chemin: string): Promise<{ entete: string; taille: number } | null> {
  const { data, error } = await supabaseServer().storage.from(BUCKET_RAPPORTS).createSignedUrl(chemin, 60);
  if (error || !data) return null;
  const r = await fetch(data.signedUrl, { headers: { Range: "bytes=0-4" }, cache: "no-store" });
  if (r.status !== 206 && r.status !== 200) return null;
  const entete = new TextDecoder().decode(new Uint8Array(await r.arrayBuffer()).subarray(0, 5));
  const taille = Number(r.headers.get("content-range")?.split("/")[1] ?? r.headers.get("content-length"));
  return { entete, taille };
}

/**
 * Étape 2 : le PDF est dans le bucket ; il est vérifié (vrai PDF, taille), puis
 * le rapport est enregistré. Une période déjà générée n'est mise à jour que si
 * `remplacer` est vrai (confirmation) : même ligne, même fichier ; les autres
 * rapports ne sont pas touchés. Les totaux sont recalculés ici, depuis la base.
 */
export async function enregistrerRapport(debut: unknown, fin: unknown, remplacer: boolean): Promise<ResultatEnregistrement> {
  const invalide = verifierPeriode(debut, fin);
  if (invalide) return { statut: "erreur", erreur: invalide };
  const d = debut as string, f = fin as string;
  const chemin = cheminRapport(d, f);
  const db = supabaseServer();
  try {
    const pdf = await lireEnTetePdf(chemin);
    if (!pdf || pdf.entete !== "%PDF-") return { statut: "erreur", erreur: "pdfInvalid" };
    if (!(pdf.taille <= RAPPORT_TAILLE_MAX)) return { statut: "erreur", erreur: "pdfTooLarge" };

    const existant = await rapportExistant(d, f);
    if (existant && !remplacer) return { statut: "erreur", erreur: "exists" };
    const rapport = await calculerRapportPeriode(d, f);
    const totaux = { chiffre_affaires: rapport.chiffreAffaires, nombre_transactions: rapport.transactions, quantite_vendue: rapport.quantite };

    if (existant) {
      const { error } = await db
        .from("rapports_librairie")
        .update({ ...totaux, pdf_chemin: chemin, date_regeneration: new Date().toISOString(), nombre_generations: existant.nombre_generations + 1 })
        .eq("id", existant.id);
      if (error) throw error;
      return { statut: "succes", id: existant.id };
    }
    const { data, error } = await db
      .from("rapports_librairie")
      .insert({ date_debut: d, date_fin: f, pdf_chemin: chemin, ...totaux })
      .select("id")
      .single();
    // 23505 : la même période vient d'être créée ailleurs (autre onglet)
    if (error?.code === "23505") return { statut: "erreur", erreur: "exists" };
    if (error) throw error;
    return { statut: "succes", id: data.id };
  } catch (e) {
    console.error("enregistrerRapport :", e);
    return { statut: "erreur", erreur: "generic" };
  }
}

/** Section Rapports : tous les rapports, les périodes les plus récentes d'abord. */
export async function listerRapports(): Promise<DocumentRapport[]> {
  const { data, error } = await supabaseServer()
    .from("rapports_librairie")
    .select("id, date_debut, date_fin, chiffre_affaires, quantite_vendue, date_generation, date_regeneration")
    .order("date_debut", { ascending: false })
    .order("date_fin", { ascending: false });
  if (error) throw error;
  return data.map((r) => ({
    id: r.id,
    debut: r.date_debut,
    fin: r.date_fin,
    chiffreAffaires: Number(r.chiffre_affaires),
    quantite: r.quantite_vendue,
    dateGeneration: r.date_regeneration ?? r.date_generation,
  }));
}

/** Contenu du PDF d'un rapport (lu côté serveur : le bucket est privé). */
export async function lireRapport(id: number): Promise<{ debut: string; fin: string; contenu: Blob } | null> {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const db = supabaseServer();
  const { data, error } = await db.from("rapports_librairie").select("date_debut, date_fin, pdf_chemin").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { data: contenu, error: telechargement } = await db.storage.from(BUCKET_RAPPORTS).download(data.pdf_chemin);
  if (telechargement) throw telechargement;
  return { debut: data.date_debut, fin: data.date_fin, contenu };
}

/**
 * Supprime un rapport (croix de la section Rapports, après confirmation) :
 * la ligne puis le fichier PDF. Les ventes ne sont pas touchées.
 */
export async function supprimerRapport(id: number): Promise<ResultatSuppression> {
  if (!Number.isSafeInteger(id) || id < 1) return { statut: "erreur", erreur: "notFound" };
  const db = supabaseServer();
  const { data, error } = await db.from("rapports_librairie").delete().eq("id", id).select("pdf_chemin");
  if (error) { console.error("supprimerRapport :", error); return { statut: "erreur", erreur: "generic" }; }
  const chemin = data?.[0]?.pdf_chemin;
  if (!chemin) return { statut: "erreur", erreur: "notFound" };
  // Le rapport n'est déjà plus listé ; si l'effacement du fichier échoue, il est seulement journalisé
  // (une régénération de la même période réécrit ce fichier).
  const { error: effacement } = await db.storage.from(BUCKET_RAPPORTS).remove([chemin]);
  if (effacement) console.error("supprimerRapport (fichier) :", effacement);
  return { statut: "succes" };
}
