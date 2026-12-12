export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      achats_entrepot: {
        Row: {
          date_achat: string
          id: number
        }
        ComputedFields: never
        Insert: {
          date_achat?: string
          id?: never
        }
        Update: {
          date_achat?: string
          id?: never
        }
        Relationships: []
      }
      achats_librairie: {
        Row: {
          date_achat: string
          id: number
        }
        ComputedFields: never
        Insert: {
          date_achat?: string
          id?: never
        }
        Update: {
          date_achat?: string
          id?: never
        }
        Relationships: []
      }
      ajustements_associes: {
        Row: {
          bibliotheque_id: number
          date_ajustement: string
          id: number
          livre_associe_id: number
          mouvement_entrepot_id: number | null
          quantite: number
          stock_apres: number
          stock_avant: number
        }
        ComputedFields: never
        Insert: {
          bibliotheque_id: number
          date_ajustement?: string
          id?: never
          livre_associe_id: number
          mouvement_entrepot_id?: number | null
          quantite: number
          stock_apres: number
          stock_avant: number
        }
        Update: {
          bibliotheque_id?: number
          date_ajustement?: string
          id?: never
          livre_associe_id?: number
          mouvement_entrepot_id?: number | null
          quantite?: number
          stock_apres?: number
          stock_avant?: number
        }
        Relationships: [
          {
            foreignKeyName: "ajustements_associes_mouvement_entrepot_id_fkey"
            columns: ["mouvement_entrepot_id"]
            isOneToOne: true
            referencedRelation: "mouvements_stock"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ajustements_associes_livre_fk"
            columns: ["livre_associe_id", "bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "livres_associes"
            referencedColumns: ["id", "bibliotheque_id"]
          },
        ]
      }
      bibliotheques_associees: {
        Row: {
          created_at: string
          date_creation: string
          id: number
          nom: string
          pourcentage_commission: number
          telephone: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_creation?: string
          id?: never
          nom: string
          pourcentage_commission: number
          telephone?: string | null
        }
        Update: {
          created_at?: string
          date_creation?: string
          id?: never
          nom?: string
          pourcentage_commission?: number
          telephone?: string | null
        }
        Relationships: [

        ]
      }
      bibliotheques_autres: {
        Row: {
          adresse: string | null
          created_at: string
          id: number
          logo_url: string | null
          nom: string
          pourcentage_commission: number
          telephone: string | null
        }
        ComputedFields: never
        Insert: {
          adresse?: string | null
          created_at?: string
          id?: never
          logo_url?: string | null
          nom: string
          pourcentage_commission: number
          telephone?: string | null
        }
        Update: {
          adresse?: string | null
          created_at?: string
          id?: never
          logo_url?: string | null
          nom?: string
          pourcentage_commission?: number
          telephone?: string | null
        }
        Relationships: []
      }
      demandes_clients_librairie: {
        Row: {
          achat_id: number | null
          date_achat: string | null
          date_annulation: string | null
          date_cloture: string | null
          date_demande: string
          id: number
          livre_id: number | null
          livre_libere_id: number | null
          livre_supplement_id: number | null
          nom_livre: string
          prix_achat_unitaire: number | null
          prix_convenu: number | null
          quantite_achetee: number | null
          quantite_demandee: number
          quantite_liberee: number | null
          quantite_reservee: number | null
          quantite_supplementaire: number | null
          supplement_ajoute: boolean | null
          telephone_client: string | null
          vendeur: string | null
        }
        ComputedFields: never
        Insert: {
          achat_id?: number | null
          date_achat?: string | null
          date_annulation?: string | null
          date_cloture?: string | null
          date_demande?: string
          id?: never
          livre_id?: number | null
          livre_libere_id?: number | null
          livre_supplement_id?: number | null
          nom_livre: string
          prix_achat_unitaire?: number | null
          prix_convenu?: number | null
          quantite_achetee?: number | null
          quantite_demandee: number
          quantite_liberee?: number | null
          quantite_reservee?: number | null
          quantite_supplementaire?: number | null
          supplement_ajoute?: boolean | null
          telephone_client?: string | null
          vendeur?: string | null
        }
        Update: {
          achat_id?: number | null
          date_achat?: string | null
          date_annulation?: string | null
          date_cloture?: string | null
          date_demande?: string
          id?: never
          livre_id?: number | null
          livre_libere_id?: number | null
          livre_supplement_id?: number | null
          nom_livre?: string
          prix_achat_unitaire?: number | null
          prix_convenu?: number | null
          quantite_achetee?: number | null
          quantite_demandee?: number
          quantite_liberee?: number | null
          quantite_reservee?: number | null
          quantite_supplementaire?: number | null
          supplement_ajoute?: boolean | null
          telephone_client?: string | null
          vendeur?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "demandes_clients_librairie_achat_id_fkey"
            columns: ["achat_id"]
            isOneToOne: true
            referencedRelation: "achats_librairie"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandes_clients_librairie_livre_id_fkey"
            columns: ["livre_id"]
            isOneToOne: true
            referencedRelation: "livres_librairie"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandes_clients_librairie_livre_libere_id_fkey"
            columns: ["livre_libere_id"]
            isOneToOne: false
            referencedRelation: "livres_librairie"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandes_clients_librairie_livre_supplement_id_fkey"
            columns: ["livre_supplement_id"]
            isOneToOne: false
            referencedRelation: "livres_librairie"
            referencedColumns: ["id"]
          },
        ]
      }
      depots_autres: {
        Row: {
          bibliotheque_id: number
          date_depot: string
          id: number
        }
        ComputedFields: never
        Insert: {
          bibliotheque_id: number
          date_depot?: string
          id?: never
        }
        Update: {
          bibliotheque_id?: number
          date_depot?: string
          id?: never
        }
        Relationships: [
          {
            foreignKeyName: "depots_autres_bibliotheque_id_fkey"
            columns: ["bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "bibliotheques_autres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depots_autres_bibliotheque_id_fkey"
            columns: ["bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "soldes_bibliotheques_autres"
            referencedColumns: ["bibliotheque_id"]
          },
        ]
      }
      details_achats_entrepot: {
        Row: {
          achat_id: number
          id: number
          livre_id: number
          prix_achat_unitaire: number
          quantite: number
        }
        ComputedFields: never
        Insert: {
          achat_id: number
          id?: never
          livre_id: number
          prix_achat_unitaire: number
          quantite: number
        }
        Update: {
          achat_id?: number
          id?: never
          livre_id?: number
          prix_achat_unitaire?: number
          quantite?: number
        }
        Relationships: [
          {
            foreignKeyName: "details_achats_entrepot_achat_id_fkey"
            columns: ["achat_id"]
            isOneToOne: false
            referencedRelation: "achats_entrepot"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "details_achats_entrepot_livre_id_fkey"
            columns: ["livre_id"]
            isOneToOne: false
            referencedRelation: "livres_entrepot"
            referencedColumns: ["id"]
          },
        ]
      }
      details_achats_librairie: {
        Row: {
          achat_id: number
          id: number
          livre_id: number
          prix_achat_unitaire: number
          quantite: number
        }
        ComputedFields: never
        Insert: {
          achat_id: number
          id?: never
          livre_id: number
          prix_achat_unitaire: number
          quantite: number
        }
        Update: {
          achat_id?: number
          id?: never
          livre_id?: number
          prix_achat_unitaire?: number
          quantite?: number
        }
        Relationships: [
          {
            foreignKeyName: "details_achats_librairie_achat_id_fkey"
            columns: ["achat_id"]
            isOneToOne: false
            referencedRelation: "achats_librairie"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "details_achats_librairie_livre_id_fkey"
            columns: ["livre_id"]
            isOneToOne: false
            referencedRelation: "livres_librairie"
            referencedColumns: ["id"]
          },
        ]
      }
      details_depots_autres: {
        Row: {
          bibliotheque_id: number
          depot_id: number
          id: number
          livre_id: number
          quantite: number
        }
        ComputedFields: never
        Insert: {
          bibliotheque_id: number
          depot_id: number
          id?: never
          livre_id: number
          quantite: number
        }
        Update: {
          bibliotheque_id?: number
          depot_id?: number
          id?: never
          livre_id?: number
          quantite?: number
        }
        Relationships: [
          {
            foreignKeyName: "details_depots_autres_depot_fk"
            columns: ["depot_id", "bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "depots_autres"
            referencedColumns: ["id", "bibliotheque_id"]
          },
          {
            foreignKeyName: "details_depots_autres_livre_fk"
            columns: ["livre_id", "bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "livres_autres"
            referencedColumns: ["id", "bibliotheque_id"]
          },
        ]
      }
      details_reglements_associes: {
        Row: {
          bibliotheque_id: number
          id: number
          livre_associe_id: number
          nom_livre: string
          prix_unitaire: number
          quantite: number
          reglement_id: number
          stock_apres: number
          stock_avant: number
          total: number
          type_livre: Database["public"]["Enums"]["type_livre"]
        }
        ComputedFields: never
        Insert: {
          bibliotheque_id: number
          id?: never
          livre_associe_id: number
          nom_livre: string
          prix_unitaire: number
          quantite: number
          reglement_id: number
          stock_apres: number
          stock_avant: number
          total: number
          type_livre: Database["public"]["Enums"]["type_livre"]
        }
        Update: {
          bibliotheque_id?: number
          id?: never
          livre_associe_id?: number
          nom_livre?: string
          prix_unitaire?: number
          quantite?: number
          reglement_id?: number
          stock_apres?: number
          stock_avant?: number
          total?: number
          type_livre?: Database["public"]["Enums"]["type_livre"]
        }
        Relationships: [
          {
            foreignKeyName: "details_reglements_associes_livre_fk"
            columns: ["livre_associe_id", "bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "livres_associes"
            referencedColumns: ["id", "bibliotheque_id"]
          },
          {
            foreignKeyName: "details_reglements_associes_reglement_fk"
            columns: ["reglement_id", "bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "reglements_associes"
            referencedColumns: ["id", "bibliotheque_id"]
          },
        ]
      }
      details_reglements_bibliotheques_autres: {
        Row: {
          id: number
          livre_id: number
          nom_livre: string
          part_bibliotheque: number
          prix_unitaire: number
          quantite: number
          reglement_id: number
          total_commission: number
          total_ventes: number
        }
        ComputedFields: never
        Insert: {
          id?: never
          livre_id: number
          nom_livre: string
          part_bibliotheque: number
          prix_unitaire: number
          quantite: number
          reglement_id: number
          total_commission: number
          total_ventes: number
        }
        Update: {
          id?: never
          livre_id?: number
          nom_livre?: string
          part_bibliotheque?: number
          prix_unitaire?: number
          quantite?: number
          reglement_id?: number
          total_commission?: number
          total_ventes?: number
        }
        Relationships: [
          {
            foreignKeyName: "details_reglements_bibliotheques_autres_livre_id_fkey"
            columns: ["livre_id"]
            isOneToOne: false
            referencedRelation: "livres_autres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "details_reglements_bibliotheques_autres_reglement_id_fkey"
            columns: ["reglement_id"]
            isOneToOne: false
            referencedRelation: "reglements_bibliotheques_autres"
            referencedColumns: ["id"]
          },
        ]
      }
      details_transferts_associes: {
        Row: {
          bibliotheque_id: number
          id: number
          livre_associe_id: number
          livre_entrepot_id: number
          prix_vente: number
          quantite: number
          stock_entrepot_apres: number
          transfert_id: number
        }
        ComputedFields: never
        Insert: {
          bibliotheque_id?: number
          id?: never
          livre_associe_id?: number
          livre_entrepot_id: number
          prix_vente?: number
          quantite: number
          stock_entrepot_apres?: number
          transfert_id: number
        }
        Update: {
          bibliotheque_id?: number
          id?: never
          livre_associe_id?: number
          livre_entrepot_id?: number
          prix_vente?: number
          quantite?: number
          stock_entrepot_apres?: number
          transfert_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "details_transferts_associes_livre_entrepot_id_fkey"
            columns: ["livre_entrepot_id"]
            isOneToOne: false
            referencedRelation: "livres_entrepot"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "details_transferts_associes_livre_fk"
            columns: ["livre_associe_id", "bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "livres_associes"
            referencedColumns: ["id", "bibliotheque_id"]
          },
          {
            foreignKeyName: "details_transferts_associes_transfert_fk"
            columns: ["transfert_id", "bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "transferts_associes"
            referencedColumns: ["id", "bibliotheque_id"]
          },
        ]
      }
      details_ventes_entrepot: {
        Row: {
          id: number
          livre_id: number
          prix_unitaire: number
          quantite: number
          vente_id: number
        }
        ComputedFields: never
        Insert: {
          id?: never
          livre_id: number
          prix_unitaire: number
          quantite: number
          vente_id: number
        }
        Update: {
          id?: never
          livre_id?: number
          prix_unitaire?: number
          quantite?: number
          vente_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "details_ventes_entrepot_livre_id_fkey"
            columns: ["livre_id"]
            isOneToOne: false
            referencedRelation: "livres_entrepot"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "details_ventes_entrepot_vente_id_fkey"
            columns: ["vente_id"]
            isOneToOne: false
            referencedRelation: "ventes_entrepot"
            referencedColumns: ["id"]
          },
        ]
      }
      details_ventes_librairie: {
        Row: {
          id: number
          livre_id: number
          prix_unitaire: number
          quantite: number
          vente_id: number
        }
        ComputedFields: never
        Insert: {
          id?: never
          livre_id: number
          prix_unitaire: number
          quantite: number
          vente_id: number
        }
        Update: {
          id?: never
          livre_id?: number
          prix_unitaire?: number
          quantite?: number
          vente_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "details_ventes_librairie_livre_id_fkey"
            columns: ["livre_id"]
            isOneToOne: false
            referencedRelation: "livres_librairie"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "details_ventes_librairie_vente_id_fkey"
            columns: ["vente_id"]
            isOneToOne: false
            referencedRelation: "ventes_librairie"
            referencedColumns: ["id"]
          },
        ]
      }
      details_ventes_livres_autres: {
        Row: {
          bibliotheque_id: number
          id: number
          livre_id: number
          montant_commission: number | null
          montant_proprietaire: number | null
          montant_total: number | null
          pourcentage_commission: number
          prix_unitaire: number
          quantite: number
          vente_id: number
        }
        ComputedFields: never
        Insert: {
          bibliotheque_id: number
          id?: never
          livre_id: number
          montant_commission?: never
          montant_proprietaire?: never
          montant_total?: never
          pourcentage_commission: number
          prix_unitaire: number
          quantite: number
          vente_id: number
        }
        Update: {
          bibliotheque_id?: number
          id?: never
          livre_id?: number
          montant_commission?: never
          montant_proprietaire?: never
          montant_total?: never
          pourcentage_commission?: number
          prix_unitaire?: number
          quantite?: number
          vente_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "details_ventes_livres_autres_livre_fk"
            columns: ["livre_id", "bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "livres_autres"
            referencedColumns: ["id", "bibliotheque_id"]
          },
          {
            foreignKeyName: "details_ventes_livres_autres_vente_id_fkey"
            columns: ["vente_id"]
            isOneToOne: false
            referencedRelation: "ventes_livres_autres"
            referencedColumns: ["id"]
          },
        ]
      }
      livres_associes: {
        Row: {
          bibliotheque_id: number
          created_at: string
          id: number
          livre_entrepot_id: number
          prix_vente: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bibliotheque_id: number
          created_at?: string
          id?: never
          livre_entrepot_id: number
          prix_vente: number
          updated_at?: string
        }
        Update: {
          bibliotheque_id?: number
          created_at?: string
          id?: never
          livre_entrepot_id?: number
          prix_vente?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "livres_associes_bibliotheque_id_fkey"
            columns: ["bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "bibliotheques_associees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "livres_associes_livre_entrepot_id_fkey"
            columns: ["livre_entrepot_id"]
            isOneToOne: false
            referencedRelation: "livres_entrepot"
            referencedColumns: ["id"]
          },
        ]
      }
      livres_autres: {
        Row: {
          bibliotheque_id: number
          created_at: string
          edition: string | null
          id: number
          image_url: string | null
          nom: string
          prix_vente: number
          type: Database["public"]["Enums"]["type_livre"]
        }
        ComputedFields: never
        Insert: {
          bibliotheque_id: number
          created_at?: string
          edition?: string | null
          id?: never
          image_url?: string | null
          nom: string
          prix_vente: number
          type: Database["public"]["Enums"]["type_livre"]
        }
        Update: {
          bibliotheque_id?: number
          created_at?: string
          edition?: string | null
          id?: never
          image_url?: string | null
          nom?: string
          prix_vente?: number
          type?: Database["public"]["Enums"]["type_livre"]
        }
        Relationships: [
          {
            foreignKeyName: "livres_autres_bibliotheque_id_fkey"
            columns: ["bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "bibliotheques_autres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "livres_autres_bibliotheque_id_fkey"
            columns: ["bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "soldes_bibliotheques_autres"
            referencedColumns: ["bibliotheque_id"]
          },
        ]
      }
      livres_entrepot: {
        Row: {
          created_at: string
          edition: string | null
          id: number
          image_url: string | null
          nom: string
          prix_vente: number
          type: Database["public"]["Enums"]["type_livre"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edition?: string | null
          id?: never
          image_url?: string | null
          nom: string
          prix_vente: number
          type: Database["public"]["Enums"]["type_livre"]
        }
        Update: {
          created_at?: string
          edition?: string | null
          id?: never
          image_url?: string | null
          nom?: string
          prix_vente?: number
          type?: Database["public"]["Enums"]["type_livre"]
        }
        Relationships: []
      }
      livres_librairie: {
        Row: {
          ajout_groupe: boolean
          created_at: string
          edition: string | null
          id: number
          image_url: string | null
          nom: string
          prix_vente: number
          propriete: string | null
          reserve_client: boolean
          type: Database["public"]["Enums"]["type_livre"]
        }
        ComputedFields: never
        Insert: {
          ajout_groupe?: boolean
          created_at?: string
          edition?: string | null
          id?: never
          image_url?: string | null
          nom: string
          prix_vente: number
          propriete?: string | null
          reserve_client?: boolean
          type: Database["public"]["Enums"]["type_livre"]
        }
        Update: {
          ajout_groupe?: boolean
          created_at?: string
          edition?: string | null
          id?: never
          image_url?: string | null
          nom?: string
          prix_vente?: number
          propriete?: string | null
          reserve_client?: boolean
          type?: Database["public"]["Enums"]["type_livre"]
        }
        Relationships: []
      }
      mouvements_stock: {
        Row: {
          date_mouvement: string
          id: number
          livre_autre_id: number | null
          livre_entrepot_id: number | null
          livre_id: number
          livre_librairie_id: number | null
          quantite: number
          systeme: Database["public"]["Enums"]["systeme_stock"]
          type_mouvement: Database["public"]["Enums"]["type_mouvement"]
        }
        ComputedFields: never
        Insert: {
          date_mouvement?: string
          id?: never
          livre_autre_id?: number | null
          livre_entrepot_id?: number | null
          livre_id: number
          livre_librairie_id?: number | null
          quantite: number
          systeme: Database["public"]["Enums"]["systeme_stock"]
          type_mouvement: Database["public"]["Enums"]["type_mouvement"]
        }
        Update: {
          date_mouvement?: string
          id?: never
          livre_autre_id?: number | null
          livre_entrepot_id?: number | null
          livre_id?: number
          livre_librairie_id?: number | null
          quantite?: number
          systeme?: Database["public"]["Enums"]["systeme_stock"]
          type_mouvement?: Database["public"]["Enums"]["type_mouvement"]
        }
        Relationships: [
          {
            foreignKeyName: "mouvements_stock_livre_autre_id_fkey"
            columns: ["livre_autre_id"]
            isOneToOne: false
            referencedRelation: "livres_autres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mouvements_stock_livre_entrepot_id_fkey"
            columns: ["livre_entrepot_id"]
            isOneToOne: false
            referencedRelation: "livres_entrepot"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mouvements_stock_livre_librairie_id_fkey"
            columns: ["livre_librairie_id"]
            isOneToOne: false
            referencedRelation: "livres_librairie"
            referencedColumns: ["id"]
          },
        ]
      }
      rapports_librairie: {
        Row: {
          chiffre_affaires: number
          date_debut: string
          date_fin: string
          date_generation: string
          date_regeneration: string | null
          id: number
          nombre_generations: number
          nombre_transactions: number
          pdf_chemin: string
          quantite_vendue: number
        }
        ComputedFields: never
        Insert: {
          chiffre_affaires?: number
          date_debut: string
          date_fin: string
          date_generation?: string
          date_regeneration?: string | null
          id?: never
          nombre_generations?: number
          nombre_transactions?: number
          pdf_chemin: string
          quantite_vendue?: number
        }
        Update: {
          chiffre_affaires?: number
          date_debut?: string
          date_fin?: string
          date_generation?: string
          date_regeneration?: string | null
          id?: never
          nombre_generations?: number
          nombre_transactions?: number
          pdf_chemin?: string
          quantite_vendue?: number
        }
        Relationships: []
      }
      reglements_associes: {
        Row: {
          bibliotheque_id: number
          date_reglement: string
          id: number
          montant_bibliotheque: number
          pourcentage_commission: number
          quantite_vendue: number
          total_commission: number
          total_ventes: number
        }
        ComputedFields: never
        Insert: {
          bibliotheque_id: number
          date_reglement?: string
          id?: never
          montant_bibliotheque: number
          pourcentage_commission: number
          quantite_vendue: number
          total_commission: number
          total_ventes: number
        }
        Update: {
          bibliotheque_id?: number
          date_reglement?: string
          id?: never
          montant_bibliotheque?: number
          pourcentage_commission?: number
          quantite_vendue?: number
          total_commission?: number
          total_ventes?: number
        }
        Relationships: [
          {
            foreignKeyName: "reglements_associes_bibliotheque_id_fkey"
            columns: ["bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "bibliotheques_associees"
            referencedColumns: ["id"]
          },
        ]
      }
      reglements_bibliotheques_autres: {
        Row: {
          bibliotheque_id: number
          created_at: string
          date_debut: string | null
          date_fin: string | null
          date_reglement: string
          derniere_ligne_vente_id: number | null
          id: number
          montant: number
          pdf_chemin: string | null
          quantite_vendue: number | null
          total_commission: number | null
          total_ventes: number | null
        }
        ComputedFields: never
        Insert: {
          bibliotheque_id: number
          created_at?: string
          date_debut?: string | null
          date_fin?: string | null
          date_reglement?: string
          derniere_ligne_vente_id?: number | null
          id?: never
          montant: number
          pdf_chemin?: string | null
          quantite_vendue?: number | null
          total_commission?: number | null
          total_ventes?: number | null
        }
        Update: {
          bibliotheque_id?: number
          created_at?: string
          date_debut?: string | null
          date_fin?: string | null
          date_reglement?: string
          derniere_ligne_vente_id?: number | null
          id?: never
          montant?: number
          pdf_chemin?: string | null
          quantite_vendue?: number | null
          total_commission?: number | null
          total_ventes?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "reglements_bibliotheques_autres_bibliotheque_id_fkey"
            columns: ["bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "bibliotheques_autres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reglements_bibliotheques_autres_bibliotheque_id_fkey"
            columns: ["bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "soldes_bibliotheques_autres"
            referencedColumns: ["bibliotheque_id"]
          },
        ]
      }
      repartition_ajustements_associes: {
        Row: {
          ajustement_id: number
          detail_transfert_id: number
          id: number
          quantite: number
        }
        Insert: {
          ajustement_id: number
          detail_transfert_id: number
          id?: never
          quantite: number
        }
        Update: {
          ajustement_id?: number
          detail_transfert_id?: number
          id?: never
          quantite?: number
        }
        Relationships: [
          {
            foreignKeyName: "repartition_ajustements_associes_ajustement_id_fkey"
            columns: ["ajustement_id"]
            isOneToOne: false
            referencedRelation: "ajustements_associes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repartition_ajustements_associes_detail_transfert_id_fkey"
            columns: ["detail_transfert_id"]
            isOneToOne: false
            referencedRelation: "details_transferts_associes"
            referencedColumns: ["id"]
          },
        ]
      }
      seuils_stock_bibliotheques_autres: {
        Row: {
          bibliotheque_id: number
          date_modification: string
          seuil_faible: number
          seuil_rupture: number
        }
        ComputedFields: never
        Insert: {
          bibliotheque_id: number
          date_modification?: string
          seuil_faible: number
          seuil_rupture: number
        }
        Update: {
          bibliotheque_id?: number
          date_modification?: string
          seuil_faible?: number
          seuil_rupture?: number
        }
        Relationships: [
          {
            foreignKeyName: "seuils_stock_bibliotheques_autres_bibliotheque_id_fkey"
            columns: ["bibliotheque_id"]
            isOneToOne: true
            referencedRelation: "bibliotheques_autres"
            referencedColumns: ["id"]
          },
        ]
      }
      seuils_stock_espaces: {
        Row: {
          date_modification: string
          espace: string
          seuil_faible: number
          seuil_rupture: number
        }
        ComputedFields: never
        Insert: {
          date_modification?: string
          espace: string
          seuil_faible: number
          seuil_rupture: number
        }
        Update: {
          date_modification?: string
          espace?: string
          seuil_faible?: number
          seuil_rupture?: number
        }
        Relationships: []
      }
      stocks_associes: {
        Row: {
          livre_id: number
          quantite: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          livre_id: number
          quantite?: number
          updated_at?: string
        }
        Update: {
          livre_id?: number
          quantite?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stocks_associes_livre_id_fkey"
            columns: ["livre_id"]
            isOneToOne: true
            referencedRelation: "livres_associes"
            referencedColumns: ["id"]
          },
        ]
      }
      stocks_autres: {
        Row: {
          livre_id: number
          quantite: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          livre_id: number
          quantite?: number
          updated_at?: string
        }
        Update: {
          livre_id?: number
          quantite?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stocks_autres_livre_id_fkey"
            columns: ["livre_id"]
            isOneToOne: true
            referencedRelation: "livres_autres"
            referencedColumns: ["id"]
          },
        ]
      }
      stocks_entrepot: {
        Row: {
          livre_id: number
          quantite: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          livre_id: number
          quantite?: number
          updated_at?: string
        }
        Update: {
          livre_id?: number
          quantite?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stocks_entrepot_livre_id_fkey"
            columns: ["livre_id"]
            isOneToOne: true
            referencedRelation: "livres_entrepot"
            referencedColumns: ["id"]
          },
        ]
      }
      stocks_librairie: {
        Row: {
          livre_id: number
          quantite: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          livre_id: number
          quantite?: number
          updated_at?: string
        }
        Update: {
          livre_id?: number
          quantite?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stocks_librairie_livre_id_fkey"
            columns: ["livre_id"]
            isOneToOne: true
            referencedRelation: "livres_librairie"
            referencedColumns: ["id"]
          },
        ]
      }
      transferts_associes: {
        Row: {
          bibliotheque_id: number
          date_transfert: string
          id: number
        }
        ComputedFields: never
        Insert: {
          bibliotheque_id: number
          date_transfert?: string
          id?: never
        }
        Update: {
          bibliotheque_id?: number
          date_transfert?: string
          id?: never
        }
        Relationships: [
          {
            foreignKeyName: "transferts_associes_bibliotheque_id_fkey"
            columns: ["bibliotheque_id"]
            isOneToOne: false
            referencedRelation: "bibliotheques_associees"
            referencedColumns: ["id"]
          },
        ]
      }
      ventes_entrepot: {
        Row: {
          date_vente: string
          id: number
        }
        ComputedFields: never
        Insert: {
          date_vente?: string
          id?: never
        }
        Update: {
          date_vente?: string
          id?: never
        }
        Relationships: []
      }
      ventes_groupe_entrepot: {
        Row: {
          date_creation: string
          id: number
          nom_client: string
          pdf_chemin: string | null
          pdf_date: string | null
          reference: string
          telephone_client: string | null
          vente_id: number
        }
        ComputedFields: never
        Insert: {
          date_creation?: string
          id?: never
          nom_client: string
          pdf_chemin?: string | null
          pdf_date?: string | null
          reference: string
          telephone_client?: string | null
          vente_id: number
        }
        Update: {
          date_creation?: string
          id?: never
          nom_client?: string
          pdf_chemin?: string | null
          pdf_date?: string | null
          reference?: string
          telephone_client?: string | null
          vente_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "ventes_groupe_entrepot_vente_id_fkey"
            columns: ["vente_id"]
            isOneToOne: true
            referencedRelation: "ventes_entrepot"
            referencedColumns: ["id"]
          },
        ]
      }
      ventes_groupe_librairie: {
        Row: {
          date_creation: string
          date_retrait: string | null
          id: number
          nom_client: string
          pdf_chemin: string | null
          pdf_date: string | null
          reference: string
          telephone_client: string | null
          vente_id: number
        }
        ComputedFields: never
        Insert: {
          date_creation?: string
          date_retrait?: string | null
          id?: never
          nom_client: string
          pdf_chemin?: string | null
          pdf_date?: string | null
          reference: string
          telephone_client?: string | null
          vente_id: number
        }
        Update: {
          date_creation?: string
          date_retrait?: string | null
          id?: never
          nom_client?: string
          pdf_chemin?: string | null
          pdf_date?: string | null
          reference?: string
          telephone_client?: string | null
          vente_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "ventes_groupe_librairie_vente_id_fkey"
            columns: ["vente_id"]
            isOneToOne: true
            referencedRelation: "ventes_librairie"
            referencedColumns: ["id"]
          },
        ]
      }
      ventes_librairie: {
        Row: {
          date_vente: string
          id: number
        }
        ComputedFields: never
        Insert: {
          date_vente?: string
          id?: never
        }
        Update: {
          date_vente?: string
          id?: never
        }
        Relationships: []
      }
      ventes_livres_autres: {
        Row: {
          date_vente: string
          id: number
        }
        ComputedFields: never
        Insert: {
          date_vente?: string
          id?: never
        }
        Update: {
          date_vente?: string
          id?: never
        }
        Relationships: []
      }
    }
    Views: {
      soldes_bibliotheques_autres: {
        Row: {
          bibliotheque_id: number | null
          nom: string | null
          solde_restant: number | null
          total_commission: number | null
          total_du_proprietaire: number | null
          total_regle: number | null
          total_ventes: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      suivi_demandes_clients_librairie: {
        Row: {
          achat_id: number | null
          date_achat: string | null
          date_annulation: string | null
          date_cloture: string | null
          date_demande: string | null
          derniere_vente: string | null
          id: number | null
          livre_id: number | null
          livre_libere_id: number | null
          livre_supplement_id: number | null
          montant_vendu: number | null
          nom_livre: string | null
          prix_achat_unitaire: number | null
          prix_convenu: number | null
          quantite_achetee: number | null
          quantite_demandee: number | null
          quantite_liberee: number | null
          quantite_reservee: number | null
          quantite_supplementaire: number | null
          quantite_vendue: number | null
          statut: string | null
          supplement_ajoute: boolean | null
          telephone_client: string | null
          vendeur: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "demandes_clients_librairie_achat_id_fkey"
            columns: ["achat_id"]
            isOneToOne: true
            referencedRelation: "achats_librairie"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandes_clients_librairie_livre_id_fkey"
            columns: ["livre_id"]
            isOneToOne: true
            referencedRelation: "livres_librairie"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandes_clients_librairie_livre_libere_id_fkey"
            columns: ["livre_libere_id"]
            isOneToOne: false
            referencedRelation: "livres_librairie"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandes_clients_librairie_livre_supplement_id_fkey"
            columns: ["livre_supplement_id"]
            isOneToOne: false
            referencedRelation: "livres_librairie"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      ajuster_stock_associe: {
        Args: { p_livre_id: number; p_nouvelle: number; p_quantite_attendue: number }
        Returns: {
          ajustement_id: number
          nouvelle_quantite: number
        }[]
      }
      annuler_demande_client_librairie: {
        Args: { p_demande_id: number }
        Returns: undefined
      }
      creer_livre_depot_autres: {
        Args: {
          p_bibliotheque_id: number
          p_date_depot?: string
          p_edition: string
          p_image_url: string
          p_nom: string
          p_prix_vente: number
          p_quantite: number
          p_type: Database["public"]["Enums"]["type_livre"]
        }
        Returns: {
          depot_id: number
          livre_id: number
        }[]
      }
      enregistrer_achat_demande_client_librairie: {
        Args: {
          p_ajouter_supplement?: boolean
          p_demande_id: number
          p_prix_achat: number
          p_prix_vente?: number
          p_quantite_achetee: number
          p_type: Database["public"]["Enums"]["type_livre"]
          p_vendeur?: string
        }
        Returns: number
      }
      enregistrer_achat_entrepot: {
        Args: { p_date_achat?: string; p_lignes: Json }
        Returns: number
      }
      enregistrer_achat_librairie: {
        Args: { p_date_achat?: string; p_lignes: Json }
        Returns: number
      }
      enregistrer_achat_multiple_librairie: {
        Args: { p_lignes: Json }
        Returns: {
          achat_id: number
          livres_crees: number
        }[]
      }
      enregistrer_depot_autres: {
        Args: {
          p_bibliotheque_id: number
          p_date_depot?: string
          p_lignes: Json
        }
        Returns: number
      }
      enregistrer_vente_entrepot: {
        Args: { p_date_vente?: string; p_lignes: Json }
        Returns: number
      }
      enregistrer_vente_groupe_entrepot: {
        Args: { p_lignes: Json; p_nom_client: string; p_telephone: string }
        Returns: {
          date_vente: string
          id: number
          reference: string
          vente_id: number
        }[]
      }
      enregistrer_vente_groupe_librairie: {
        Args: { p_lignes: Json; p_nom_client: string; p_telephone: string }
        Returns: {
          date_vente: string
          id: number
          reference: string
          vente_id: number
        }[]
      }
      enregistrer_vente_librairie: {
        Args: { p_date_vente?: string; p_lignes: Json }
        Returns: number
      }
      enregistrer_vente_livres_autres: {
        Args: { p_date_vente?: string; p_lignes: Json }
        Returns: number
      }
      liberer_reste_demande_client_librairie: {
        Args: { p_demande_id: number }
        Returns: number
      }
      livre_commerce_existant_librairie: {
        Args: { p_exclure?: number; p_nom: string }
        Returns: number
      }
      normaliser_nom_livre: { Args: { p_nom: string }; Returns: string }
      regler_bibliotheque_associee: {
        Args: { p_bibliotheque_id: number; p_commission: number; p_lignes: Json }
        Returns: {
          date_reglement: string
          reglement_id: number
        }[]
      }
      regler_bibliotheque_autres: {
        Args: {
          p_bibliotheque_id: number
          p_derniere_ligne: number
          p_total_ventes: number
        }
        Returns: number
      }
      supprimer_demande_client_librairie: {
        Args: { p_demande_id: number }
        Returns: undefined
      }
      supprimer_livre_ajout_groupe_librairie: {
        Args: { p_livre_id: number }
        Returns: string
      }
      transferer_livres_associes: {
        Args: { p_bibliotheque_id: number; p_lignes: Json }
        Returns: {
          date_transfert: string
          transfert_id: number
        }[]
      }
      supprimer_livre_autres: { Args: { p_livre_id: number }; Returns: string }
      transferer_reserve_vers_commerce_librairie: {
        Args: { p_livre_reserve: number; p_nom: string }
        Returns: Record<string, unknown>
      }
      verifier_lignes: { Args: { p_lignes: Json }; Returns: undefined }
    }
    Enums: {
      systeme_stock: "entrepot" | "librairie" | "autres"
      type_livre: "petit" | "moyen" | "grand"
      type_mouvement: "entree" | "sortie" | "ajustement"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      systeme_stock: ["entrepot", "librairie", "autres"],
      type_livre: ["petit", "moyen", "grand"],
      type_mouvement: ["entree", "sortie", "ajustement"],
    },
  },
} as const
