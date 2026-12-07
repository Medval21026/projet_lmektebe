import type { Livre, TypeLivre } from "./types";

/*
 * Achats pour clients (الشراء حسب طلب الزبون) de « Ma librairie » :
 * types partagés client / serveur.
 */

/** État calculé par la base (vue suivi_demandes_clients_librairie) d'après les opérations réelles. */
export type StatutDemande = "en_attente" | "achete" | "partiellement_livre" | "termine" | "annule";
export const STATUTS_DEMANDE: readonly StatutDemande[] = ["en_attente", "achete", "partiellement_livre", "termine", "annule"];
export const estStatutDemande = (v: unknown): v is StatutDemande => (STATUTS_DEMANDE as readonly unknown[]).includes(v);

export type AchatDemande = {
  prixAchat: number;
  quantiteAchetee: number;
  /** Exemplaires réservés au client (min(achetée, demandée)) */
  quantiteReservee: number;
  quantiteSupplementaire: number;
  /** Supplément ajouté aux « Livres de commerce » (sur confirmation) */
  supplementAjoute: boolean;
  vendeur: string | null;
  dateAchat: string;
};

export type DemandeClient = {
  id: number;
  telephone: string | null;
  nomLivre: string;
  quantiteDemandee: number;
  prixConvenu: number | null;
  dateDemande: string;
  dateAnnulation: string | null;
  statut: StatutDemande;
  achat: AchatDemande | null;
  quantiteVendue: number;
  montantVendu: number;
  derniereVente: string | null;
  /** Livre réservé au client (après l'achat) : vendu avec la vente habituelle de Ma librairie */
  livre: Livre | null;
  /** Clôture après livraison partielle (« Libérer le reste ») */
  dateCloture: string | null;
  /** Exemplaires passés dans « Les livres de commerce » (annulation ou clôture) */
  liberation: { quantite: number; livreId: number } | null;
  /** Livre de « Les livres de commerce » du même nom, qui recevra les exemplaires (sinon un livre est créé) */
  livreCommerce: { id: number; nom: string; stock: number; type: TypeLivre } | null;
};

/** Même normalisation que public.normaliser_nom_livre (casse et espaces ignorés). */
export const normaliserNomLivre = (nom: string) => nom.replace(/\s+/g, " ").trim().toLowerCase();

/** « Libérer le reste » possible : déjà livré en partie, exemplaires encore réservés, ni annulée ni clôturée. */
export const peutLibererReste = (d: DemandeClient) =>
  d.statut !== "annule" && d.dateCloture === null && d.quantiteVendue > 0 && (d.livre?.stock ?? 0) > 0;

/** Modification possible tant que la demande n'est ni annulée ni terminée. */
export const peutModifier = (d: DemandeClient) => d.statut !== "annule" && d.statut !== "termine";

/** Suppression : Annulée ou Terminée, sans exemplaire encore réservé (sinon « Libérer le reste » d'abord). */
export const peutSupprimer = (d: DemandeClient) =>
  d.statut === "annule" || (d.statut === "termine" && !peutLibererReste(d));

/**
 * Demande Terminée (tout livré, plus rien en réserve) dont le livre n'existe pas encore
 * dans « Les livres de commerce » : on peut l'y ajouter (fiche à stock 0).
 */
export const peutAjouterCommerce = (d: DemandeClient) =>
  d.statut === "termine" && d.livre !== null && d.livreCommerce === null && d.liberation === null && !peutLibererReste(d);

export type ResultatAjoutCommerce =
  | { statut: "succes"; nomLivre: string }
  | { statut: "erreur"; erreur: CleErreurDemande };

export type ResultatSuppression =
  | { statut: "succes"; nomLivre: string }
  | { statut: "erreur"; erreur: CleErreurDemande };

/** Longueurs maximales (mêmes limites que les contraintes SQL). */
export const TELEPHONE_LONGUEUR_MAX = 30;
export const NOM_LIVRE_LONGUEUR_MAX = 200;
export const VENDEUR_LONGUEUR_MAX = 200;

export type CleErreurDemande =
  | "bookNameRequired"
  | "phoneInvalid"
  | "quantityInvalid"
  | "agreedPriceInvalid"
  | "purchaseQuantityInvalid"
  | "purchasePriceInvalid"
  | "salePriceInvalid"
  | "typeInvalid"
  | "sellerInvalid"
  | "supplementChoiceRequired"
  | "stateChanged"
  | "alreadyDelivered"
  | "nothingToRelease"
  | "cannotDelete"
  | "alreadyInCommerce"
  | "notFound"
  | "generic";

export type ChampDemande = "telephone" | "nomLivre" | "quantite" | "prixConvenu";
export type ChampAchat = "quantite" | "prixAchat" | "type" | "prixVente" | "vendeur" | "supplement";

export type ResultatDemande =
  | { statut: "succes"; nomLivre: string }
  | { statut: "erreur"; erreur?: CleErreurDemande; champs?: Partial<Record<ChampDemande, CleErreurDemande>> };

export type DonneesAchat = {
  quantite: string;
  prixAchat: string;
  type: TypeLivre | "";
  prixVente: string;
  vendeur: string;
  /** null = pas encore choisi (obligatoire s'il y a des exemplaires supplémentaires) */
  ajouterSupplement: boolean | null;
};

export type ResultatAchat =
  | { statut: "succes"; nomLivre: string; quantiteAchetee: number; quantiteSupplementaire: number; supplementAjoute: boolean }
  | { statut: "erreur"; erreur?: CleErreurDemande; champs?: Partial<Record<ChampAchat, CleErreurDemande>> };

export type ResultatAnnulation =
  | { statut: "succes"; nomLivre: string; exemplairesLiberes: number }
  | { statut: "erreur"; erreur: CleErreurDemande };

export type ResultatLiberation =
  | { statut: "succes"; nomLivre: string; exemplairesLiberes: number }
  | { statut: "erreur"; erreur: CleErreurDemande };
