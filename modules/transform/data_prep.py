# modules/transform/data_prep.py
from __future__ import annotations

import pandas as pd
from .utils import (
    _normalize_reference_text,
    _build_reference_alias_map,
    _canonicalize_reference,
    _pick_preferred_text,
    _pick_last_valid_numeric
)

def clean_and_normalize(df: pd.DataFrame, config: dict) -> pd.DataFrame:
    print("[TRANSFORM – Étape 1] Nettoyage, normalisation et fusion des vrais doublons...")
    df = df.copy()
    for col in ["Stock", "Coût", "Prix de vente", "Quantité", "Prix unitaire"]:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)

    if "Date" in df.columns:
        df["Date"] = pd.to_datetime(df["Date"], format=config.get("date_format", "%d-%m-%y"), errors="coerce")
        df = df.dropna(subset=["Date"])

    df["Référence"] = df["Référence"].astype(str).map(_normalize_reference_text)
    df["Opération"] = df["Opération"].astype(str).str.upper().str.strip()
    df = df[~df["Opération"].str.contains("TRANSFERT", na=False)]

    alias_map = _build_reference_alias_map(config)
    before_unique = df["Référence"].nunique(dropna=True)
    df["Référence"] = df["Référence"].map(lambda ref: _canonicalize_reference(ref, alias_map))
    after_unique = df["Référence"].nunique(dropna=True)
    print(f"[TRANSFORM – Étape 1B] Références fusionnées après dédoublonnage sûr: {max(0, before_unique - after_unique)}")
    return df

def build_catalog(df: pd.DataFrame) -> pd.DataFrame:
    print("[TRANSFORM – Étape 2] Calcul du Stock Global PSG...")
    catalog = (
        df.groupby("Référence", as_index=False)
        .agg(Nom=("Nom", _pick_preferred_text), Catégorie=("Catégorie", _pick_preferred_text), Coût=("Coût", _pick_last_valid_numeric))
    )

    df_sorted = df.sort_values(["Référence", "Date"] if "Date" in df.columns else ["Référence"])
    stock_wh = df_sorted[df_sorted["Dépôt"] == "WAREHOUSE"].groupby("Référence")["Stock"].last()
    stock_mb = df_sorted[df_sorted["Dépôt"] == "MBTEK"].groupby("Référence")["Stock"].last()

    catalog = catalog.merge(stock_wh.rename("Stock_WH"), on="Référence", how="left")
    catalog = catalog.merge(stock_mb.rename("Stock_MB"), on="Référence", how="left")
    catalog["Stock_Total"] = catalog["Stock_WH"].fillna(0) + catalog["Stock_MB"].fillna(0)
    return catalog