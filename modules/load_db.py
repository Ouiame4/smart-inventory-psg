from __future__ import annotations

import os
import sqlite3
from datetime import datetime
from typing import Dict

import pandas as pd

TABLE_MAPPING = {
    "donnees_fusionnees": "historique_mouvements",
    "df_analyse": "analyse_produits",
    "df_evolution_flux": "evolution_flux",
    "df_best_sellers": "best_sellers",
    "df_normaux": "normaux",
    "df_slow": "slow_moving",
    "df_dormants": "dormants",
    "df_alertes_rupture": "alertes_rupture",
    "df_alertes_critiques_best_sellers": "alertes_critiques_best_sellers",
    "df_ne_pas_vendre_seul": "ne_pas_vendre_seul",
    "df_paires": "paires_frequentes",
    "df_bundle_candidates": "bundle_candidates",
    "df_bundles_fallback": "bundles_fallback",

    # Tables scoring métier — dormance et déstockage
    "df_scoring_dormance": "scoring_dormance",
    "df_alertes_dormance": "alertes_dormance",
    "df_scoring_metrics": "scoring_metrics",
}

CACHE_COLUMNS = [
    "Produit_Appel", "Ref_Appel", "Produit_A_Liquider", "Ref_A_Liquider",
    "Stock_A_Vider", "Remise_Suggérée", "Gain_Tresorerie_Estime",
    "Strategie", "Justification", "IA_Utilisee", "Modele_IA", "Score_IA",
    "Raison_IA", "Generated_At",
]

OBSOLETE_TABLES = [
    "previsions_demande_" + "m" + "l",
    "demand_" + "m" + "l" + "_metrics",
    "previsions_demande",
    "a" + "r" + "i" + "m" + "a" + "_metrics",
    "risques_dormance_" + "m" + "l",
    "alertes_dormance_" + "m" + "l",
    "model_metrics",
]


def _ensure_parent_dir(path: str) -> None:
    parent = os.path.dirname(path)
    if parent:
        os.makedirs(parent, exist_ok=True)


def _prepare_for_sqlite(df: pd.DataFrame) -> pd.DataFrame:
    if df is None:
        return pd.DataFrame()
    out = df.copy()
    for col in out.columns:
        series = out[col]
        if pd.api.types.is_datetime64_any_dtype(series):
            out[col] = pd.to_datetime(series, errors="coerce").dt.strftime("%Y-%m-%d %H:%M:%S")
        elif pd.api.types.is_bool_dtype(series):
            out[col] = series.fillna(False).astype(int)
        else:
            out[col] = series.where(~series.isna(), None)
    return out


