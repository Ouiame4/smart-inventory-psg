from __future__ import annotations

import os
import sqlite3
from contextlib import closing
from typing import Any
from urllib.parse import unquote

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from modules.transform import validate_all_fallback_bundles


app = FastAPI(
    title="Smart Inventory API — PSG",
    description="Pareto, approvisionnement, pricing, cross-selling, flux, bundles IA et scoring métier de dormance.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
        "http://localhost:4000",
        "http://127.0.0.1:4000",
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "output", "smart_inventory.db")


def _decode_reference(value: str) -> str:
    """Decode references sent in URL paths.

    Some ERP references contain a slash (example: IDS-7216HUHI-M2/X).
    Browsers send it as %2F, but ASGI/FastAPI decodes it before routing.
    Using the :path converter plus this normalization keeps the original reference intact.
    """
    return unquote(str(value or "")).strip()


def _get_conn() -> sqlite3.Connection:
    if not os.path.exists(DB_PATH):
        raise HTTPException(
            status_code=503,
            detail="Base de données introuvable. Relancez le pipeline ETL.",
        )
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def _rows(conn: sqlite3.Connection, sql: str, params: tuple = ()) -> list[dict[str, Any]]:
    with closing(conn.cursor()) as cur:
        cur.execute(sql, params)
        return [dict(r) for r in cur.fetchall()]


def _scalar(conn: sqlite3.Connection, sql: str, params: tuple = (), default=0):
    with closing(conn.cursor()) as cur:
        cur.execute(sql, params)
        row = cur.fetchone()
        return row[0] if row and row[0] is not None else default


def _table_exists(conn: sqlite3.Connection, table_name: str) -> bool:
    with closing(conn.cursor()) as cur:
        cur.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name=? LIMIT 1",
            (table_name,),
        )
        return cur.fetchone() is not None


def _safe_rows(conn: sqlite3.Connection, table_name: str, sql: str, params: tuple = ()) -> list[dict[str, Any]]:
    if not _table_exists(conn, table_name):
        return []
    try:
        return _rows(conn, sql, params)
    except sqlite3.OperationalError:
        return []


def _safe_scalar(conn: sqlite3.Connection, table_name: str, sql: str, params: tuple = (), default=0):
    if not _table_exists(conn, table_name):
        return default
    try:
        return _scalar(conn, sql, params, default=default)
    except sqlite3.OperationalError:
        return default


def _truthy(value: Any) -> bool:
    return str(value).strip().lower() in {"1", "true", "vrai", "oui", "yes"}


def _load_bundle_config(conn: sqlite3.Connection) -> dict[str, Any]:
    try:
        rows = _rows(conn, "SELECT * FROM pipeline_run_meta LIMIT 1")
        meta = rows[0] if rows else {}
    except Exception:
        meta = {}

    return {
        "bundle_ai_model": meta.get("bundle_ai_model", "llama-3.3-70b-versatile"),
        "bundle_ai_shortlist_size": int(meta.get("bundle_ai_shortlist_size", 6)),
        "critical_coverage_days": int(meta.get("critical_coverage_days", 30)),
        "inactive_no_stock_days": int(meta.get("inactive_no_stock_days", 180)),
        "marge_cible_defaut": float(meta.get("marge_cible_defaut", 0.30)),
    }


def _table_columns(conn: sqlite3.Connection, table_name: str) -> set[str]:
    with closing(conn.cursor()) as cur:
        cur.execute(f'PRAGMA table_info("{table_name}")')
        rows = cur.fetchall()
    return {str(r[1]) for r in rows}


def _pick_existing(columns: set[str], *candidates: str) -> str | None:
    for c in candidates:
        if c in columns:
            return c
    return None


