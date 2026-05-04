# modules/transform/__init__.py
from __future__ import annotations

import pandas as pd
import numpy as np

# Import depuis les sous-modules locaux
from .utils import _resolve_analysis_date, _resolve_data_max_date, _compute_date_commande_et_statut
from .data_prep import clean_and_normalize, build_catalog
from .analytics import compute_metrics, classify_global, compute_remise_suggeree, compute_flux_evolution
from .cross_selling import compute_market_basket, flag_ne_pas_vendre_seul
from .ai_bundles import _build_candidate_rows_and_fallback, validate_all_fallback_bundles
from .constants import _DEFAULT_NE_PAS_VENDRE_SEUL_CATEGORIES, _DEFAULT_NE_PAS_VENDRE_SEUL_PRIX_MAX
import re

def transform_data(df_raw: pd.DataFrame, config: dict) -> dict:
    """
    Orchestrateur principal de la transformation des données.
    Appelle séquentiellement les différentes étapes métiers.
    """
    config = config or {}
    
    # Etape 1 : Nettoyage et dates
    df_clean = clean_and_normalize(df_raw, config)
    analysis_date = _resolve_analysis_date(config)
    data_max_date = _resolve_data_max_date(df_clean, analysis_date)
    print(f"[TRANSFORM – Pilotage temporel] Date d'analyse={analysis_date.strftime('%Y-%m-%d')} | Dernière date des données={data_max_date.strftime('%Y-%m-%d')}")

    # Etape 2 & 3 : Catalogue et Metrics
    catalog = build_catalog(df_clean)
    metrics = compute_metrics(df_clean, data_max_date)
    df_analyse = catalog.merge(metrics, on="Référence", how="left")
    
    # Indicateurs de vente
    df_analyse["Unites_365j"] = df_analyse["Unites_365j"].fillna(0)
    df_analyse["Jours_Depuis_Vente"] = (analysis_date - df_analyse["Derniere_Vente"]).dt.days.fillna(999)
    df_analyse["Vitesse_Vente_Jour"] = df_analyse["Unites_365j"] / 365.0
    df_analyse["Jours_Couverture"] = np.where(df_analyse["Stock_Total"] <= 0, 0, np.where(df_analyse["Vitesse_Vente_Jour"] > 0, df_analyse["Stock_Total"] / df_analyse["Vitesse_Vente_Jour"], 9999))

    # Alertes et Commande Idéale
    critical_days = int(config.get("critical_coverage_days", 30))
    lead_time = int(config.get("procurement_lead_days", 30))
    df_analyse["Alerte_Rupture"] = (df_analyse["Stock_Total"] <= 0) | (df_analyse["Jours_Couverture"] <= critical_days)

    procurement = df_analyse.apply(lambda row: _compute_date_commande_et_statut(row.get("Stock_Total", 0), row.get("Jours_Couverture", 9999), analysis_date, lead_time), axis=1)
    procurement_df = pd.DataFrame(procurement.tolist(), columns=["Date_Commande_Ideale", "Statut_Commande", "Commande_Aujourdhui"], index=df_analyse.index)
    df_analyse = pd.concat([df_analyse, procurement_df], axis=1)

    # Etape 4 : Pareto et Pricing
    df_analyse["Prix_Web_Conseille"] = np.nan
    df_analyse = classify_global(df_analyse)

    df_analyse["Inflation_En_Hausse"] = df_analyse.get("Tendance_Prix", pd.Series("", index=df_analyse.index)) == "Hausse ↗"
    _pa_moy = pd.to_numeric(df_analyse.get("Prix_Achat_Moyen", pd.Series(0, index=df_analyse.index)), errors="coerce").fillna(0)
    _pa_last = pd.to_numeric(df_analyse.get("Prix_Achat_Dernier", pd.Series(0, index=df_analyse.index)), errors="coerce").fillna(0)
    df_analyse["Variation_Prix_Achat_Pct"] = np.where(_pa_moy > 0, (_pa_last - _pa_moy) / _pa_moy, 0.0)
    _pvm = pd.to_numeric(df_analyse.get("Prix_Vente_Moyen", pd.Series(0, index=df_analyse.index)), errors="coerce").fillna(0)
    df_analyse["Prix_Reference"] = np.where(_pvm > 0, _pvm, df_analyse["Coût"].fillna(0))
    df_analyse["Ecart_Prix_Web_Pct"] = 0.0

    df_analyse = compute_remise_suggeree(df_analyse, config)

    # Etape 5 : Kitting et Cross-Selling
    df_analyse["Ne_Pas_Vendre_Seul"] = flag_ne_pas_vendre_seul(df_analyse, config)
    keywords = [kw.upper() for kw in config.get("ne_pas_vendre_seul_categories", _DEFAULT_NE_PAS_VENDRE_SEUL_CATEGORIES)]
    pattern = "|".join(map(re.escape, keywords))
    prix_max_kitting = float(config.get("ne_pas_vendre_seul_prix_max", _DEFAULT_NE_PAS_VENDRE_SEUL_PRIX_MAX))
    _cat = df_analyse["Catégorie"].fillna("").str.upper().str.contains(pattern, regex=True, na=False)
    _nom = df_analyse["Nom"].fillna("").str.upper().str.contains(pattern, regex=True, na=False)
    _prix_vente = pd.to_numeric(df_analyse.get("Prix_Vente_Moyen", pd.Series(0, index=df_analyse.index)), errors="coerce").fillna(0)
    _prix = _prix_vente.gt(0) & _prix_vente.lt(prix_max_kitting)
    df_analyse["Raison_Ne_Pas_Vendre_Seul"] = np.select([_cat, _nom, _prix], ["Catégorie accessoire/fiche", "Désignation accessoire/fiche", f"Prix unitaire < {prix_max_kitting:.0f}"], default="")
    df_analyse.loc[~df_analyse["Ne_Pas_Vendre_Seul"], "Raison_Ne_Pas_Vendre_Seul"] = ""

    df_analyse["En_Rupture_Totale"] = df_analyse["Stock_Total"] <= 0
    df_analyse["Alerte_Critique_BestSeller"] = ((df_analyse["Classe"] == "🔥 Best Seller") & (df_analyse["En_Rupture_Totale"] | (df_analyse["Jours_Couverture"] <= critical_days)))

    df_paires = compute_market_basket(df_clean, int(config.get("apriori_min_support", 5)), config)
    if not df_paires.empty:
        df_paires = df_paires.merge(df_analyse[["Référence", "Nom"]], left_on="Référence A", right_on="Référence", how="left").rename(columns={"Nom": "Nom A"}).drop(columns=["Référence"])
        df_paires = df_paires.merge(df_analyse[["Référence", "Nom"]], left_on="Référence B", right_on="Référence", how="left").rename(columns={"Nom": "Nom B"}).drop(columns=["Référence"])
        ordered_cols = ["Référence A", "Nom A", "Référence B", "Nom B", "Fréquence", "Support", "Support A", "Support B", "Confiance A->B", "Confiance B->A", "Lift"]
        df_paires = df_paires[[col for col in ordered_cols if col in df_paires.columns]]

    # Etape 6 : IA et Bundles
    df_bundle_candidates, df_bundles_fallback, bundle_meta = _build_candidate_rows_and_fallback(df_analyse, df_paires, config)

    # Vues spécifiques
    df_alertes_critiques_best_sellers = df_analyse[df_analyse["Alerte_Critique_BestSeller"]].sort_values(["Commande_Aujourdhui", "Jours_Couverture"], ascending=[False, True]).reset_index(drop=True)
    df_alertes_rupture = df_analyse[df_analyse["Alerte_Rupture"]].sort_values(["Commande_Aujourdhui", "Alerte_Critique_BestSeller", "Jours_Couverture"], ascending=[False, False, True]).reset_index(drop=True)
    df_ne_pas_vendre_seul = df_analyse[df_analyse["Ne_Pas_Vendre_Seul"]].sort_values("Prix_Reference", ascending=True).reset_index(drop=True)

    df_evolution_flux = compute_flux_evolution(df_clean, df_analyse)

    meta = {
        "analysis_date": analysis_date.strftime("%Y-%m-%d"),
        "data_max_date": data_max_date.strftime("%Y-%m-%d"),
        "critical_coverage_days": critical_days,
        "procurement_lead_days": lead_time,
        **bundle_meta,
    }

    return {
        "donnees_fusionnees": df_clean,
        "df_analyse": df_analyse,
        "df_evolution_flux": df_evolution_flux,
        "df_paires": df_paires,
        "df_bundle_candidates": df_bundle_candidates,
        "df_bundles_fallback": df_bundles_fallback,
        "df_bundles": df_bundles_fallback,
        "df_bundles_ia_cache": pd.DataFrame(columns=["Produit_Appel", "Ref_Appel", "Produit_A_Liquider", "Ref_A_Liquider", "Stock_A_Vider", "Remise_Suggérée", "Gain_Tresorerie_Estime", "Strategie", "Justification", "IA_Utilisee", "Modele_IA", "Score_IA", "Raison_IA", "Generated_At"]),
        "df_best_sellers": df_analyse[df_analyse["Classe"] == "🔥 Best Seller"],
        "df_normaux": df_analyse[df_analyse["Classe"] == "✅ Normal"],
        "df_slow": df_analyse[df_analyse["Classe"] == "🐢 Slow Moving"],
        "df_dormants": df_analyse[df_analyse["Classe"] == "💤 Dormant"],
        "df_alertes_critiques_best_sellers": df_alertes_critiques_best_sellers,
        "df_alertes_rupture": df_alertes_rupture,
        "df_ne_pas_vendre_seul": df_ne_pas_vendre_seul,
        "meta": meta,
    }