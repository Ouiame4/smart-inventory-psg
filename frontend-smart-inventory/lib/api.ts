export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

export type Kpis = {
  total_references: number;
  references_pertinentes_approvisionnement?: number;
  alertes_rupture: number;
  alertes_critiques_bestseller: number;
  best_sellers: number;
  slow_moving: number;
  dormants: number;
  references_inactives_sans_stock?: number;
  alertes_inflation: number;
  produits_kitting: number;
  paires_cross_selling: number;
  bundles_ia: number;
  bundles_recommandes?: number;
  potentiel_cash_recovery: number;
  potentiel_destock_global: number;
  scoring_dormance_total?: number;
  alertes_dormance?: number;
  score_dormance_moyen?: number;
  previsions_demande?: number;
  alertes_forecast?: number;
};

export type ScoringKpis = {
  methode: string;
  cible: string;
  total_scored: number;
  alertes_dormance: number;
  score_dormance_moyen: number;
  score_dormance_max: number;
  stock_total_prioritaire: number;
  run_meta?: RunMetaRow | null;
  scoring_metrics?: ScoringMetricRow[];
};

export type ParetoRow = {
  Classe: string;
  Classe_ABC?: string;
  metric_pareto?: string;
  nb_produits: number;
  total_unites: number;
  total_ca: number;
  total_valeur_pareto?: number;
  pct_cumul_max?: number;
  couverture_moyenne: number;
};