def _build_cash_cycle(mouvements: list[dict[str, Any]]) -> dict[str, Any]:
    monthly: dict[str, dict[str, float]] = {}

    for row in mouvements:
        raw_date = str(row.get("Date") or "")
        if not raw_date:
            continue

        if "/" in raw_date:
            parts = raw_date.split("/")
            if len(parts) == 3:
                raw_date = f"{parts[2]}-{parts[1].zfill(2)}-{parts[0].zfill(2)}"

        month_key = raw_date[:7]
        if len(month_key) < 7:
            continue

        qty = float(row.get("Quantité") or 0)
        bucket = monthly.setdefault(month_key, {"entrees": 0.0, "sorties": 0.0})

        if qty > 0:
            bucket["entrees"] += qty
        elif qty < 0:
            bucket["sorties"] += abs(qty)

    series = [
        {
            "mois": month,
            "entrees": round(values["entrees"], 2),
            "sorties": round(values["sorties"], 2),
        }
        for month, values in sorted(monthly.items())
    ]

    total_entrees = sum(p["entrees"] for p in series)
    total_sorties = sum(p["sorties"] for p in series)
    rotation = round(total_sorties / total_entrees, 4) if total_entrees else 0.0

    return {
        "series": series,
        "kpis": {
            "total_entrees": round(total_entrees, 2),
            "total_sorties": round(total_sorties, 2),
            "rotation": rotation,
            "nb_mois": len(series),
        },
    }


def _market_rank_score(row: dict[str, Any]) -> float:
    score_final = float(row.get("Score_Final", 0) or 0)
    score_hist = float(row.get("Score_Historique", 0) or 0)
    compat = float(row.get("Compatibilite", 0) or 0)
    units = float(row.get("Unites_365j_Candidat", 0) or 0)
    freq = float(row.get("Frequence_Historique", 0) or 0)

    return (
        (score_final * 5.0)
        + (score_hist * 2.5)
        + (compat * 2.0)
        + min(units / 200.0, 1.0)
        + min(freq / 10.0, 1.0)
    )


@app.get("/api/meta")
def get_meta():
    with closing(_get_conn()) as conn:
        try:
            pipeline = _rows(conn, "SELECT * FROM pipeline_metadata ORDER BY table_name")
        except Exception:
            pipeline = []

        try:
            run_meta_rows = _rows(conn, "SELECT * FROM pipeline_run_meta LIMIT 1")
        except Exception:
            run_meta_rows = []

    return {
        "pipeline": pipeline,
        "run_meta": run_meta_rows,
        "latest_run": run_meta_rows[0] if run_meta_rows else None,
    }


@app.get("/api/health")
def get_health():
    return {
        "ok": True,
        "db_path": DB_PATH,
        "db_exists": os.path.exists(DB_PATH),
    }


