from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd


SCORING_COLS = [
    "Référence", "Nom", "Catégorie", "Classe", "Classe_ABC", "Valeur_Pareto", "Pct_Cumul", "Metric_Pareto",
    "Stock_Total", "Unites_365j", "Jours_Depuis_Vente", "Jours_Couverture", "CA_365j",
    "Score_Dormance_Metier", "Niveau_Priorite_Dormance", "Segment_Dormance_Metier",
    "Action_Dormance_Metier", "Alerte_Dormance_Metier", "Methode_Scoring_Dormance",
    "Gain_Tresorerie_Estime", "Remise_Suggérée", "Remise_Suggérée_Pct",
]


def _num(series: pd.Series | Any, index: pd.Index, default: float = 0.0) -> pd.Series:
    if isinstance(series, pd.Series):
        s = series
    else:
        s = pd.Series(default, index=index)
    return pd.to_numeric(s, errors="coerce").replace([np.inf, -np.inf], np.nan).fillna(default)


def _level(score: float) -> str:
    s = 0.0 if pd.isna(score) else float(score)
    if s >= 0.80:
        return "Priorité très élevée"
    if s >= 0.60:
        return "Priorité élevée"
    if s >= 0.35:
        return "À surveiller"
    return "Faible priorité"


def _segment(row: pd.Series) -> str:
    classe = str(row.get("Classe", ""))
    stock = float(row.get("Stock_Total", 0) or 0)
    ventes = float(row.get("Unites_365j", 0) or 0)
    inactif_sans_stock = bool(row.get("Est_Inactif_Sans_Stock", False))
    if "Best Seller" in classe and ventes > 0:
        return "Best Seller actif — hors dormance"
    if inactif_sans_stock:
        return "Inactif sans stock"
    if stock <= 0 and ventes > 0:
        return "Stock épuisé"
    if "Dormant" in classe or ventes <= 0:
        return "Dormance confirmée"
    if "Slow" in classe:
        return "Slow moving à traiter"
    return "Produit actif — hors dormance"


def _action(row: pd.Series) -> str:
    segment = str(row.get("Segment_Dormance_Metier", ""))
    score = float(row.get("Score_Dormance_Metier", 0) or 0)
    stock = float(row.get("Stock_Total", 0) or 0)
    if segment == "Best Seller actif — hors dormance":
        return "Hors déstockage : produit moteur à protéger côté approvisionnement."
    if segment == "Inactif sans stock":
        return "Référence à revoir : réassort, remplacement ou retrait catalogue."
    if segment == "Stock épuisé":
        return "Hors déstockage : aucun stock immobilisé, vérifier la pertinence du réassort."
    if stock <= 0:
        return "Aucune action de déstockage : stock épuisé."
    if segment == "Dormance confirmée" and score >= 0.80:
        return "Déstockage prioritaire : remise forte + intégration dans bundles."
    if segment == "Dormance confirmée":
        return "Déstockage contrôlé : remise ciblée ou offre groupée."
    if segment == "Slow moving à traiter" and score >= 0.60:
        return "Relance commerciale : bundle, visibilité catalogue et remise ciblée."
    if segment == "Slow moving à traiter":
        return "Surveillance renforcée : suivre rotation et opportunités de vente groupée."
    if "Produit actif" in segment:
        return "Aucune action dormance urgente : produit actif selon les signaux métier."
    return "Aucune action dormance urgente."