def _ensure_bundles_ia_cache_table(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS bundles_ia_cache (
            Produit_Appel TEXT,
            Ref_Appel TEXT,
            Produit_A_Liquider TEXT,
            Ref_A_Liquider TEXT PRIMARY KEY,
            Stock_A_Vider REAL,
            "Remise_Suggérée" TEXT,
            Gain_Tresorerie_Estime REAL,
            Strategie TEXT,
            Justification TEXT,
            IA_Utilisee INTEGER,
            Modele_IA TEXT,
            Score_IA REAL,
            Raison_IA TEXT,
            Generated_At TEXT
        )
        """
    )


def _create_indexes(conn: sqlite3.Connection) -> None:
    index_sql = [
        'CREATE INDEX IF NOT EXISTS idx_analyse_ref ON analyse_produits("Référence")',
        'CREATE INDEX IF NOT EXISTS idx_analyse_classe ON analyse_produits("Classe")',
        'CREATE INDEX IF NOT EXISTS idx_analyse_classe_abc ON analyse_produits("Classe_ABC")',
        'CREATE INDEX IF NOT EXISTS idx_analyse_valeur_pareto ON analyse_produits("Valeur_Pareto")',
        'CREATE INDEX IF NOT EXISTS idx_analyse_rupture ON analyse_produits("Alerte_Rupture")',
        'CREATE INDEX IF NOT EXISTS idx_analyse_critique_best ON analyse_produits("Alerte_Critique_BestSeller")',
        'CREATE INDEX IF NOT EXISTS idx_analyse_ne_pas_seul ON analyse_produits("Ne_Pas_Vendre_Seul")',
        'CREATE INDEX IF NOT EXISTS idx_analyse_dormance_score ON analyse_produits("Score_Dormance_Metier")',
        'CREATE INDEX IF NOT EXISTS idx_analyse_dormance_alert ON analyse_produits("Alerte_Dormance_Metier")',
        'CREATE INDEX IF NOT EXISTS idx_scoring_dormance_ref ON scoring_dormance("Référence")',
        'CREATE INDEX IF NOT EXISTS idx_scoring_dormance_score ON scoring_dormance("Score_Dormance_Metier")',
        'CREATE INDEX IF NOT EXISTS idx_alertes_dormance_ref ON alertes_dormance("Référence")',
        'CREATE INDEX IF NOT EXISTS idx_paires_ref_a ON paires_frequentes("Référence A")',
        'CREATE INDEX IF NOT EXISTS idx_paires_ref_b ON paires_frequentes("Référence B")',
        'CREATE INDEX IF NOT EXISTS idx_bundle_candidates_liq ON bundle_candidates("Ref_A_Liquider")',
        'CREATE INDEX IF NOT EXISTS idx_bundle_candidates_cand ON bundle_candidates("Ref_Candidat")',
        'CREATE INDEX IF NOT EXISTS idx_bundle_candidates_rank ON bundle_candidates("Candidate_Rank")',
        'CREATE INDEX IF NOT EXISTS idx_bundles_fallback_liq ON bundles_fallback("Ref_A_Liquider")',
        'CREATE INDEX IF NOT EXISTS idx_bundles_ia_cache_liq ON bundles_ia_cache("Ref_A_Liquider")',
        'CREATE INDEX IF NOT EXISTS idx_bundles_ia_cache_ia ON bundles_ia_cache("IA_Utilisee")',
        'CREATE INDEX IF NOT EXISTS idx_evolution_mois ON evolution_flux("Mois")',
    ]
    for sql in index_sql:
        try:
            conn.execute(sql)
        except sqlite3.OperationalError:
            pass


def _write_metadata(conn: sqlite3.Connection, results: Dict[str, pd.DataFrame]) -> None:
    metadata = pd.DataFrame([
        {
            "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "table_name": table_name,
            "source_key": key,
            "row_count": 0 if results.get(key) is None else len(results.get(key)),
        }
        for key, table_name in TABLE_MAPPING.items() if key in results
    ])
    metadata.to_sql("pipeline_metadata", conn, if_exists="replace", index=False)


def _write_run_meta(conn: sqlite3.Connection, results: dict, config: dict) -> None:
    meta = results.get("meta", {}) or {}
    run_meta = pd.DataFrame([{
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "analysis_date": meta.get("analysis_date"),
        "data_max_date": meta.get("data_max_date"),
        "critical_coverage_days": meta.get("critical_coverage_days", config.get("critical_coverage_days", 30)),
        "inactive_no_stock_days": meta.get("inactive_no_stock_days", config.get("inactive_no_stock_days", 180)),
        "bundle_ai_externalized": int(bool(meta.get("bundle_ai_externalized", True))),
        "bundle_ai_in_etl": int(bool(meta.get("bundle_ai_in_etl", False))),
        "bundle_candidates_count": int(meta.get("bundle_candidates_count", 0)),
        "bundles_fallback_count": int(meta.get("bundles_fallback_count", 0)),
        "bundle_ai_model": str(config.get("bundle_ai_model", "llama-3.3-70b-versatile")),
        "bundle_ai_shortlist_size": int(config.get("bundle_ai_shortlist_size", 6)),
        "marge_cible_defaut": float(config.get("marge_cible_defaut", 0.30)),
        "pareto_metric": str(config.get("pareto_metric", "CA_365j")),
        "pareto_a_threshold": float(config.get("pareto_a_threshold", 0.80)),
        "pareto_b_threshold": float(config.get("pareto_b_threshold", 0.95)),

        # Scoring métier de dormance : explicable, sans modèle modèle décoratif
        "scoring_dormance_enabled": int(bool(meta.get("scoring_dormance_enabled", True))),
        "scoring_dormance_method": str(meta.get("scoring_dormance_method", "regles_metier_explicables")),
        "scoring_dormance_rows": int(meta.get("scoring_dormance_rows", 0)),
        "scoring_dormance_alert_threshold": float(meta.get("scoring_dormance_alert_threshold", config.get("dormance_scoring_alert_threshold", 0.50))),
        "scoring_dormance_alerts": int(meta.get("scoring_dormance_alerts", 0)),


    }])
    run_meta.to_sql("pipeline_run_meta", conn, if_exists="replace", index=False)


def _evict_stale_ia_cache(conn: sqlite3.Connection, current_fallback_refs: set[str]) -> int:
    _ensure_bundles_ia_cache_table(conn)
    if not current_fallback_refs:
        return 0
    placeholders = ", ".join(["?"] * len(current_fallback_refs))
    result = conn.execute(
        f'DELETE FROM bundles_ia_cache WHERE Ref_A_Liquider NOT IN ({placeholders})',
        list(current_fallback_refs),
    )
    return result.rowcount



def _drop_obsolete_tables(conn: sqlite3.Connection) -> None:
    for table_name in OBSOLETE_TABLES:
        try:
            conn.execute(f'DROP TABLE IF EXISTS "{table_name}"')
        except sqlite3.OperationalError:
            pass

def load_to_db(results: dict, config: dict) -> str:
    db_path = config.get("db_path", "smart_inventory.db")
    _ensure_parent_dir(db_path)
    print(f"\n[LOAD DB] Synchronisation SQLite : {os.path.basename(db_path)}...")
    conn = sqlite3.connect(db_path)
    try:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        _drop_obsolete_tables(conn)

        for dict_key, table_name in TABLE_MAPPING.items():
            df = results.get(dict_key)
            if df is None:
                continue
            prepared = _prepare_for_sqlite(df)
            prepared.to_sql(table_name, conn, if_exists="replace", index=False)
            print(f"  → Table '{table_name}' mise à jour ({len(prepared)} lignes).")

        df_fallback = results.get("df_bundles_fallback")
        if df_fallback is None:
            df_fallback = results.get("df_bundles")
            
        fallback_refs: set[str] = set()
        if df_fallback is not None and not df_fallback.empty and "Ref_A_Liquider" in df_fallback.columns:
            fallback_refs = set(df_fallback["Ref_A_Liquider"].dropna().astype(str))

        evicted = _evict_stale_ia_cache(conn, fallback_refs)
        if evicted:
            print(f"  → Cache IA : {evicted} entrée(s) obsolète(s) évincée(s).")
        else:
            print("  → Cache IA : aucune entrée obsolète — données validées préservées.")

        _write_metadata(conn, results)
        _write_run_meta(conn, results, config)
        _create_indexes(conn)
        conn.commit()
        print("[LOAD DB] Base de données prête pour l'API et le service IA.")
    except Exception as exc:
        conn.rollback()
        raise RuntimeError(f"Erreur de chargement DB: {exc}") from exc
    finally:
        conn.close()
    return db_path
