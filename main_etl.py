"""
main_etl.py — Orchestrateur Smart Inventory
=============================================
Rôle : Coordination du pipeline rapide, sans appels IA réseau.
"""

import os
from dotenv import load_dotenv

# Charge le .env situé à la racine du projet
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(BASE_DIR, ".env"))

import sys
import glob
import warnings
from datetime import datetime

from modules import extract, transform, load
from modules.load_db import load_to_db

warnings.filterwarnings("ignore")


def get_latest_file(pattern: str) -> str:
    files = glob.glob(pattern)
    if not files:
        raise FileNotFoundError(f"❌ Aucun fichier trouvé pour le motif : {pattern}")
    return max(files, key=os.path.getmtime)


def _env_str(name: str, default: str = "") -> str:
    value = os.getenv(name)
    return default if value is None else value.strip()


DATA_DIR = os.path.join(BASE_DIR, "data")


def _build_config(fichier_warehouse: str, fichier_mbtek: str) -> dict:
    return {
        "file_warehouse": fichier_warehouse,
        "file_mbtek": fichier_mbtek,
        "csv_sep": ";",
        "csv_encoding": "utf-8-sig",
        "date_format": "%d-%m-%y",
        "as_of_date": _env_str("PSG_AS_OF_DATE", "") or None,
        "output_excel": os.path.join(BASE_DIR, "output", "Smart_Inventory_Report.xlsx"),
        "db_path": os.path.join(BASE_DIR, "output", "smart_inventory.db"),
        "apriori_min_support": 5,
        "critical_coverage_days": 30,
        "procurement_lead_days": 30,
        "web_pricing_enabled": False,
        "remise_prix_max_pct": 50.0,
        "remise_bestseller_max": 20.0,
        "marge_cible_defaut": 0.30,
        "max_bundles": 15,
        "max_bundle_candidates_per_product": 6,
        "max_bundles_per_star": 3,
        "bundle_ai_enabled": False,
        "bundle_ai_model": _env_str("PSG_LLAMA_MODEL", "llama-3.3-70b-versatile"),
        "bundle_ai_shortlist_size": 6,
    }


def run_pipeline() -> int:
    try:
        fichier_warehouse = get_latest_file(
            os.path.join(DATA_DIR, "mouvements_stock_WAREHOUSE_*.csv")
        )
        fichier_mbtek = get_latest_file(
            os.path.join(DATA_DIR, "mouvements_stock_MBTEK_*.csv")
        )
    except FileNotFoundError as e:
        print(e)
        return 1

    config = _build_config(fichier_warehouse, fichier_mbtek)

    print("=" * 70)
    print("      SMART INVENTORY : PIPELINE ANALYTIQUE RAPIDE (IA EXTERNALISÉE)")
    print("=" * 70)
    print("📂 Sources détectées :")
    print(f"   - {os.path.basename(fichier_warehouse)}")
    print(f"   - {os.path.basename(fichier_mbtek)}")
    print(f"🗓️ Date métier d'analyse : {config.get('as_of_date') or datetime.now().strftime('%Y-%m-%d')}\n")

    df_raw = extract.extract(config)
    results = transform.transform_data(df_raw, config)

    load.load_to_excel(results, config)
    load_to_db(results, config)

    df_analyse = results["df_analyse"]
    meta = results.get("meta", {})

    nb_ruptures = int(df_analyse["Alerte_Rupture"].sum())
    nb_candidates = len(results.get("df_bundle_candidates")) if results.get("df_bundle_candidates") is not None else 0
    nb_fallback = len(results.get("df_bundles_fallback")) if results.get("df_bundles_fallback") is not None else 0
    nb_best = len(results.get("df_best_sellers")) if results.get("df_best_sellers") is not None else 0
    nb_critiques = len(results.get("df_alertes_critiques_best_sellers")) if results.get("df_alertes_critiques_best_sellers") is not None else 0
    nb_kitting = len(results.get("df_ne_pas_vendre_seul")) if results.get("df_ne_pas_vendre_seul") is not None else 0

    df_bundles = results.get("df_bundles")
    cash_potential = (
        df_bundles["Gain_Tresorerie_Estime"].sum()
        if df_bundles is not None and not df_bundles.empty
        else 0.0
    )

    # Potentiel total de déstockage Cost-Plus (Slow Moving + Dormants)
    df_analyse_full = results["df_analyse"]
    destock_classes = {"🐢 Slow Moving", "💤 Dormant"}
    mask_destock = df_analyse_full["Classe"].isin(destock_classes) & (df_analyse_full["Stock_Total"] > 0)
    destock_total = float(
        df_analyse_full.loc[mask_destock, "Gain_Tresorerie_Estime"].fillna(0).sum()
    ) if "Gain_Tresorerie_Estime" in df_analyse_full.columns else 0.0

    print("\n" + "-" * 60)
    print("  TABLEAU DE BORD DE L'INVENTAIRE ")
    print("-" * 60)
    print(f"  Date réelle d'analyse     : {meta.get('analysis_date', '-')}  (= aujourd'hui)")
    print(f"  Dernier mouvement CSV     : {meta.get('data_max_date', '-')}  (ancre des 365j)")
    print(f"  Total Références          : {len(df_analyse):>8,}")
    print(f"  Best Sellers (Rotation)   : {nb_best:>8,}")
    print(f"  Alertes Rupture (< 30j)   : {nb_ruptures:>8,}")
    print(f"  🚨 Best Sellers Critiques  : {nb_critiques:>8,}")
    print(f"  🚫 Ne Pas Vendre Seul      : {nb_kitting:>8,}")
    print(f"  Candidats Bundles IA      : {nb_candidates:>8,}")
    print(f"  Bundles Fallback ETL      : {nb_fallback:>8,}")
    print(f"  Potentiel Cash-Recovery   : {cash_potential:>10,.2f} MAD  (bundles)")
    print(f"  Déstockage Total (C+P)    : {destock_total:>10,.2f} MAD  (Slow+Dormants )")
    print("-" * 60)
    print(f"\n[SUCCÈS] Pipeline terminé à {datetime.now().strftime('%H:%M:%S')}")
    return 0


if __name__ == "__main__":
    sys.exit(run_pipeline())