@app.get("/api/kpis")
def get_kpis_globaux():
    with closing(_get_conn()) as conn:
        total_refs = _scalar(conn, "SELECT COUNT(*) FROM analyse_produits")
        nb_pertinent_supply = _safe_scalar(conn, "analyse_produits", "SELECT COUNT(*) FROM analyse_produits WHERE COALESCE(Pertinent_Approvisionnement, 0) = 1")
        nb_ruptures = _scalar(conn, "SELECT COUNT(*) FROM analyse_produits WHERE COALESCE(Alerte_Rupture, 0) = 1")
        nb_critiques = _scalar(conn, "SELECT COUNT(*) FROM alertes_critiques_best_sellers")
        nb_inflation = _scalar(conn, "SELECT COUNT(*) FROM analyse_produits WHERE Tendance_Prix = 'Hausse ↗'")
        nb_kitting = _scalar(conn, "SELECT COUNT(*) FROM ne_pas_vendre_seul")
        nb_best = _scalar(conn, "SELECT COUNT(*) FROM best_sellers")
        nb_dormants = _scalar(conn, "SELECT COUNT(*) FROM dormants")
        nb_slow = _scalar(conn, "SELECT COUNT(*) FROM slow_moving")
        nb_inactifs_sans_stock = _safe_scalar(conn, "analyse_produits", "SELECT COUNT(*) FROM analyse_produits WHERE COALESCE(Est_Inactif_Sans_Stock, 0) = 1")
        nb_paires = _scalar(conn, "SELECT COUNT(*) FROM paires_frequentes")
        nb_bundles_cache_ia = _safe_scalar(conn, "bundles_ia_cache", "SELECT COUNT(*) FROM bundles_ia_cache WHERE COALESCE(IA_Utilisee, 0) = 1")
        nb_bundles_fallback = _safe_scalar(conn, "bundles_fallback", "SELECT COUNT(*) FROM bundles_fallback")
        nb_bundles_ia = nb_bundles_cache_ia if nb_bundles_cache_ia else nb_bundles_fallback
        cash_cache = _safe_scalar(conn, "bundles_ia_cache", "SELECT COALESCE(SUM(Gain_Tresorerie_Estime), 0) FROM bundles_ia_cache", default=0.0)
        cash_fallback = _safe_scalar(conn, "bundles_fallback", "SELECT COALESCE(SUM(Gain_Tresorerie_Estime), 0) FROM bundles_fallback", default=0.0)
        cash_recovery = cash_cache if cash_cache else cash_fallback
        destock_global = _scalar(
            conn,
            """
            SELECT COALESCE(SUM(Gain_Tresorerie_Estime), 0) FROM analyse_produits
            WHERE (Classe LIKE '%Slow%' OR Classe LIKE '%Dormant%') AND Stock_Total > 0
            """,
            default=0.0,
        )

        scoring_dormance_total = _safe_scalar(conn, "scoring_dormance", "SELECT COUNT(*) FROM scoring_dormance")
        alertes_dormance = _safe_scalar(conn, "alertes_dormance", "SELECT COUNT(*) FROM alertes_dormance")
        score_dormance_moyen = _safe_scalar(conn, "scoring_dormance", "SELECT COALESCE(AVG(Score_Dormance_Metier), 0) FROM scoring_dormance", default=0.0)

    return {
        "total_references": total_refs,
        "references_pertinentes_approvisionnement": nb_pertinent_supply,
        "alertes_rupture": nb_ruptures,
        "alertes_critiques_bestseller": nb_critiques,
        "best_sellers": nb_best,
        "slow_moving": nb_slow,
        "dormants": nb_dormants,
        "references_inactives_sans_stock": nb_inactifs_sans_stock,
        "alertes_inflation": nb_inflation,
        "produits_kitting": nb_kitting,
        "paires_cross_selling": nb_paires,
        "bundles_ia": nb_bundles_ia,
        "bundles_recommandes": nb_bundles_fallback,
        "potentiel_cash_recovery": round(float(cash_recovery), 2),
        "potentiel_destock_global": round(float(destock_global), 2),
        "scoring_dormance_total": scoring_dormance_total,
        "alertes_dormance": alertes_dormance,
        "score_dormance_moyen": round(float(score_dormance_moyen), 4),
    }


@app.get("/api/pareto")
def get_pareto():
    with closing(_get_conn()) as conn:
        return _rows(
            conn,
            """
            SELECT
                Classe,
                COUNT(*) AS nb_produits,
                COALESCE(SUM(Unites_365j), 0) AS total_unites,
                COALESCE(SUM(CA_365j), 0) AS total_ca,
                COALESCE(AVG(Jours_Couverture), 0) AS couverture_moyenne
            FROM analyse_produits
            GROUP BY Classe
            ORDER BY total_unites DESC
            """,
        )


@app.get("/api/evolution-flux")
def get_evolution_flux():
    with closing(_get_conn()) as conn:
        try:
            rows = _rows(
                conn,
                """
                SELECT Mois, Classe, "Type de Flux", Volume
                FROM evolution_flux
                ORDER BY Mois ASC
                """
            )
        except Exception:
            return []

    formatted = {}
    for r in rows:
        m = r["Mois"]
        c = r["Classe"]
        t = r["Type de Flux"]
        v = float(r["Volume"] or 0)
        
        if m not in formatted:
            formatted[m] = {"Mois": m, "Total_Entrees": 0, "Total_Sorties": 0}
            
        if t == "Achats (Entrées)":
            formatted[m]["Total_Entrees"] += v
            formatted[m][f"Entrees_{c}"] = v
        else:
            formatted[m]["Total_Sorties"] += v
            formatted[m][f"Sorties_{c}"] = v

    return sorted(list(formatted.values()), key=lambda x: x["Mois"])