def build_dormance_scoring(
    df_analyse: pd.DataFrame,
    config: dict | None = None,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame, pd.DataFrame, dict[str, Any]]:
    """
    Remplace l'ancien modèle ancien classifieur supervisé par un scoring métier explicable.

    Objectif : prioriser les références à traiter commercialement, sans présenter une
    fausse fausse prédiction. Le score s'appuie sur des signaux déjà fiables : classe ABC,
    stock disponible, inactivité, valeur immobilisée, surstock et potentiel de cash recovery.
    """
    print("[TRANSFORM – Scoring] Calcul du score métier de dormance et déstockage...")
    config = config or {}
    df = df_analyse.copy()
    if df.empty:
        metrics = pd.DataFrame([{
            "Module": "Scoring dormance",
            "Cible": "Score_Dormance_Metier",
            "Methode": "Règles métier explicables",
            "Metrique_1": "status", "Valeur_1": "Aucune donnée",
            "Metrique_2": None, "Valeur_2": None,
            "Metrique_3": None, "Valeur_3": None,
            "Nb_Produits": 0,
        }])
        return df, pd.DataFrame(columns=SCORING_COLS), pd.DataFrame(columns=SCORING_COLS), metrics, {
            "scoring_dormance_enabled": True,
            "scoring_dormance_method": "regles_metier_explicables",
            "scoring_dormance_rows": 0,
        }

    idx = df.index
    stock = _num(df.get("Stock_Total", 0), idx)
    ventes = _num(df.get("Unites_365j", 0), idx)
    jours = _num(df.get("Jours_Depuis_Vente", 999), idx, 999)
    couverture = _num(df.get("Jours_Couverture", 0), idx)
    gain = _num(df.get("Gain_Tresorerie_Estime", 0), idx)
    valeur_pareto = _num(df.get("Valeur_Pareto", df.get("CA_365j", 0)), idx)

    classe = df.get("Classe", pd.Series("", index=idx)).fillna("").astype(str)
    is_dormant = classe.str.contains("Dormant", case=False, regex=False) | (ventes <= 0)
    is_slow = classe.str.contains("Slow", case=False, regex=False)
    is_best_seller_active = classe.str.contains("Best Seller", case=False, regex=False) & (ventes > 0)
    is_inactive_no_stock = df.get("Est_Inactif_Sans_Stock", pd.Series(False, index=idx)).fillna(False).astype(bool)

    inactivity_score = np.clip(jours / 365.0, 0, 1)
    coverage_score = np.clip(couverture / 365.0, 0, 1)
    if float(gain.max() or 0) > 0:
        cash_score = np.clip(gain / float(gain.max()), 0, 1)
    elif float(valeur_pareto.max() or 0) > 0:
        cash_score = np.clip(valeur_pareto / float(valeur_pareto.max()), 0, 1)
    else:
        cash_score = pd.Series(0.0, index=idx)

    stock_available = stock > 0
    base = (0.35 * inactivity_score) + (0.25 * cash_score) + (0.15 * coverage_score)
    base = base + np.where(is_dormant, 0.30, 0.0) + np.where(is_slow, 0.15, 0.0)
    base = base + np.where(stock_available, 0.10, 0.0)
    base = np.where(is_inactive_no_stock, 0.20, base)
    base = np.where((stock <= 0) & (~is_inactive_no_stock), np.minimum(base, 0.25), base)
    # Best Sellers actifs : hors dormance, ils relèvent de l'approvisionnement et non du déstockage.
    base = np.where(is_best_seller_active, 0.0, base)
    score = np.clip(base, 0, 1)

    df["Score_Dormance_Metier"] = pd.Series(score, index=idx).astype(float).round(4)
    df["Segment_Dormance_Metier"] = df.apply(_segment, axis=1)
    df["Niveau_Priorite_Dormance"] = df["Score_Dormance_Metier"].apply(_level)
    df["Alerte_Dormance_Metier"] = (
        (df["Score_Dormance_Metier"] >= float(config.get("dormance_scoring_alert_threshold", 0.50)))
        & (stock > 0)
        & (~is_best_seller_active)
        & (is_dormant | is_slow)
    )
    df["Action_Dormance_Metier"] = df.apply(_action, axis=1)
    df["Methode_Scoring_Dormance"] = "Scoring métier explicable, sans modèle prédictif"

    available = [c for c in SCORING_COLS if c in df.columns]
    df_scoring = df[available].copy().sort_values(["Score_Dormance_Metier", "Stock_Total"], ascending=[False, False]).reset_index(drop=True)
    df_alertes = df_scoring[df_scoring["Alerte_Dormance_Metier"].astype(bool)].reset_index(drop=True)

    metrics = pd.DataFrame([{
        "Module": "Scoring dormance",
        "Cible": "Score_Dormance_Metier",
        "Methode": "Règles métier explicables",
        "Metrique_1": "Seuil alerte",
        "Valeur_1": float(config.get("dormance_scoring_alert_threshold", 0.50)),
        "Metrique_2": "Références scorées",
        "Valeur_2": int(len(df_scoring)),
        "Metrique_3": "Alertes actionnables",
        "Valeur_3": int(len(df_alertes)),
        "Nb_Produits": int(len(df_scoring)),
    }])

    meta = {
        "scoring_dormance_enabled": True,
        "scoring_dormance_method": "regles_metier_explicables",
        "scoring_dormance_rows": int(len(df_scoring)),
        "scoring_dormance_alert_threshold": float(config.get("dormance_scoring_alert_threshold", 0.50)),
        "scoring_dormance_alerts": int(len(df_alertes)),
    }
    return df, df_scoring, df_alertes, metrics, meta
