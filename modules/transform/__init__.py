# modules/transform/__init__.py
from __future__ import annotations

import re

import numpy as np
import pandas as pd

from .ai_bundles import _build_candidate_rows_and_fallback, validate_all_fallback_bundles
from .analytics import compute_flux_evolution, compute_metrics, classify_global, compute_remise_suggeree
from .constants import _DEFAULT_NE_PAS_VENDRE_SEUL_CATEGORIES, _DEFAULT_NE_PAS_VENDRE_SEUL_PRIX_MAX
from .cross_selling import compute_market_basket, flag_ne_pas_vendre_seul
from .data_prep import build_catalog, clean_and_normalize
from .scoring_dormance import build_dormance_scoring
from .utils import _resolve_analysis_date, _resolve_data_max_date


def transform_data(df_raw: pd.DataFrame, config: dict) -> dict:
    """
    Orchestrateur principal de la transformation des données.

    Version finale :
    - nettoyage, catalogue, métriques, Pareto, pricing, cross-selling Apriori et bundles IA ;
    - scoring métier explicable pour prioriser la dormance et le déstockage.
    """
    config = config or {}

    # Etape 1 : Nettoyage et dates
    df_clean = clean_and_normalize(df_raw, config)
    analysis_date = _resolve_analysis_date(config)
    data_max_date = _resolve_data_max_date(df_clean, analysis_date)
    print(
        f"[TRANSFORM – Pilotage temporel] Date d'analyse={analysis_date.strftime('%Y-%m-%d')} | "
        f"Dernière date des données={data_max_date.strftime('%Y-%m-%d')}"
    )

    # Etape 2 & 3 : Catalogue et métriques historiques
    catalog = build_catalog(df_clean, config)
    metrics = compute_metrics(df_clean, data_max_date)
    df_analyse = catalog.merge(metrics, on="Référence", how="left")

    # Indicateurs de vente historiques
    df_analyse["Unites_365j"] = pd.to_numeric(df_analyse.get("Unites_365j", 0), errors="coerce").fillna(0.0)
    df_analyse["Derniere_Vente"] = pd.to_datetime(df_analyse.get("Derniere_Vente"), errors="coerce")
    df_analyse["Jours_Depuis_Vente"] = (analysis_date - df_analyse["Derniere_Vente"]).dt.days.fillna(999).astype(int)
    df_analyse["Vitesse_Vente_Jour"] = df_analyse["Unites_365j"] / 365.0
    df_analyse["Jours_Couverture"] = np.where(
        df_analyse["Stock_Total"] <= 0,
        0,
        np.where(
            df_analyse["Vitesse_Vente_Jour"] > 0,
            df_analyse["Stock_Total"] / df_analyse["Vitesse_Vente_Jour"],
            9999,
        ),
    )

    # Alertes d'approvisionnement : logique robuste par seuil de couverture.
    # On conserve le signal mathématique brut, puis on exclut les faux signaux
    # liés aux produits dormants ou aux références inactives sans stock.
    critical_days = int(config.get("critical_coverage_days", 30))
    inactive_no_stock_days = int(config.get("inactive_no_stock_days", 180))
    df_analyse["Alerte_Rupture_Brute"] = (df_analyse["Stock_Total"] <= 0) | (df_analyse["Jours_Couverture"] <= critical_days)

    # Etape 4 : Pareto et pricing
    df_analyse["Prix_Web_Conseille"] = np.nan
    df_analyse = classify_global(df_analyse, config)

    # Lecture métier supply chain : une rupture n'est pertinente que si le produit
    # est encore concerné par l'approvisionnement. Les dormants relèvent du
    # déstockage/retrait catalogue ; les inactifs sans stock relèvent d'une revue catalogue.
    classe_clean = df_analyse["Classe"].fillna("").astype(str)
    is_dormant = classe_clean.str.contains("Dormant", case=False, na=False) | (df_analyse["Unites_365j"] <= 0)
    df_analyse["Est_Inactif_Sans_Stock"] = (
        (~is_dormant)
        & (df_analyse["Stock_Total"] <= 0)
        & (df_analyse["Unites_365j"] > 0)
        & (df_analyse["Jours_Depuis_Vente"] >= inactive_no_stock_days)
    )
    df_analyse["Pertinent_Approvisionnement"] = (~is_dormant) & (~df_analyse["Est_Inactif_Sans_Stock"])
    df_analyse["Alerte_Rupture"] = df_analyse["Alerte_Rupture_Brute"] & df_analyse["Pertinent_Approvisionnement"]
    df_analyse["Rupture_Bruit_Exclu"] = df_analyse["Alerte_Rupture_Brute"] & (~df_analyse["Pertinent_Approvisionnement"])
    df_analyse["Motif_Rupture_Exclue"] = np.select(
        [is_dormant, df_analyse["Est_Inactif_Sans_Stock"]],
        [
            "Dormant : enjeu de déstockage ou retrait catalogue, hors réapprovisionnement",
            "Inactif sans stock : référence à revoir, hors alerte rupture opérationnelle",
        ],
        default="",
    )

    df_analyse["Inflation_En_Hausse"] = df_analyse.get("Tendance_Prix", pd.Series("", index=df_analyse.index)) == "Hausse ↗"
    _pa_moy = pd.to_numeric(df_analyse.get("Prix_Achat_Moyen", pd.Series(0, index=df_analyse.index)), errors="coerce").fillna(0)
    _pa_last = pd.to_numeric(df_analyse.get("Prix_Achat_Dernier", pd.Series(0, index=df_analyse.index)), errors="coerce").fillna(0)
    df_analyse["Variation_Prix_Achat_Pct"] = np.where(_pa_moy > 0, (_pa_last - _pa_moy) / _pa_moy, 0.0)
    _pvm = pd.to_numeric(df_analyse.get("Prix_Vente_Moyen", pd.Series(0, index=df_analyse.index)), errors="coerce").fillna(0)
    df_analyse["Prix_Reference"] = np.where(_pvm > 0, _pvm, pd.to_numeric(df_analyse["Coût"], errors="coerce").fillna(0))
    df_analyse["Ecart_Prix_Web_Pct"] = 0.0

    df_analyse = compute_remise_suggeree(df_analyse, config)

    # Etape Scoring : remplacement du modèle supervisé par une priorité métier explicable.
    (
        df_analyse,
        df_scoring_dormance,
        df_alertes_dormance,
        df_scoring_metrics,
        scoring_meta,
    ) = build_dormance_scoring(df_analyse, config)


    # Etape 5 : Kitting et Cross-Selling
    df_analyse["Ne_Pas_Vendre_Seul"] = flag_ne_pas_vendre_seul(df_analyse, config)
    keywords = [kw.upper() for kw in config.get("ne_pas_vendre_seul_categories", _DEFAULT_NE_PAS_VENDRE_SEUL_CATEGORIES)]
    pattern = "|".join(map(re.escape, keywords)) if keywords else r"$a"
    prix_max_kitting = float(config.get("ne_pas_vendre_seul_prix_max", _DEFAULT_NE_PAS_VENDRE_SEUL_PRIX_MAX))
    _cat = df_analyse["Catégorie"].fillna("").str.upper().str.contains(pattern, regex=True, na=False)
    _nom = df_analyse["Nom"].fillna("").str.upper().str.contains(pattern, regex=True, na=False)
    _prix_vente = pd.to_numeric(df_analyse.get("Prix_Vente_Moyen", pd.Series(0, index=df_analyse.index)), errors="coerce").fillna(0)
    _prix = _prix_vente.gt(0) & _prix_vente.lt(prix_max_kitting)
    df_analyse["Raison_Ne_Pas_Vendre_Seul"] = np.select(
        [_cat, _nom, _prix],
        ["Catégorie accessoire/fiche", "Désignation accessoire/fiche", f"Prix unitaire < {prix_max_kitting:.0f}"],
        default="",
    )
    df_analyse.loc[~df_analyse["Ne_Pas_Vendre_Seul"], "Raison_Ne_Pas_Vendre_Seul"] = ""

    df_analyse["En_Rupture_Totale"] = df_analyse["Stock_Total"] <= 0
    df_analyse["Alerte_Critique_BestSeller"] = (
        (df_analyse["Classe"] == "🔥 Best Seller")
        & df_analyse["Pertinent_Approvisionnement"]
        & (df_analyse["En_Rupture_Totale"] | (df_analyse["Jours_Couverture"] <= critical_days))
    )

    df_paires = compute_market_basket(df_clean, int(config.get("apriori_min_support", 5)), config)
    if not df_paires.empty:
        df_paires = (
            df_paires.merge(df_analyse[["Référence", "Nom"]], left_on="Référence A", right_on="Référence", how="left")
            .rename(columns={"Nom": "Nom A"})
            .drop(columns=["Référence"])
        )
        df_paires = (
            df_paires.merge(df_analyse[["Référence", "Nom"]], left_on="Référence B", right_on="Référence", how="left")
            .rename(columns={"Nom": "Nom B"})
            .drop(columns=["Référence"])
        )
        ordered_cols = [
            "Référence A", "Nom A", "Référence B", "Nom B", "Fréquence", "Support", "Support A", "Support B",
            "Confiance A->B", "Confiance B->A", "Lift",
        ]
        df_paires = df_paires[[col for col in ordered_cols if col in df_paires.columns]]

    # Etape 6 : IA et Bundles
    df_bundle_candidates, df_bundles_fallback, bundle_meta = _build_candidate_rows_and_fallback(df_analyse, df_paires, config)

    # Vues spécifiques classiques + vues scoring
    df_alertes_critiques_best_sellers = (
        df_analyse[df_analyse["Alerte_Critique_BestSeller"]]
        .sort_values(["Jours_Couverture", "Stock_Total"], ascending=[True, True])
        .reset_index(drop=True)
    )
    df_alertes_rupture = (
        df_analyse[df_analyse["Alerte_Rupture"]]
        .sort_values(["Alerte_Critique_BestSeller", "Jours_Couverture", "Stock_Total"], ascending=[False, True, True])
        .reset_index(drop=True)
    )
    # df_alertes_dormance est déjà calculé par le scoring métier.
    df_ne_pas_vendre_seul = df_analyse[df_analyse["Ne_Pas_Vendre_Seul"]].sort_values("Prix_Reference", ascending=True).reset_index(drop=True)

    df_evolution_flux = compute_flux_evolution(df_clean, df_analyse)

    meta = {
        "analysis_date": analysis_date.strftime("%Y-%m-%d"),
        "data_max_date": data_max_date.strftime("%Y-%m-%d"),
        "critical_coverage_days": critical_days,
        "inactive_no_stock_days": inactive_no_stock_days,
        **scoring_meta,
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
        "df_bundles_ia_cache": pd.DataFrame(columns=[
            "Produit_Appel", "Ref_Appel", "Produit_A_Liquider", "Ref_A_Liquider", "Stock_A_Vider",
            "Remise_Suggérée", "Gain_Tresorerie_Estime", "Strategie", "Justification", "IA_Utilisee",
            "Modele_IA", "Score_IA", "Raison_IA", "Generated_At",
        ]),
        "df_best_sellers": df_analyse[df_analyse["Classe"] == "🔥 Best Seller"],
        "df_normaux": df_analyse[df_analyse["Classe"] == "✅ Normal"],
        "df_slow": df_analyse[df_analyse["Classe"] == "🐢 Slow Moving"],
        "df_dormants": df_analyse[df_analyse["Classe"] == "💤 Dormant"],
        "df_alertes_critiques_best_sellers": df_alertes_critiques_best_sellers,
        "df_alertes_rupture": df_alertes_rupture,
        "df_ne_pas_vendre_seul": df_ne_pas_vendre_seul,
        # Tables de scoring métier de dormance
        "df_scoring_dormance": df_scoring_dormance,
        "df_alertes_dormance": df_alertes_dormance,
        "df_scoring_metrics": df_scoring_metrics,
        "meta": meta,
    }