@app.get("/api/alertes-ruptures")
def get_alertes_ruptures():
    with closing(_get_conn()) as conn:
        return _rows(
            conn,
            """
            SELECT
                "Référence", Nom, Classe, Stock_Total, Unites_365j,
                Vitesse_Vente_Jour, Jours_Couverture, Alerte_Critique_BestSeller,
                "Remise_Suggérée", "Remise_Suggérée_Pct"
            FROM analyse_produits
            WHERE Alerte_Rupture = 1
            ORDER BY Alerte_Critique_BestSeller DESC, Jours_Couverture ASC, Stock_Total ASC
            """,
        )


@app.get("/api/ruptures-exclues")
def get_ruptures_exclues(limite: int = Query(default=200, ge=1, le=20000)):
    with closing(_get_conn()) as conn:
        return _safe_rows(
            conn,
            "analyse_produits",
            """
            SELECT
                "Référence", Nom, "Catégorie", Classe, Stock_Total, Unites_365j,
                Jours_Depuis_Vente, Jours_Couverture,
                Alerte_Rupture_Brute, Rupture_Bruit_Exclu,
                Est_Inactif_Sans_Stock, Motif_Rupture_Exclue
            FROM analyse_produits
            WHERE COALESCE(Rupture_Bruit_Exclu, 0) = 1
            ORDER BY Jours_Depuis_Vente DESC, Stock_Total ASC
            LIMIT ?
            """,
            (int(limite),),
        )


@app.get("/api/alertes-critiques-best-sellers")
def get_alertes_critiques_best_sellers():
    with closing(_get_conn()) as conn:
        return _rows(
            conn,
            """
            SELECT
                "Référence", Nom, Classe, Stock_Total, Vitesse_Vente_Jour,
                Jours_Couverture, En_Rupture_Totale, Alerte_Critique_BestSeller
            FROM alertes_critiques_best_sellers
            ORDER BY Jours_Couverture ASC, Stock_Total ASC
            """,
        )


@app.get("/api/ne-pas-vendre-seul")
def get_ne_pas_vendre_seul():
    with closing(_get_conn()) as conn:
        return _rows(
            conn,
            """
            SELECT
                "Référence", Nom, "Catégorie", Classe, Stock_Total,
                Prix_Vente_Base, Ne_Pas_Vendre_Seul, Raison_Ne_Pas_Vendre_Seul,
                "Remise_Suggérée", Prix_Vente_Suggere, Marge_Suggeree_Pct, Gain_Tresorerie_Estime
            FROM ne_pas_vendre_seul
            ORDER BY Prix_Vente_Base ASC
            """,
        )


@app.get("/api/alertes-inflation")
def get_alertes_inflation():
    with closing(_get_conn()) as conn:
        return _rows(
            conn,
            """
            SELECT
                "Référence", Nom, Prix_Achat_Moyen, Prix_Achat_Dernier,
                Variation_Prix_Achat_Pct, Tendance_Prix, Inflation_En_Hausse,
                Stock_Total, "Remise_Suggérée", "Remise_Suggérée_Pct",
                Prix_Vente_Suggere, Marge_Suggeree_Pct
            FROM analyse_produits
            WHERE Tendance_Prix = 'Hausse ↗'
            ORDER BY Variation_Prix_Achat_Pct DESC
            """,
        )


@app.get("/api/cross-selling")
def get_cross_selling(limite: int = Query(default=20, ge=1, le=200)):
    with closing(_get_conn()) as conn:
        return _rows(
            conn,
            """
            SELECT
                "Référence A", "Nom A", "Référence B", "Nom B",
                "Fréquence", Support, "Confiance A->B", "Confiance B->A", Lift
            FROM paires_frequentes
            ORDER BY Lift DESC, "Fréquence" DESC
            LIMIT ?
            """,
            (int(limite),),
        )


