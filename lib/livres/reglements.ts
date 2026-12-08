import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { BUCKET_RAPPORTS } from "./rapports";
import {
  REGLEMENT_PDF_TAILLE_MAX,
  cheminPdfReglement,
  joursDepuis,
  totaliser,
  type ApercuReglement,
  type CleErreurReglement,
  type LigneReglement,
  type Reglement,
  type ResultatApercu,
  type ResultatEnvoiReglement,
  type ResultatPdfReglement,
  type ResultatReglement,
  type ResumeReglement,
} from "./reglements-types";

/*
 * Règlement périodique d'une bibliothèque des autres.
 *
 * Le règlement lui-même (enregistrement, détail par livre, contrôle des
 * doublons) est fait par la base, en UNE transaction : regler_bibliotheque_autres.
 * Ici : l'aperçu de la confirmation, l'appel de la fonction, la lecture des
 * règlements et le PDF (bucket privé « rapports », dossier reglements/).
 * Aucune vente, commission, stock ou livre n'est modifié.
 */

const PAGE = 1000;
const valide = (id: number) => Number.isSafeInteger(id) && id > 0;

/** Début de la période en cours : dernier règlement, sinon création de la bibliothèque. */
export async function periodeEnCours(bibliothequeId: number): Promise<{ debut: string; depuisLigne: number; premier: boolean; nom: string } | null> {
  const db = supabaseServer();
  const [bib, dernier] = await Promise.all([
    db.from("bibliotheques_autres").select("nom, created_at").eq("id", bibliothequeId).maybeSingle(),
    db.from("reglements_bibliotheques_autres")
      .select("derniere_ligne_vente_id, date_fin")
      .eq("bibliotheque_id", bibliothequeId)
      .not("derniere_ligne_vente_id", "is", null)
      .order("derniere_ligne_vente_id", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (bib.error) throw bib.error;
  if (dernier.error) throw dernier.error;
  if (!bib.data) return null;
  return dernier.data?.date_fin && dernier.data.derniere_ligne_vente_id
    ? { debut: dernier.data.date_fin, depuisLigne: dernier.data.derniere_ligne_vente_id, premier: false, nom: bib.data.nom }
    : { debut: bib.data.created_at, depuisLigne: 0, premier: true, nom: bib.data.nom };
}

/**
 * Lignes de vente de la période (identifiant > dernière ligne réglée), lues
 * par pages de 1000 triées par id : aucune n'est oubliée.
 */
export async function lignesVentePeriode(bibliothequeId: number, depuisLigne: number) {
  const db = supabaseServer();
  const lignes: { id: number; livreId: number; nom: string; quantite: number; prixUnitaire: number; total: number; commission: number; part: number }[] = [];
  for (let page = 0; ; page++) {
    const { data, error } = await db
      .from("details_ventes_livres_autres")
      .select("id, livre_id, quantite, prix_unitaire, montant_total, montant_commission, montant_proprietaire, livre:livres_autres(nom)")
      .eq("bibliotheque_id", bibliothequeId)
      .gt("id", depuisLigne)
      .order("id")
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw error;
    for (const d of data) {
      lignes.push({
        id: d.id, livreId: d.livre_id, nom: d.livre?.nom ?? `#${d.livre_id}`, quantite: d.quantite, prixUnitaire: Number(d.prix_unitaire),
        total: Number(d.montant_total), commission: Number(d.montant_commission), part: Number(d.montant_proprietaire),
      });
    }
    if (data.length < PAGE) break;
  }
  return lignes;
}

/** Regroupe les lignes de vente par livre et par prix (même règle que la base), au centime près. */
function regrouper(lignes: Awaited<ReturnType<typeof lignesVentePeriode>>): LigneReglement[] {
  const groupes = new Map<string, { livreId: number; nom: string; quantite: number; prixUnitaire: number; v: number; c: number; p: number }>();
  for (const l of lignes) {
    const cle = `${l.livreId}|${l.prixUnitaire}`;
    const g = groupes.get(cle) ?? { livreId: l.livreId, nom: l.nom, quantite: 0, prixUnitaire: l.prixUnitaire, v: 0, c: 0, p: 0 };
    g.quantite += l.quantite;
    g.v += Math.round(l.total * 100);
    g.c += Math.round(l.commission * 100);
    g.p += Math.round(l.part * 100);
    groupes.set(cle, g);
  }
  return [...groupes.values()]
    .map((g) => ({ livreId: g.livreId, nom: g.nom, quantite: g.quantite, prixUnitaire: g.prixUnitaire, totalVentes: g.v / 100, commission: g.c / 100, partBibliotheque: g.p / 100 }))
    .sort((a, b) => b.totalVentes - a.totalVentes || a.nom.localeCompare(b.nom) || a.prixUnitaire - b.prixUnitaire);
}

/** Aperçu de la confirmation : période, nombre de jours, totaux (rien n'est enregistré). */
export async function apercuReglement(bibliothequeId: number): Promise<ResultatApercu> {
  if (!valide(bibliothequeId)) return { statut: "erreur", erreur: "notFound" };
  try {
    const periode = await periodeEnCours(bibliothequeId);
    if (!periode) return { statut: "erreur", erreur: "notFound" };
    const lignes = await lignesVentePeriode(bibliothequeId, periode.depuisLigne);
    const fin = new Date().toISOString();
    const apercu: ApercuReglement = {
      ...totaliser(regrouper(lignes)),
      debut: periode.debut,
      fin,
      jours: joursDepuis(periode.debut, fin),
      derniereLigne: lignes.length ? lignes[lignes.length - 1].id : null,
      premier: periode.premier,
    };
    return { statut: "succes", apercu };
  } catch (e) {
    console.error("apercuReglement :", e);
    return { statut: "erreur", erreur: "generic" };
  }
}

const ERREURS_BASE: Record<string, CleErreurReglement> = { DT020: "alreadySettled", DT021: "noSales", DT022: "changed", DT023: "nothingOwed", "23503": "notFound" };

/**
 * « Confirmer le règlement » : la base vérifie que les ventes sont exactement
 * celles de la confirmation (dernière ligne et total), enregistre le règlement
 * et son détail en une transaction, et refuse tout doublon.
 */
export async function reglerBibliotheque(bibliothequeId: number, derniereLigne: number, totalVentes: number): Promise<ResultatReglement> {
  if (!valide(bibliothequeId)) return { statut: "erreur", erreur: "notFound" };
  if (!valide(derniereLigne)) return { statut: "erreur", erreur: "noSales" };
  if (!Number.isFinite(totalVentes) || totalVentes < 0) return { statut: "erreur", erreur: "changed" };
  try {
    const { data, error } = await supabaseServer().rpc("regler_bibliotheque_autres", {
      p_bibliotheque_id: bibliothequeId,
      p_derniere_ligne: derniereLigne,
      p_total_ventes: totalVentes,
    });
    if (error) {
      const cle = ERREURS_BASE[error.code ?? ""];
      if (!cle) throw error;
      // Les ventes ont changé : nouvel aperçu, à confirmer de nouveau
      if (cle === "changed") {
        const a = await apercuReglement(bibliothequeId);
        return { statut: "erreur", erreur: cle, apercu: a.statut === "succes" ? a.apercu : undefined };
      }
      return { statut: "erreur", erreur: cle };
    }
    const reglement = await lireReglement(bibliothequeId, data);
    if (!reglement) throw new Error(`Règlement ${data} introuvable après enregistrement`);
    return { statut: "succes", reglement };
  } catch (e) {
    console.error("reglerBibliotheque :", e);
    return { statut: "erreur", erreur: "generic" };
  }
}

type LigneBase = {
  id: number; date_debut: string | null; date_fin: string | null; created_at: string; pdf_chemin: string | null;
  quantite_vendue: number | null; total_ventes: number | null; total_commission: number | null; montant: number;
};

function versResume(r: LigneBase): ResumeReglement {
  const debut = r.date_debut ?? r.created_at, fin = r.date_fin ?? r.created_at;
  return {
    id: r.id,
    debut,
    fin,
    jours: joursDepuis(debut, fin),
    creeLe: r.created_at,
    pdf: !!r.pdf_chemin,
    quantite: r.quantite_vendue ?? 0,
    totalVentes: Number(r.total_ventes ?? 0),
    commission: Number(r.total_commission ?? 0),
    partBibliotheque: Number(r.montant),
  };
}

const COLONNES = "id, date_debut, date_fin, created_at, pdf_chemin, quantite_vendue, total_ventes, total_commission, montant";

/** Règlements d'une bibliothèque (du plus récent au plus ancien), conservés pour toujours. */
export async function listerReglements(bibliothequeId: number): Promise<ResumeReglement[]> {
  const { data, error } = await supabaseServer()
    .from("reglements_bibliotheques_autres")
    .select(COLONNES)
    .eq("bibliotheque_id", bibliothequeId)
    .not("derniere_ligne_vente_id", "is", null)
    .order("derniere_ligne_vente_id", { ascending: false });
  if (error) throw error;
  return data.map(versResume);
}

/** Un règlement complet (totaux et détail figé par livre), s'il appartient à cette bibliothèque. */
export async function lireReglement(bibliothequeId: number, id: number): Promise<Reglement | null> {
  if (!valide(bibliothequeId) || !valide(id)) return null;
  const db = supabaseServer();
  const [r, details] = await Promise.all([
    db.from("reglements_bibliotheques_autres")
      .select(`${COLONNES}, bibliotheque_id, derniere_ligne_vente_id, bibliotheque:bibliotheques_autres(nom)`)
      .eq("id", id)
      .eq("bibliotheque_id", bibliothequeId)
      .maybeSingle(),
    db.from("details_reglements_bibliotheques_autres")
      .select("livre_id, nom_livre, quantite, prix_unitaire, total_ventes, total_commission, part_bibliotheque")
      .eq("reglement_id", id)
      .order("total_ventes", { ascending: false })
      .order("nom_livre")
      .order("prix_unitaire"),
  ]);
  if (r.error) throw r.error;
  if (details.error) throw details.error;
  if (!r.data || r.data.derniere_ligne_vente_id === null) return null;
  return {
    ...versResume(r.data),
    bibliothequeId: r.data.bibliotheque_id,
    bibliotheque: r.data.bibliotheque?.nom ?? "",
    lignes: details.data.map((d) => ({
      livreId: d.livre_id, nom: d.nom_livre, quantite: d.quantite, prixUnitaire: Number(d.prix_unitaire),
      totalVentes: Number(d.total_ventes), commission: Number(d.total_commission), partBibliotheque: Number(d.part_bibliotheque),
    })),
  };
}

/** Adresse signée où le navigateur envoie le PDF du règlement (ce fichier seulement). */
export async function preparerEnvoiPdfReglement(bibliothequeId: number, id: number): Promise<ResultatEnvoiReglement> {
  try {
    if (!(await lireReglement(bibliothequeId, id))) return { statut: "erreur", erreur: "notFound" };
    const { data, error } = await supabaseServer().storage.from(BUCKET_RAPPORTS)
      .createSignedUploadUrl(cheminPdfReglement(bibliothequeId, id), { upsert: true });
    if (error) throw error;
    return { statut: "succes", url: data.signedUrl };
  } catch (e) {
    console.error("preparerEnvoiPdfReglement :", e);
    return { statut: "erreur", erreur: "generic" };
  }
}

/** Le PDF envoyé est vérifié (vrai PDF, taille) puis rattaché au règlement (seule modification permise). */
export async function enregistrerPdfReglement(bibliothequeId: number, id: number): Promise<ResultatPdfReglement> {
  const chemin = cheminPdfReglement(bibliothequeId, id);
  const db = supabaseServer();
  try {
    if (!(await lireReglement(bibliothequeId, id))) return { statut: "erreur", erreur: "notFound" };
    const { data: signe, error: e1 } = await db.storage.from(BUCKET_RAPPORTS).createSignedUrl(chemin, 60);
    if (e1 || !signe) return { statut: "erreur", erreur: "pdfInvalid" };
    const r = await fetch(signe.signedUrl, { headers: { Range: "bytes=0-4" }, cache: "no-store" });
    if (r.status !== 206 && r.status !== 200) return { statut: "erreur", erreur: "pdfInvalid" };
    const entete = new TextDecoder().decode(new Uint8Array(await r.arrayBuffer()).subarray(0, 5));
    const taille = Number(r.headers.get("content-range")?.split("/")[1] ?? r.headers.get("content-length"));
    if (entete !== "%PDF-") return { statut: "erreur", erreur: "pdfInvalid" };
    if (!(taille <= REGLEMENT_PDF_TAILLE_MAX)) return { statut: "erreur", erreur: "pdfTooLarge" };
    const { error } = await db.from("reglements_bibliotheques_autres").update({ pdf_chemin: chemin }).eq("id", id).eq("bibliotheque_id", bibliothequeId);
    if (error) throw error;
    return { statut: "succes" };
  } catch (e) {
    console.error("enregistrerPdfReglement :", e);
    return { statut: "erreur", erreur: "generic" };
  }
}

/** Contenu du PDF d'un règlement (lu côté serveur : le bucket est privé). */
export async function lirePdfReglement(bibliothequeId: number, id: number): Promise<{ debut: string; fin: string; contenu: Blob } | null> {
  if (!valide(bibliothequeId) || !valide(id)) return null;
  const db = supabaseServer();
  const { data, error } = await db.from("reglements_bibliotheques_autres")
    .select("date_debut, date_fin, pdf_chemin").eq("id", id).eq("bibliotheque_id", bibliothequeId).maybeSingle();
  if (error) throw error;
  if (!data?.pdf_chemin || !data.date_debut || !data.date_fin) return null;
  const { data: contenu, error: telechargement } = await db.storage.from(BUCKET_RAPPORTS).download(data.pdf_chemin);
  if (telechargement) throw telechargement;
  return { debut: data.date_debut, fin: data.date_fin, contenu };
}

/** Rapports > Bibliothèques : les règlements de TOUTES les bibliothèques, regroupés par bibliothèque. */
export async function listerReglementsParBibliotheque(): Promise<Map<number, ResumeReglement[]>> {
  const { data, error } = await supabaseServer()
    .from("reglements_bibliotheques_autres")
    .select(`${COLONNES}, bibliotheque_id`)
    .not("derniere_ligne_vente_id", "is", null)
    .order("derniere_ligne_vente_id", { ascending: false });
  if (error) throw error;
  const parBibliotheque = new Map<number, ResumeReglement[]>();
  for (const r of data) {
    const liste = parBibliotheque.get(r.bibliotheque_id) ?? [];
    liste.push(versResume(r));
    parBibliotheque.set(r.bibliotheque_id, liste);
  }
  return parBibliotheque;
}
