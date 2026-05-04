export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

export type Kpis = {
  total_references: number;
  ca_global_achat: number;
  alertes_rupture: number;
  alertes_critiques_bestseller: number;
  alertes_inflation: number;
  produits_kitting: number;
  best_sellers: number;
  dormants: number;
  slow_moving: number;
  paires_cross_selling: number;
  bundle_candidates: number;
  bundles_fallback: number;
  bundles_cache: number;
  bundles_ia: number;
  bundles_avec_ia?: number;
  /** Gain potentiel via bundles IA/fallback (prix de vente suggéré × stock) */
  potentiel_cash_recovery: number;
  /** Gain potentiel Slow Moving + Dormants au prix Cost-Plus suggéré */
  potentiel_destock_global: number;
};

export type ParetoRow = {
  Classe: string;
  nb_produits: number;
  total_unites: number;
  total_ca: number;
  couverture_moyenne: number;
};

export type Produit = {
  Référence: string;
  Nom: string;
  Catégorie: string;
  Classe: string;
  Stock_Total: number;
  Unites_365j: number;
  Vitesse_Vente_Jour: number;
  Jours_Depuis_Vente: number;
  Jours_Couverture: number;
  Date_Commande_Ideale: string;
  Statut_Commande?: string;
  Commande_Aujourdhui?: number | boolean;
  /** Coût d'achat (base du Cost-Plus Pricing) */
  Prix_Reference: number;
  Prix_Achat_Moyen: number;
  Prix_Achat_Dernier: number;
  Variation_Prix_Achat_Pct: number;
  Tendance_Prix: string;
  Inflation_En_Hausse: number | boolean;
  Alerte_Rupture: number | boolean;
  Alerte_Critique_BestSeller: number | boolean;
  Ne_Pas_Vendre_Seul: number | boolean;
  Raison_Ne_Pas_Vendre_Seul: string;
  Prix_Web_Conseille?: number | null;
  Ecart_Prix_Web_Pct?: number;
  /** Remise d'obsolescence appliquée (ex: "25%") */
  Remise_Suggérée: string;
  /** Remise sous forme décimale (ex: 0.25) */
  Remise_Suggérée_Pct: number;
  /** Prix de vente final = coût × (1 + marge_cible) × (1 - remise_obsolescence) */
  Prix_Vente_Suggere: number;
  /** Marge bénéficiaire réelle restante après décote (peut être négative) */
  Marge_Suggeree_Pct: number;
  /** Gain de trésorerie estimé = stock × prix_vente_suggere */
  Gain_Tresorerie_Estime: number;
  CA_365j: number;
  En_Rupture_Totale?: number | boolean;
};

export type ProduitsResponse = {
  total: number;
  limite: number;
  offset: number;
  produits: Produit[];
};

export type PairesRow = {
  "Référence A": string;
  "Nom A"?: string;
  "Référence B": string;
  "Nom B"?: string;
  Fréquence: number;
  Support: number;
  "Support A"?: number;
  "Support B"?: number;
  "Confiance A->B": number;
  "Confiance B->A": number;
  Lift: number;
};

export type BundleRow = {
  Ref_Appel: string;
  Produit_Appel: string;
  Ref_A_Liquider: string;
  Produit_A_Liquider: string;
  Stock_A_Vider: number;
  Remise_Suggérée: string;
  Gain_Tresorerie_Estime: number;
  Strategie: string;
  Justification: string;
  IA_Utilisee?: number | boolean;
  Modele_IA?: string | null;
  Score_IA?: number | null;
  Raison_IA?: string | null;
};

export type ComplementaireItem = {
  reference: string;
  nom: string;
  source: string;
  score_ia: number | null;
  justification: string;
  strategie: string;
  cash_estime: number | null;
  remise: string | null;
};

/** Réponse de /api/complementaires/{ref} — produit = SELECT * depuis analyse_produits */
export type ComplementairesResponse = {
  produit: Produit;
  complementaires: ComplementaireItem[];
  total: number;
  breakdown: Record<string, number>;
};

export type MetaPipelineRow = {
  generated_at: string;
  table_name: string;
  source_key: string;
  row_count: number;
};

export type RunMetaRow = {
  generated_at: string;
  analysis_date: string;
  data_max_date: string;
  critical_coverage_days: number;
  procurement_lead_days: number;
  /** Marge cible Cost-Plus (ex: 0.30 pour 30%) */
  marge_cible_defaut?: number;
  web_pricing_enabled: number;
  bundle_ai_enabled?: number;
  bundle_ai_model?: string | null;
  bundle_ai_calls_attempted?: number;
  bundle_ai_calls_succeeded?: number;
  bundle_ai_bundles_count?: number;
};

export type MetaResponse = {
  pipeline: MetaPipelineRow[];
  run_meta?: RunMetaRow[];
  latest_run?: RunMetaRow | null;
};

// NOUVEAU TYPE AJOUTÉ ICI
export interface EvolutionRow {
  Mois: string;
  Total_Entrees: number;
  Total_Sorties: number;
  [key: string]: string | number; // Gère les clés dynamiques générées par le backend
}

export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, { cache: "no-store" });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`API ${path} failed: ${response.status} ${text}`);
  }
  return (await response.json()) as T;
}