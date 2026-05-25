# modules/transform/analytics.py
from __future__ import annotations

import pandas as pd
import numpy as np

def compute_metrics(df: pd.DataFrame, data_anchor_date: pd.Timestamp) -> pd.DataFrame:
    print("[TRANSFORM – Étape 3] Analyse de rotation et d'inflation des coûts...")
    df_sorties = df[df["Quantité"] < 0].copy()
    df_sorties["Quantité_Abs"] = df_sorties["Quantité"].abs()
    date_limite = data_anchor_date - pd.Timedelta(days=365)
    df_sorties_365 = df_sorties[df_sorties["Date"] >= date_limite]

    # 1. Rotation (Ventes)
    agg_ventes = df_sorties_365.groupby("Référence").agg(Unites_365j=("Quantité_Abs", "sum"), Derniere_Vente=("Date", "max")).reset_index()

    # 2. Achats et Coûts (On cherche la colonne qui représente le coût d'achat)
    df_entrees = df[df["Quantité"] > 0].copy().sort_values("Date")
    
    # Correction métier : Les colonnes Prix de vente, Prix unitaire ou Coût représentent toutes le PRIX D'ACHAT
    col_pa = None
    for col in ["Coût", "Prix unitaire", "Prix de vente"]:
        if col in df_entrees.columns:
            col_pa = col
            break
            
    if col_pa and not df_entrees.empty:
        agg_achats = df_entrees.groupby("Référence").agg(
            Prix_Achat_Moyen=(col_pa, "mean"), 
            Prix_Achat_Dernier=(col_pa, "last")
        ).reset_index()
    else:
        agg_achats = pd.DataFrame(columns=["Référence", "Prix_Achat_Moyen", "Prix_Achat_Dernier"])

    def get_tendance(row):
        if pd.isna(row["Prix_Achat_Moyen"]) or row["Prix_Achat_Moyen"] <= 0:
            return "Stable ➔"
        variation = row["Prix_Achat_Dernier"] / row["Prix_Achat_Moyen"]
        if variation > 1.03: return "Hausse ↗"
        if variation < 0.97: return "Baisse ↘"
        return "Stable ➔"

    if not agg_achats.empty:
        agg_achats["Tendance_Prix"] = agg_achats.apply(get_tendance, axis=1)
    else:
        agg_achats["Tendance_Prix"] = pd.Series(dtype=str)
        
    # Finie la fausse moyenne de prix de vente ! On retourne juste Ventes + Achats
    return agg_ventes.merge(agg_achats, on="Référence", how="outer")


def classify_global(df: pd.DataFrame, config: dict | None = None) -> pd.DataFrame:
    """Classification Pareto ABC robuste.

    Compatible avec les deux appels :
    - classify_global(df)
    - classify_global(df, config)

    Logique finale :
    - les références sans ventes sur 365 jours sont isolées en Dormant ;
    - les références actives sont classées A/B/C selon la valeur de rotation ;
    - la métrique par défaut est CA_365j = Unites_365j x coût moyen ;
    - si la valeur est absente ou nulle, fallback sur Unites_365j.
    """
    print("[TRANSFORM – Étape 4] Classification Pareto ABC sur valeur de rotation...")
    config = config or {}
    if df.empty:
        return df

    df = df.copy()

    ventes = pd.to_numeric(df.get("Unites_365j", pd.Series(0, index=df.index)), errors="coerce").fillna(0.0)
    cout_moyen = pd.to_numeric(
        df.get("Prix_Achat_Moyen", df.get("Coût", pd.Series(0, index=df.index))),
        errors="coerce",
    ).fillna(0.0)

    # Valeur de rotation annuelle utilisée pour le Pareto métier.
    df["CA_365j"] = (ventes * cout_moyen).round(2)

    requested_metric = str(config.get("pareto_metric", "CA_365j") or "CA_365j")
    if requested_metric not in df.columns:
        requested_metric = "CA_365j"

    metric_values = pd.to_numeric(df.get(requested_metric, pd.Series(0, index=df.index)), errors="coerce").fillna(0.0)

    # Si les coûts sont absents ou que la valeur Pareto est inutilisable, on revient au volume.
    if float(metric_values.sum() or 0) <= 0:
        requested_metric = "Unites_365j"
        metric_values = ventes.copy()

    df["Valeur_Pareto"] = metric_values.astype(float).round(2)
    df["Metric_Pareto"] = requested_metric

    # Les dormants sont isolés avant le calcul ABC pour ne pas polluer la courbe Pareto.
    active_mask = ventes > 0
    df_active = df[active_mask].copy()
    df_dormant = df[~active_mask].copy()

    a_threshold = float(config.get("pareto_a_threshold", 0.80))
    b_threshold = float(config.get("pareto_b_threshold", 0.95))
    a_threshold = min(max(a_threshold, 0.0), 1.0)
    b_threshold = min(max(b_threshold, a_threshold), 1.0)

    if df_active.empty:
        df["Pct_Cumul"] = 0.0
        df["Classe_ABC"] = "D"
        df["Classe"] = "💤 Dormant"
        return df

    df_active = df_active.sort_values("Valeur_Pareto", ascending=False).reset_index(drop=True)
    total_value = float(df_active["Valeur_Pareto"].sum() or 0)
    if total_value <= 0:
        df_active = df_active.sort_values("Unites_365j", ascending=False).reset_index(drop=True)
        total_value = float(pd.to_numeric(df_active["Unites_365j"], errors="coerce").fillna(0).sum() or 0)
        df_active["Valeur_Pareto"] = pd.to_numeric(df_active["Unites_365j"], errors="coerce").fillna(0)
        df_active["Metric_Pareto"] = "Unites_365j"

    df_active["Pct_Cumul"] = np.where(total_value > 0, df_active["Valeur_Pareto"].cumsum() / total_value, 0.0)

    df_active["Classe_ABC"] = np.select(
        [df_active["Pct_Cumul"] <= a_threshold, df_active["Pct_Cumul"] <= b_threshold],
        ["A", "B"],
        default="C",
    )
    df_active["Classe"] = np.select(
        [df_active["Classe_ABC"] == "A", df_active["Classe_ABC"] == "B"],
        ["🔥 Best Seller", "✅ Normal"],
        default="🐢 Slow Moving",
    )

    if not df_dormant.empty:
        df_dormant["Pct_Cumul"] = 1.0
        df_dormant["Classe_ABC"] = "D"
        df_dormant["Classe"] = "💤 Dormant"

    out = pd.concat([df_active, df_dormant], ignore_index=True)
    return out


