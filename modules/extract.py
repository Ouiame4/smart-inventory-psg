"""
modules/extract.py — Phase EXTRACT du pipeline ETL
====================================================
Responsabilité unique : lire les deux fichiers CSV sources,
forcer la colonne 'Dépôt' et concaténer les deux DataFrames.
"""

import pandas as pd


def extract(config: dict) -> pd.DataFrame:
    """
    Lit les deux fichiers CSV sources (WAREHOUSE + MBTEK), force la colonne
    'Dépôt' pour tracer l'origine de chaque mouvement, puis concatène.

    Paramètres
    ----------
    config : dict — Doit contenir les clés :
        file_warehouse, file_mbtek, csv_sep, csv_encoding

    Retourne
    --------
    pd.DataFrame — Données brutes combinées WAREHOUSE + MBTEK.
    """
    print("[EXTRACT] Lecture des fichiers CSV sources...")

    df_wh = pd.read_csv(
        config["file_warehouse"],
        sep=config["csv_sep"],
        encoding=config["csv_encoding"],
    )
    df_wh["Dépôt"] = "WAREHOUSE"

    df_mb = pd.read_csv(
        config["file_mbtek"],
        sep=config["csv_sep"],
        encoding=config["csv_encoding"],
    )
    df_mb["Dépôt"] = "MBTEK"

    print(f"  → WAREHOUSE : {len(df_wh):>6,} lignes")
    print(f"  → MBTEK     : {len(df_mb):>6,} lignes")

    df_raw = pd.concat([df_wh, df_mb], ignore_index=True)
    print(f"  → Total brut : {len(df_raw):,} lignes\n")
    return df_raw
