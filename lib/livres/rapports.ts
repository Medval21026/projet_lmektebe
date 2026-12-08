import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import {
  RAPPORT_TAILLE_MAX,
  bornesPeriode,
  calculerRapport,
  cheminRapport,
  coutsMoyens,
  verifierPeriode,
  type DocumentRapport,
  type LigneVenteRapport,
  type Rapport,
  type ResultatEnregistrement,
  type ResultatPreparation,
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
 * même ligne, même fichier remplacé).
 */

export const BUCKET_RAPPORTS = "rapports";
const PAGE = 1000;
const LOT = 200;

/** Lignes de vente de la période (début inclus, toute la journée de fin incluse). */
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

/** Coût d'achat moyen des livres vendus (achats de Ma librairie). */
async function coutsDesLivres(ids: number[]): Promise<Map<number, number>> {
  const db = supabaseServer();
  const achats: { livreId: number; quantite: number; prixAchatUnitaire: number }[] = [];
  for (let i = 0; i < ids.length; i += LOT) {
    const { data, error } = await db
      .from("details_achats_librairie")
      .select("livre_id, quantite, prix_achat_unitaire")
      .in("livre_id", ids.slice(i, i + LOT));
    if (error) throw error;
    for (const a of data) achats.push({ livreId: a.livre_id, quantite: a.quantite, prixAchatUnitaire: Number(a.prix_achat_unitaire) });
  }
  return coutsMoyens(achats);
}

/** Calcule le rapport d'une période (période déjà vérifiée). */
export async function calculerRapportPeriode(debut: string, fin: string): Promise<Rapport> {
  const lignes = await lignesDeLaPeriode(debut, fin);
  const couts = await coutsDesLivres([...new Set(lignes.map((l) => l.livreId))]);
  return calculerRapport(debut, fin, lignes, couts);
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
 * Enregistre le PDF d'une période. Si la période a déjà un rapport, il n'est
 * remplacé que si `remplacer` est vrai (confirmation de l'utilisateur) :
 * même ligne, même fichier ; les autres rapports ne sont pas touchés.
 * Les totaux enregistrés sont recalculés ici, à partir de la base.
 */
export async function enregistrerRapport(debut: unknown, fin: unknown, fichier: unknown, remplacer: boolean): Promise<ResultatEnregistrement> {
  const invalide = verifierPeriode(debut, fin);
  if (invalide) return { statut: "erreur", erreur: invalide };
  const d = debut as string, f = fin as string;
  if (!(fichier instanceof Blob) || fichier.size === 0 || fichier.type !== "application/pdf") return { statut: "erreur", erreur: "pdfInvalid" };
  if (fichier.size > RAPPORT_TAILLE_MAX) return { statut: "erreur", erreur: "pdfTooLarge" };
  const octets = new Uint8Array(await fichier.arrayBuffer());
  if (new TextDecoder().decode(octets.subarray(0, 5)) !== "%PDF-") return { statut: "erreur", erreur: "pdfInvalid" };

  const db = supabaseServer();
  try {
    const existant = await rapportExistant(d, f);
    if (existant && !remplacer) return { statut: "erreur", erreur: "exists" };
    const rapport = await calculerRapportPeriode(d, f);
    const totaux = { chiffre_affaires: rapport.chiffreAffaires, nombre_transactions: rapport.transactions, quantite_vendue: rapport.quantite };

    const chemin = cheminRapport(d, f);
    const { error: envoi } = await db.storage.from(BUCKET_RAPPORTS).upload(chemin, octets, { contentType: "application/pdf", upsert: true });
    if (envoi) throw envoi;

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
    .select("id, date_debut, date_fin, chiffre_affaires, nombre_transactions, quantite_vendue, date_generation, date_regeneration")
    .order("date_debut", { ascending: false })
    .order("date_fin", { ascending: false });
  if (error) throw error;
  return data.map((r) => ({
    id: r.id,
    debut: r.date_debut,
    fin: r.date_fin,
    chiffreAffaires: Number(r.chiffre_affaires),
    transactions: r.nombre_transactions,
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