def compute_remise_suggeree(df: pd.DataFrame, config: dict | None = None) -> pd.DataFrame:
    config = config or {}
    df_out = df.copy()

    plafond_global      = float(config.get("remise_prix_max_pct", 50.0)) / 100
    plafond_bestseller  = float(config.get("remise_bestseller_max", 20.0)) / 100
    marge_cible         = float(config.get("marge_cible_defaut", 0.30)) # On applique 30% de marge par défaut

    jours_inact = pd.to_numeric(df_out.get("Jours_Depuis_Vente",  pd.Series(0, index=df_out.index)), errors="coerce").fillna(999)
    jours_couv  = pd.to_numeric(df_out.get("Jours_Couverture",    pd.Series(9999, index=df_out.index)), errors="coerce").fillna(9999)
    classe      = df_out.get("Classe", pd.Series("", index=df_out.index))

    # 1. Calcul du pourcentage de Remise (Basé sur le besoin de liquider)
    remise = np.select([jours_inact > 365, jours_inact > 180, jours_inact > 90], [0.40, 0.25, 0.15], default=0.10)
    remise = np.where(jours_couv > 180, remise + 0.05, remise)
    remise = np.where((jours_couv > 90) & (jours_couv <= 180), remise + 0.03, remise)

    is_bestseller = classe == "🔥 Best Seller"
    remise = np.where(is_bestseller, np.minimum(remise, plafond_bestseller), remise)
    remise = np.minimum(remise, plafond_global)

    df_out["Remise_Suggérée_Pct"] = pd.Series(np.round(remise, 4), index=df_out.index).fillna(0.0)
    df_out["Remise_Suggérée"]     = df_out["Remise_Suggérée_Pct"].map(lambda x: f"{int(round(x * 100))}%")

    # ----- LA MAGIE EST ICI : CONSTRUCTION DU PRIX DE VENTE -----
    # A. On sécurise la récupération du coût d'achat réel
    cout_brut = pd.to_numeric(df_out.get("Coût", pd.Series(0.0, index=df_out.index)), errors="coerce").fillna(0.0)
    cout_moyen = pd.to_numeric(df_out.get("Prix_Achat_Moyen", pd.Series(0.0, index=df_out.index)), errors="coerce").fillna(0.0)
    cout_achat = np.where(cout_brut > 0, cout_brut, cout_moyen)

    # B. On calcule le prix de vente théorique NORMAL (Coût + Marge Cible)
    df_out["Prix_Vente_Base"] = (cout_achat * (1.0 + marge_cible)).round(2)

    # C. On applique la remise sur ce prix normal pour créer l'offre Bundle
    df_out["Prix_Vente_Suggere"] = (df_out["Prix_Vente_Base"] * (1.0 - df_out["Remise_Suggérée_Pct"])).round(2)
    
    # D. On recalcule la marge FINALE (Comptable) par rapport au coût d'achat initial
    df_out["Marge_Suggeree_Pct"] = np.where(cout_achat > 0, ((df_out["Prix_Vente_Suggere"] - cout_achat) / cout_achat).round(4), 0.0)

    # Impact sur la trésorerie si tout le stock est écoulé
    stock_total = pd.to_numeric(df_out.get("Stock_Total", pd.Series(0.0, index=df_out.index)), errors="coerce").fillna(0.0)
    df_out["Gain_Tresorerie_Estime"] = (stock_total * df_out["Prix_Vente_Suggere"]).round(2)

    return df_out


def compute_flux_evolution(df_clean: pd.DataFrame, df_analyse: pd.DataFrame) -> pd.DataFrame:
    print("[TRANSFORM] Calcul de l'évolution des flux (format unpivot pour graphique avec Segment)...")
    df = df_clean.dropna(subset=['Date', 'Référence', 'Quantité']).copy()
    
    classes = df_analyse[['Référence', 'Classe']].dropna()
    df = df.merge(classes, on='Référence', how='inner')
    
    df['Mois'] = df['Date'].dt.to_period('M').astype(str)
    
    df['Entrees'] = np.where(df['Quantité'] > 0, df['Quantité'], 0)
    df['Sorties'] = np.where(df['Quantité'] < 0, df['Quantité'].abs(), 0)
    
    evolution = df.groupby(['Mois', 'Classe']).agg({'Entrees': 'sum', 'Sorties': 'sum'}).reset_index()
    
    evolution_melted = pd.melt(
        evolution, 
        id_vars=['Mois', 'Classe'], 
        value_vars=['Entrees', 'Sorties'],
        var_name='Type de Flux',
        value_name='Volume'
    )
    
    evolution_melted['Type de Flux'] = evolution_melted['Type de Flux'].replace({
        'Entrees': 'Achats (Entrées)',
        'Sorties': 'Ventes (Sorties)'
    })
    
    return evolution_melted.sort_values(['Mois', 'Classe', 'Type de Flux']).reset_index(drop=True)