@app.get("/api/bundles-fallback")
def get_bundles_fallback(limite: int = Query(default=50, ge=1, le=500)):
    with closing(_get_conn()) as conn:
        return _rows(
            conn,
            "SELECT * FROM bundles_fallback ORDER BY Gain_Tresorerie_Estime DESC LIMIT ?",
            (int(limite),),
        )


@app.get("/api/bundles-ia")
def get_bundles_ia(
    limite: int = Query(default=50, ge=1, le=500),
    only_ia: bool = Query(default=False),
):
    where = "WHERE COALESCE(IA_Utilisee, 0) = 1" if only_ia else ""
    with closing(_get_conn()) as conn:
        return _rows(
            conn,
            f"""
            SELECT *
            FROM bundles_ia_cache
            {where}
            ORDER BY
                COALESCE(IA_Utilisee, 0) DESC,
                COALESCE(Score_IA, 0) DESC,
                Gain_Tresorerie_Estime DESC
            LIMIT {int(limite)}
            """,
        )


@app.post("/api/bundles-fallback/validate")
def post_validate_fallback_bundles(
    limit: int | None = Query(default=None, ge=1, le=50),
    force_refresh: bool = Query(default=False),
):
    with closing(_get_conn()) as conn:
        config = _load_bundle_config(conn)
        total_available = int(_scalar(conn, "SELECT COUNT(*) FROM bundles_fallback", default=0))
        effective_limit = min(total_available, 50) if limit is None else min(int(limit), 50)

        result = validate_all_fallback_bundles(
            conn,
            config=config,
            limit=effective_limit,
            force_refresh=force_refresh,
        )

        result["requested_limit"] = limit
        result["effective_limit"] = effective_limit
        result["total_available"] = total_available
        result["validated_with_ai"] = sum(
            1 for b in result.get("bundles", []) if _truthy(b.get("IA_Utilisee"))
        )
        result["validated_cached_without_ai"] = (
            result.get("validated_total", 0) - result["validated_with_ai"]
        )

        conn.commit()
        return result


@app.get("/api/produits/tous")
def get_tous_les_produits(
    limite: int = Query(default=10000, ge=1, le=20000),
    offset: int = Query(default=0, ge=0),
    classe: str = Query(default=""),
    rupture: bool | None = Query(default=None),
):
    conditions = []
    params: list[Any] = []

    if classe:
        conditions.append("Classe LIKE ?")
        params.append(f"%{classe}%")

    if rupture is not None:
        conditions.append("Alerte_Rupture = ?")
        params.append(1 if rupture else 0)

    where = f"WHERE {' AND '.join(conditions)}" if conditions else ""

    with closing(_get_conn()) as conn:
        total = _scalar(conn, f"SELECT COUNT(*) FROM analyse_produits {where}", tuple(params))
        rows = _rows(
            conn,
            f"""
            SELECT *
            FROM analyse_produits
            {where}
            ORDER BY COALESCE(Alerte_Critique_BestSeller, 0) DESC, COALESCE(CA_365j, 0) DESC
            LIMIT ? OFFSET ?
            """,
            tuple(params) + (limite, offset),
        )

    return {
        "total": total,
        "limite": limite,
        "offset": offset,
        "produits": rows,
    }


@app.get("/api/produits/{reference:path}/scoring")
def get_scoring_produit(reference: str):
    reference = _decode_reference(reference)
    ref_upper = reference.upper()
    with closing(_get_conn()) as conn:
        produit = _rows(
            conn,
            'SELECT * FROM analyse_produits WHERE UPPER(TRIM("Référence")) = UPPER(TRIM(?)) LIMIT 1',
            (ref_upper,),
        )
        if not produit:
            raise HTTPException(status_code=404, detail=f"Produit '{reference}' introuvable.")

        scoring = _safe_rows(
            conn,
            "scoring_dormance",
            """
            SELECT *
            FROM scoring_dormance
            WHERE UPPER(TRIM("Référence")) = UPPER(TRIM(?))
            LIMIT 1
            """,
            (ref_upper,),
        )

    return {
        "produit": produit[0],
        "scoring_dormance": scoring[0] if scoring else None,
    }