export type Produit = {
  Référence: string;
  Nom: string;
  Catégorie: string;
  Classe: string;
  Classe_ABC?: string;
  Valeur_Pareto?: number;
  Pct_Cumul?: number;
  Metric_Pareto?: string;
  Stock_Total: number;
  Unites_365j: number;
  Vitesse_Vente_Jour: number;
  Jours_Depuis_Vente: number;
  Jours_Couverture: number;
  Derniere_Vente?: string;

  // Scoring métier — dormance et déstockage
  Score_Dormance_Metier?: number;
  Niveau_Priorite_Dormance?: string;
  Segment_Dormance_Metier?: string;
  Action_Dormance_Metier?: string;
  Alerte_Dormance_Metier?: number | boolean;
  Methode_Scoring_Dormance?: string;

  // Achats et inflation
  Prix_Achat_Moyen: number;
  Prix_Achat_Dernier: number;
  Variation_Prix_Achat_Pct: number;
  Tendance_Prix: string;
  Inflation_En_Hausse: number | boolean;

  // Alertes
  Alerte_Rupture: number | boolean;
  Alerte_Critique_BestSeller: number | boolean;
  Ne_Pas_Vendre_Seul: number | boolean;
  Raison_Ne_Pas_Vendre_Seul: string;
  En_Rupture_Totale?: number | boolean;
  Alerte_Rupture_Brute?: number | boolean;
  Pertinent_Approvisionnement?: number | boolean;
  Est_Inactif_Sans_Stock?: number | boolean;
  Rupture_Bruit_Exclu?: number | boolean;
  Motif_Rupture_Exclue?: string;

  // Financier
  Prix_Vente_Base: number;
  Remise_Suggérée: string;
  Remise_Suggérée_Pct: number;
  Prix_Vente_Suggere: number;
  Marge_Suggeree_Pct: number;
  Gain_Tresorerie_Estime: number;
  CA_365j: number;

  // Prévision demande — ARIMA ciblé
  Eligible_Forecast?: number | boolean;
  Methode_Forecast?: string;
  Modele_ARIMA?: string;
  Prevision_30j?: number;
  Prevision_60j?: number;
  Prevision_90j?: number;
  Couverture_Previsionnelle_30j?: number;
  Risque_Rupture_Forecast?: number | boolean;
  Forecast_Actionnable?: number | boolean;
  Statut_Fiabilite_Forecast?: string;
  Motif_Fiabilite_Forecast?: string;
  Niveau_Risque_Forecast?: string;
  Action_Forecast?: string;
  MAE_Backtest?: number;
  MAPE_Backtest?: number;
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

export type ComplementairesResponse = {
  produit: Produit;
  complementaires: ComplementaireItem[];
  total: number;
  breakdown: Record<string, number>;
};

export type DormanceScoringRow = {
  Référence: string;
  Nom: string;
  Catégorie: string;
  Classe: string;
  Classe_ABC?: string;
  Stock_Total: number;
  Unites_365j?: number;
  Jours_Depuis_Vente: number;
  Jours_Couverture?: number;
  CA_365j?: number;
  Score_Dormance_Metier: number;
  Niveau_Priorite_Dormance: string;
  Segment_Dormance_Metier: string;
  Action_Dormance_Metier: string;
  Alerte_Dormance_Metier?: number | boolean;
  Methode_Scoring_Dormance?: string;
  Gain_Tresorerie_Estime?: number;
  Remise_Suggérée?: string;
  Remise_Suggérée_Pct?: number;
};

export type ScoringMetricRow = {
  Module: string;
  Cible: string;
  Methode: string;
  Metrique_1?: string | null;
  Valeur_1?: number | string | null;
  Metrique_2?: string | null;
  Valeur_2?: number | string | null;
  Metrique_3?: string | null;
  Valeur_3?: number | string | null;
  Nb_Produits?: number;
};

export type ProduitScoringResponse = {
  produit: Produit;
  scoring_dormance: DormanceScoringRow | null;
};


export type ForecastRow = {
  Référence: string;
  Nom: string;
  Catégorie?: string;
  Classe: string;
  Classe_ABC?: string;
  Stock_Total: number;
  Unites_365j: number;
  Vitesse_Vente_Jour?: number;
  Jours_Couverture?: number;
  Nb_Mois_Historique?: number;
  Nb_Mois_Avec_Ventes?: number;
  Ventes_Moyenne_Mensuelle?: number;
  Ventes_Moyenne_3M?: number;
  Ventes_Moyenne_6M?: number;
  Ratio_Mois_Actifs?: number;
  Eligible_Forecast?: number | boolean;
  Methode_Forecast?: string;
  Modele_ARIMA?: string;
  Prevision_30j: number;
  Prevision_60j: number;
  Prevision_90j: number;
  Couverture_Previsionnelle_30j: number;
  Risque_Rupture_Forecast?: number | boolean;
  Forecast_Actionnable?: number | boolean;
  Statut_Fiabilite_Forecast?: string;
  Motif_Fiabilite_Forecast?: string;
  Niveau_Risque_Forecast?: string;
  Action_Forecast?: string;
  MAE_Backtest?: number | null;
  MAPE_Backtest?: number | null;
  Date_Generation_Forecast?: string;
};

export type ForecastMetricRow = {
  Module: string;
  Cible: string;
  Methode: string;
  Metrique_1?: string | null;
  Valeur_1?: number | string | null;
  Metrique_2?: string | null;
  Valeur_2?: number | string | null;
  Metrique_3?: string | null;
  Valeur_3?: number | string | null;
  Fiables?: number;
  Prudence?: number;
  Non_Fiables?: number;
  MAE_Moyen?: number | null;
  MAPE_Moyen?: number | null;
  Nb_Produits?: number;
};

export type ForecastKpis = {
  methode: string;
  cible: string;
  total_previsions: number;
  alertes_forecast: number;
  previsions_fiables?: number;
  previsions_prudence?: number;
  previsions_non_fiables?: number;
  prevision_30j_total: number;
  prevision_90j_total: number;
  couverture_previsionnelle_moyenne: number;
  run_meta?: RunMetaRow | null;
  arima_metrics?: ForecastMetricRow[];
};

export type ProduitForecastResponse = {
  produit: Produit;
  forecast: ForecastRow | null;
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
  inactive_no_stock_days?: number;
  marge_cible_defaut?: number;
  bundle_ai_enabled?: number;
  bundle_ai_model?: string | null;
  bundle_ai_calls_attempted?: number;
  bundle_ai_calls_succeeded?: number;
  bundle_ai_bundles_count?: number;
  scoring_dormance_enabled?: number | boolean;
  scoring_dormance_method?: string;
  scoring_dormance_rows?: number;
  scoring_dormance_alert_threshold?: number;
  scoring_dormance_alerts?: number;
  forecast_enabled?: number | boolean;
  forecast_method?: string;
  forecast_statsmodels_available?: number | boolean;
  forecast_eligible_rows?: number;
  forecast_success_rows?: number;
  forecast_alerts?: number;
  forecast_reliable_rows?: number;
  forecast_prudence_rows?: number;
  forecast_unreliable_rows?: number;
  forecast_min_units_365j?: number;
  forecast_min_history_months?: number;
  forecast_min_active_months?: number;
  forecast_max_products?: number;
  forecast_mean_mae?: number | null;
  forecast_mean_mape?: number | null;
};

export type MetaResponse = {
  pipeline: MetaPipelineRow[];
  run_meta?: RunMetaRow[];
  latest_run?: RunMetaRow | null;
};

export interface EvolutionRow {
  Mois: string;
  Total_Entrees: number;
  Total_Sorties: number;
  [key: string]: string | number;
}

export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, { cache: "no-store" });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`API ${path} failed: ${response.status} ${text}`);
  }
  return (await response.json()) as T;
}
