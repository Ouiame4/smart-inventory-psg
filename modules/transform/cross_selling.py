# modules/transform/cross_selling.py
from __future__ import annotations

import pandas as pd
import numpy as np
import re
from collections import defaultdict
from itertools import combinations
from typing import Any

from .constants import (
    _DEFAULT_NE_PAS_VENDRE_SEUL_CATEGORIES, 
    _DEFAULT_NE_PAS_VENDRE_SEUL_PRIX_MAX,
    FAMILY_KEYWORDS,
    _ANALOG_FAMILIES,
    _IP_FAMILIES,
    FAMILY_COMPATIBILITY
)
from .utils import _build_basket_id, _normalize_text


def _infer_product_family(row_or_text) -> str:
    if isinstance(row_or_text, pd.Series):
        text = " ".join([
            _normalize_text(row_or_text.get("Référence", "")),
            _normalize_text(row_or_text.get("Nom", "")),
            _normalize_text(row_or_text.get("Catégorie", "")),
        ])
    else:
        text = _normalize_text(row_or_text)
    for family, keywords in FAMILY_KEYWORDS.items():
        if any(keyword in text for keyword in keywords):
            return family
    return "other"

def _infer_signal_type(family: str) -> str:
    if family in _ANALOG_FAMILIES:
        return "analog"
    if family in _IP_FAMILIES:
        return "ip"
    return "neutral"

def _build_family_signal_payload(reference: str = "", nom: str = "", categorie: str = "") -> tuple[str, str]:
    payload = pd.Series({"Référence": reference, "Nom": nom, "Catégorie": categorie})
    family = _infer_product_family(payload)
    return family, _infer_signal_type(family)

def _bundle_compatibility_score(product_a: pd.Series, product_b: pd.Series) -> float:
    family_a = _infer_product_family(product_a)
    family_b = _infer_product_family(product_b)

    sig_a = _infer_signal_type(family_a)
    sig_b = _infer_signal_type(family_b)
    if sig_a != "neutral" and sig_b != "neutral" and sig_a != sig_b:
        return 0.10

    if family_a == family_b:
        if family_a in {"camera", "camera_analog", "camera_ip", "recorder", "recorder_analog", "recorder_ip", "display"}:
            return 0.20
        if family_a in {"cable", "cable_coax", "cable_rj45", "power", "mount"}:
            return 0.45

    score = FAMILY_COMPATIBILITY.get(family_a, {}).get(family_b)
    if score is None:
        score = FAMILY_COMPATIBILITY.get(family_b, {}).get(family_a, 0.25)

    if product_a.get("Catégorie") == product_b.get("Catégorie") and family_a != family_b:
        score = min(score + 0.05, 1.0)

    return float(min(score, 1.0))

def compute_market_basket(df: pd.DataFrame, min_support: int = 3, config: dict | None = None) -> pd.DataFrame:
    print("[TRANSFORM – Étape 5] Fouille de données (Market Basket Analysis)...")
    config = config or {}
    ventes = df[df["Quantité"] < 0].dropna(subset=["Date", "Partenaire", "Référence"]).copy()
    if ventes.empty:
        return pd.DataFrame(columns=["Référence A", "Référence B", "Fréquence", "Support", "Support A", "Support B", "Confiance A->B", "Confiance B->A", "Lift"])

    ventes["ID_Panier"] = _build_basket_id(ventes)
    paniers = ventes.groupby("ID_Panier")["Référence"].unique()
    basket_count = len(paniers)
    if basket_count == 0:
        return pd.DataFrame()

    paires_freq: defaultdict[tuple[str, str], int] = defaultdict(int)
    items_freq: defaultdict[str, int] = defaultdict(int)
    for panier in paniers:
        items = sorted(list(set(panier)))
        for item in items:
            items_freq[item] += 1
        for paire in combinations(items, 2):
            paires_freq[paire] += 1

    data = []
    for (item_a, item_b), freq in paires_freq.items():
        if freq < min_support:
            continue
        support_a = items_freq[item_a] / basket_count
        support_b = items_freq[item_b] / basket_count
        support_pair = freq / basket_count
        lift = support_pair / (support_a * support_b) if support_a > 0 and support_b > 0 else 0
        data.append({
            "Référence A": item_a,
            "Référence B": item_b,
            "Fréquence": freq,
            "Support": support_pair,
            "Support A": support_a,
            "Support B": support_b,
            "Confiance A->B": freq / items_freq[item_a] if items_freq[item_a] else 0,
            "Confiance B->A": freq / items_freq[item_b] if items_freq[item_b] else 0,
            "Lift": lift,
        })
    df_paires = pd.DataFrame(data)
    if not df_paires.empty:
        max_lift = float(config.get("apriori_max_lift", 100))
        df_paires = df_paires[~((df_paires["Lift"] > max_lift) & (df_paires["Fréquence"] <= min_support + 1))]
        df_paires = df_paires.sort_values(["Lift", "Confiance A->B", "Fréquence"], ascending=False).head(200)
    return df_paires

def flag_ne_pas_vendre_seul(df: pd.DataFrame, config: dict | None = None) -> pd.Series:
    config = config or {}
    keywords = [kw.upper() for kw in config.get("ne_pas_vendre_seul_categories", _DEFAULT_NE_PAS_VENDRE_SEUL_CATEGORIES)]
    prix_max = float(config.get("ne_pas_vendre_seul_prix_max", _DEFAULT_NE_PAS_VENDRE_SEUL_PRIX_MAX))
    categorie = df["Catégorie"].fillna("").str.upper()
    nom = df["Nom"].fillna("").str.upper()
    prix = pd.to_numeric(df.get("Prix_Vente_Moyen", pd.Series(0, index=df.index)), errors="coerce").fillna(0)
    pattern = "|".join(map(re.escape, keywords))
    return ((categorie.str.contains(pattern, regex=True, na=False)) | (nom.str.contains(pattern, regex=True, na=False)) | ((prix > 0) & (prix < prix_max))).rename("Ne_Pas_Vendre_Seul")