@app.get("/api/produits/{reference:path}")
def get_produit(reference: str):
    reference = _decode_reference(reference)
    ref_upper = reference.upper()

    with closing(_get_conn()) as conn:
        produits = _rows(
            conn,
            """
            SELECT *
            FROM analyse_produits
            WHERE "Référence" = ?
            """,
            (ref_upper,),
        )

        if not produits:
            raise HTTPException(
                status_code=404,
                detail=f"Produit '{reference}' introuvable.",
            )

        cols = _table_columns(conn, "historique_mouvements")
        if not cols:
            raise HTTPException(
                status_code=500,
                detail="Table historique_mouvements introuvable ou schéma inaccessible.",
            )

        ref_col = _pick_existing(cols, "Référence", "Reference", "REF", "Ref")
        date_col = _pick_existing(cols, "Date", "DATE")
        qty_col = _pick_existing(cols, "Quantité", "Quantite", "Qte", "Quantity")
        op_col = _pick_existing(cols, "Opération", "Operation", "Type_Operation")
        partner_col = _pick_existing(cols, "Partenaire", "Partner", "Fournisseur", "Client")

        if not ref_col or not date_col or not qty_col:
            raise HTTPException(
                status_code=500,
                detail=(
                    "Colonnes insuffisantes dans historique_mouvements. "
                    f"Colonnes trouvées: {sorted(cols)}"
                ),
            )

        op_sql = f'"{op_col}"' if op_col else "''"
        partner_sql = f'"{partner_col}"' if partner_col else "''"

        mouvements = _rows(
            conn,
            f'''
            SELECT
                "{date_col}" AS "Date",
                "{qty_col}" AS "Quantité",
                {op_sql} AS "Opération",
                {partner_sql} AS Partenaire
            FROM historique_mouvements
            WHERE UPPER(TRIM("{ref_col}")) = UPPER(TRIM(?))
            ORDER BY "{date_col}" ASC
            ''',
            (ref_upper,),
        )

    cash_cycle = _build_cash_cycle(mouvements)

    return {
        "produit": produits[0],
        "mouvements": mouvements,
        "cash_cycle": cash_cycle,
    }


@app.get("/api/complementaires/{query:path}")
def get_complementaires(query: str):
    query = _decode_reference(query)
    with closing(_get_conn()) as conn:
        produits = _rows(
            conn,
            'SELECT * FROM analyse_produits WHERE "Référence" = ? OR Nom LIKE ? LIMIT 1',
            (query.upper(), f"%{query}%"),
        )

        if not produits:
            raise HTTPException(
                status_code=404,
                detail=f"Produit '{query}' introuvable.",
            )

        produit = produits[0]
        ref_found = str(produit["Référence"])

        bundles_ia = _rows(
            conn,
            """
            SELECT * FROM bundles_ia_cache
            WHERE Ref_Appel = ? OR Ref_A_Liquider = ?
            ORDER BY COALESCE(IA_Utilisee, 0) DESC, COALESCE(Score_IA, 0) DESC
            """,
            (ref_found, ref_found),
        )

        candidates = _rows(
            conn,
            """
            SELECT * FROM bundle_candidates
            WHERE Ref_A_Liquider = ? OR Ref_Candidat = ?
            ORDER BY Score_Final DESC, Candidate_Rank ASC
            LIMIT 25
            """,
            (ref_found, ref_found),
        )

        bundles_fb = _rows(
            conn,
            "SELECT * FROM bundles_fallback WHERE Ref_Appel = ? OR Ref_A_Liquider = ?",
            (ref_found, ref_found),
        )

        paires = _rows(
            conn,
            """
            SELECT * FROM paires_frequentes
            WHERE "Référence A" = ? OR "Référence B" = ?
            ORDER BY Lift DESC, "Fréquence" DESC
            LIMIT 20
            """,
            (ref_found, ref_found),
        )

    complementaires: list[dict[str, Any]] = []
    seen: set[str] = set()

    def add(ref: str, nom: str, source: str, score, justification: str, strategie: str, cash=None, remise=None):
        ref = str(ref or "").strip()
        if not ref or ref == ref_found or ref in seen:
            return

        seen.add(ref)
        complementaires.append({
            "reference": ref,
            "nom": str(nom or ""),
            "source": source,
            "score_ia": score,
            "justification": str(justification or ""),
            "strategie": str(strategie or ""),
            "cash_estime": cash,
            "remise": remise,
        })

    for b in bundles_ia:
        is_loco = str(b.get("Ref_Appel", "")) == ref_found
        add(
            str(b["Ref_A_Liquider"] if is_loco else b["Ref_Appel"]),
            str(b["Produit_A_Liquider"] if is_loco else b["Produit_Appel"]),
            "IA marché" if _truthy(b.get("IA_Utilisee")) else "Validation marché",
            b.get("Score_IA"),
            b.get("Raison_IA") or b.get("Justification") or "",
            b.get("Strategie", ""),
            b.get("Gain_Tresorerie_Estime"),
            b.get("Remise_Suggérée"),
        )

    for c in sorted(candidates, key=_market_rank_score, reverse=True):
        is_boulet = str(c.get("Ref_A_Liquider", "")) == ref_found
        other_ref = str(c["Ref_Candidat"] if is_boulet else c["Ref_A_Liquider"])
        other_nom = str(c["Produit_Candidat"] if is_boulet else c["Produit_A_Liquider"])
        compat = float(c.get("Compatibilite", 0) or 0)
        score = round(min(10.0, _market_rank_score(c)), 1)
        reason = c.get("Justification_Base") or (
            f"Marché: compatibilité {compat:.0%}, "
            f"score heuristique {float(c.get('Score_Heuristique', 0) or 0):.2f}, "
            f"score historique {float(c.get('Score_Historique', 0) or 0):.2f}."
        )

        add(
            other_ref, other_nom, "Marché", score, reason,
            c.get("Strategie_Base", ""),
            c.get("Gain_Tresorerie_Estime_Fallback"),
            c.get("Remise_Suggérée"),
        )

    for b in bundles_fb:
        is_loco = str(b.get("Ref_Appel", "")) == ref_found
        add(
            str(b["Ref_A_Liquider"] if is_loco else b.get("Ref_Appel", "")),
            str(b["Produit_A_Liquider"] if is_loco else b.get("Produit_Appel", "")),
            "Fallback marché", None,
            str(b.get("Justification") or ""),
            str(b.get("Strategie") or ""),
            b.get("Gain_Tresorerie_Estime"),
            b.get("Remise_Suggérée"),
        )

    for p in paires:
        is_a = str(p.get("Référence A", "")) == ref_found
        other_ref = str(p["Référence B"] if is_a else p["Référence A"])
        other_nom = str(p.get("Nom B") if is_a else p.get("Nom A") or "")
        conf = float(p["Confiance A->B"] if is_a else p["Confiance B->A"])
        freq = int(p.get("Fréquence", 0) or 0)
        lift = float(p.get("Lift", 0) or 0)

        add(
            other_ref, other_nom, "Preuve marché (historique)",
            round(min(lift * 2, 10), 1),
            f"Signal marché observé: achetés ensemble {freq} fois, confiance {conf*100:.0f}%, lift {lift:.2f}.",
            "Historique ventes",
        )

    order = {
        "IA marché": 0,
        "Validation marché": 1,
        "Marché": 2,
        "Fallback marché": 3,
        "Preuve marché (historique)": 4,
    }

    complementaires.sort(
        key=lambda x: (
            order.get(x["source"], 9),
            -(float(x["score_ia"] or 0)),
            -(float(x["cash_estime"] or 0)),
        )
    )

    return {
        "produit": produit,
        "complementaires": complementaires,
        "total": len(complementaires),
        "breakdown": {
            "ia_marche": sum(1 for c in complementaires if c["source"] == "IA marché"),
            "validation_marche": sum(1 for c in complementaires if c["source"] == "Validation marché"),
            "marche": sum(1 for c in complementaires if c["source"] == "Marché"),
            "fallback_marche": sum(1 for c in complementaires if c["source"] == "Fallback marché"),
            "preuve_historique": sum(1 for c in complementaires if c["source"] == "Preuve marché (historique)"),
        },
    }


# ---------------------------------------------------------------------------
# Endpoints Scoring métier — dormance et déstockage
# ---------------------------------------------------------------------------

@app.get("/api/scoring/kpis")
def get_scoring_kpis():
    with closing(_get_conn()) as conn:
        run_meta = _safe_rows(conn, "pipeline_run_meta", "SELECT * FROM pipeline_run_meta LIMIT 1")
        metrics = _safe_rows(conn, "scoring_metrics", "SELECT * FROM scoring_metrics")

        total_scored = _safe_scalar(conn, "scoring_dormance", "SELECT COUNT(*) FROM scoring_dormance")
        alertes_dormance = _safe_scalar(conn, "alertes_dormance", "SELECT COUNT(*) FROM alertes_dormance")
        score_moyen = _safe_scalar(conn, "scoring_dormance", "SELECT COALESCE(AVG(Score_Dormance_Metier), 0) FROM scoring_dormance", default=0.0)
        score_max = _safe_scalar(conn, "scoring_dormance", "SELECT COALESCE(MAX(Score_Dormance_Metier), 0) FROM scoring_dormance", default=0.0)
        stock_prioritaire = _safe_scalar(
            conn,
            "alertes_dormance",
            "SELECT COALESCE(SUM(Stock_Total), 0) FROM alertes_dormance",
            default=0.0,
        )

    return {
        "methode": "Scoring métier explicable",
        "cible": "Score_Dormance_Metier",
        "total_scored": total_scored,
        "alertes_dormance": alertes_dormance,
        "score_dormance_moyen": round(float(score_moyen), 4),
        "score_dormance_max": round(float(score_max), 4),
        "stock_total_prioritaire": round(float(stock_prioritaire), 2),
        "run_meta": run_meta[0] if run_meta else None,
        "scoring_metrics": metrics,
    }


@app.get("/api/scoring/dormance")
def get_scoring_dormance(
    limite: int = Query(default=200, ge=1, le=20000),
    only_alertes: bool = Query(default=False),
):
    table = "alertes_dormance" if only_alertes else "scoring_dormance"
    with closing(_get_conn()) as conn:
        return _safe_rows(
            conn,
            table,
            f"""
            SELECT *
            FROM {table}
            ORDER BY Score_Dormance_Metier DESC, Stock_Total DESC
            LIMIT ?
            """,
            (int(limite),),
        )


@app.get("/api/scoring/alertes-dormance")
def get_alertes_dormance(limite: int = Query(default=200, ge=1, le=20000)):
    with closing(_get_conn()) as conn:
        return _safe_rows(
            conn,
            "alertes_dormance",
            """
            SELECT *
            FROM alertes_dormance
            ORDER BY Score_Dormance_Metier DESC, Stock_Total DESC
            LIMIT ?
            """,
            (int(limite),),
        )


@app.get("/api/scoring/metrics")
def get_scoring_metrics():
    with closing(_get_conn()) as conn:
        return _safe_rows(
            conn,
            "scoring_metrics",
            "SELECT * FROM scoring_metrics ORDER BY Cible ASC",
        )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("api:app", host="127.0.0.1", port=8000, reload=True)
