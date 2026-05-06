# modules/transform/ai_bundles.py
from __future__ import annotations

import os
import json
import sqlite3
import pandas as pd
import numpy as np
import time
from datetime import datetime as _dt
from collections import defaultdict
from typing import Any
from urllib import error as _urlerror
from urllib import request as _urlrequest

from .constants import (
    _GROQ_URL, _DEFAULT_AI_MODELS, DEFAULT_BUNDLE_AI_MODEL, 
    _BUNDLE_CACHE_COLUMNS, _HARD_SUBSTITUTE_FAMILIES
)
from .utils import (
    _stock_value, _format_bundle_reason, _ai_is_trueish, 
    _extract_retry_after, _strip_json_fences, _ai_model_candidates,
    _safe_float, _safe_upper
)
from .analytics import compute_remise_suggeree
from .cross_selling import _infer_product_family, _infer_signal_type, _build_family_signal_payload, _bundle_compatibility_score

class BundleAIQuotaExceeded(RuntimeError):
    def __init__(self, message: str, retry_after_seconds: int | None = None, fallback_row: dict[str, Any] | None = None):
        super().__init__(message)
        self.retry_after_seconds = retry_after_seconds
        self.fallback_row = fallback_row

def _get_ai_api_key() -> str:
    # 1. On force Python à lire le fichier .env localement
    try:
        from dotenv import load_dotenv
        load_dotenv()
    except ImportError:
        pass
    
    key = (os.getenv("GROQ_API_KEY") or os.getenv("LLAMA_API_KEY") or os.getenv("PSG_GROQ_API_KEY") or "")
    
    # 2. On affiche un message d'alerte dans le terminal si la clé n'est pas trouvée
    if not key:
        print("\n❌ ERREUR CRITIQUE IA : Aucune clé API trouvée ! Vérifiez que GROQ_API_KEY est bien dans votre fichier .env")
    else:
        print(f"\n✅ Clé API IA détectée (commence par {key[:4]}...)")
        
    return key
def _groq_headers(api_key: str) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "SmartInventoryPSG/1.1 (+Windows; Python urllib)",
    }

def _ensure_bundle_cache_table(conn: sqlite3.Connection) -> None:
    conn.execute(
        '''CREATE TABLE IF NOT EXISTS bundles_ia_cache (
            Produit_Appel TEXT, Ref_Appel TEXT, Produit_A_Liquider TEXT, Ref_A_Liquider TEXT PRIMARY KEY,
            Stock_A_Vider REAL, "Remise_Suggérée" TEXT, Gain_Tresorerie_Estime REAL, Strategie TEXT,
            Justification TEXT, IA_Utilisee INTEGER, Modele_IA TEXT, Score_IA REAL, Raison_IA TEXT, Generated_At TEXT
        )'''
    )

def _db_rows(conn: sqlite3.Connection, sql: str, params: tuple = ()) -> list[dict[str, Any]]:
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    cur.execute(sql, params)
    return [dict(r) for r in cur.fetchall()]

def _upsert_bundle_cache_row(conn: sqlite3.Connection, row: dict[str, Any]) -> dict[str, Any]:
    _ensure_bundle_cache_table(conn)
    conn.execute("DELETE FROM bundles_ia_cache WHERE Ref_A_Liquider = ?", (row["Ref_A_Liquider"],))
    pd.DataFrame([row], columns=_BUNDLE_CACHE_COLUMNS).to_sql("bundles_ia_cache", conn, if_exists="append", index=False)
    return row

def _fallback_from_candidates(candidate_rows: list[dict[str, Any]], quota_message: str | None = None) -> dict[str, Any]:
    chosen = sorted(candidate_rows, key=lambda r: (r.get("Candidate_Rank", 999), -float(r.get("Score_Final", 0))))[0]
    justification = chosen.get("Justification_Base") or chosen.get("Justification") or "Fallback métier basé sur le meilleur candidat disponible."
    return {
        "Produit_Appel": chosen["Produit_Candidat"], "Ref_Appel": chosen["Ref_Candidat"],
        "Produit_A_Liquider": chosen["Produit_A_Liquider"], "Ref_A_Liquider": chosen["Ref_A_Liquider"],
        "Stock_A_Vider": chosen["Stock_A_Vider"], "Remise_Suggérée": chosen["Remise_Suggérée"],
        "Gain_Tresorerie_Estime": chosen["Gain_Tresorerie_Estime_Fallback"],
        "Strategie": f"Fallback {chosen['Strategie_Base']}", "Justification": justification,
        "IA_Utilisee": 0, "Modele_IA": None, "Score_IA": None, "Raison_IA": quota_message,
        "Generated_At": _dt.now().strftime("%Y-%m-%d %H:%M:%S"),
    }

def _build_candidate_rows_and_fallback(df_analyse: pd.DataFrame, df_paires: pd.DataFrame, config: dict | None = None) -> tuple[pd.DataFrame, pd.DataFrame, dict]:
    print("[TRANSFORM – Étape 6] Génération des candidats bundles (ETL rapide, sans IA)...")
    config = config or {}

    candidate_cols = [
        "Ref_A_Liquider", "Produit_A_Liquider", "Categorie_A_Liquider", "Classe_A_Liquider",
        "Stock_A_Vider", "Valeur_Stock_A_Vider", "Jours_Depuis_Vente", "Unites_365j_A_Liquider",
        "Famille_A_Liquider", "Signal_A_Liquider", "Ref_Candidat", "Produit_Candidat", "Categorie_Candidat", "Classe_Candidat",
        "Stock_Candidat", "Unites_365j_Candidat", "Famille_Candidat", "Signal_Candidat",
        "Candidate_Rank", "Strategie_Base", "Justification_Base", "Compatibilite", "Score_Historique", "Score_Heuristique", "Score_Final",
        "Frequence_Historique", "Confiance_Historique", "Lift_Historique", "Remise_Suggérée", "Gain_Tresorerie_Estime_Fallback",
    ]
    fallback_cols = [
        "Produit_Appel", "Ref_Appel", "Produit_A_Liquider", "Ref_A_Liquider",
        "Stock_A_Vider", "Remise_Suggérée", "Gain_Tresorerie_Estime", "Strategie", "Justification", "IA_Utilisee", "Modele_IA", "Score_IA", "Raison_IA", "Generated_At",
    ]

    empty_meta = {"bundle_ai_externalized": True, "bundle_ai_in_etl": False, "bundle_candidates_count": 0, "bundles_fallback_count": 0, "bundle_ai_enabled": False, "bundle_ai_model": None, "bundle_ai_calls_attempted": 0, "bundle_ai_calls_succeeded": 0, "bundle_ai_bundles_count": 0}
    if df_analyse.empty: return pd.DataFrame(columns=candidate_cols), pd.DataFrame(columns=fallback_cols), empty_meta

    boulets = df_analyse[df_analyse["Classe"].isin(["🐢 Slow Moving", "💤 Dormant"]) & (df_analyse["Stock_Total"] > 0)].copy()
    stars = df_analyse[(df_analyse["Classe"] == "🔥 Best Seller") & (df_analyse["Stock_Total"] > 0) & (df_analyse["Unites_365j"] > 0)].copy()
    if boulets.empty or stars.empty: return pd.DataFrame(columns=candidate_cols), pd.DataFrame(columns=fallback_cols), empty_meta

    boulets["Valeur_Stock"] = boulets.apply(_stock_value, axis=1)
    max_velocity = max(float(stars["Unites_365j"].max()), 1.0)
    max_star_stock = max(float(stars["Stock_Total"].max()), 1.0)
    max_bundles = int(config.get("max_bundles", 15))
    max_boulets = int(config.get("max_boulets_for_bundles", max(30, max_bundles * 3)))
    max_per_star = int(config.get("max_bundles_per_star", 3))
    max_candidates_per_product = int(config.get("max_bundle_candidates_per_product", 6))
    boulets = boulets.sort_values(["Valeur_Stock", "Jours_Depuis_Vente"], ascending=[False, False]).head(max_boulets)

    pair_records_by_ref: defaultdict[str, list[pd.Series]] = defaultdict(list)
    if not df_paires.empty:
        for _, row in df_paires.iterrows():
            pair_records_by_ref[row["Référence A"]].append(row)
            pair_records_by_ref[row["Référence B"]].append(row)

    candidate_rows: list[dict] = []
    fallback_rows: list[dict] = []
    star_usage_count: dict[str, int] = {}

    def _build_fallback_row(boulet_row: pd.Series, chosen: dict) -> dict:
        star_row = stars[stars["Référence"] == chosen["Référence"]].iloc[0]
        mini_df = pd.DataFrame([boulet_row]).reset_index(drop=True)
        _df_price = compute_remise_suggeree(mini_df, config)
        remise_str = _df_price["Remise_Suggérée"].iloc[0]
        gain      = _df_price["Gain_Tresorerie_Estime"].iloc[0]
        justification_base = _format_bundle_reason(chosen.get("Historique"), chosen.get("Heuristic_Reason", ""))
        return {
            "Produit_Appel": star_row["Nom"], "Ref_Appel": star_row["Référence"], "Produit_A_Liquider": boulet_row["Nom"], "Ref_A_Liquider": boulet_row["Référence"],
            "Stock_A_Vider": boulet_row["Stock_Total"], "Remise_Suggérée": remise_str, "Gain_Tresorerie_Estime": gain, "Strategie": f"Fallback {chosen['Strategie_Base']}",
            "Justification": justification_base, "IA_Utilisee": 0, "Modele_IA": None, "Score_IA": None, "Raison_IA": None, "Generated_At": None,
        }

    for _, boulet in boulets.iterrows():
        hist_candidates = []
        for pair_row in pair_records_by_ref.get(boulet["Référence"], []):
            other_ref = pair_row["Référence B"] if pair_row["Référence A"] == boulet["Référence"] else pair_row["Référence A"]
            star_match = stars[stars["Référence"] == other_ref]
            if star_match.empty: continue
            star = star_match.iloc[0]
            confidence = float(pair_row["Confiance A->B"] if pair_row["Référence A"] == boulet["Référence"] else pair_row["Confiance B->A"])
            frequency = float(pair_row.get("Fréquence", 0))
            lift = float(pair_row.get("Lift", 0))
            compat = _bundle_compatibility_score(boulet, star)
            hist_score = 0.45 * confidence + 0.25 * min(lift, 3.0) / 3.0 + 0.15 * min(frequency, 20.0) / 20.0 + 0.15 * compat
            family, signal = _build_family_signal_payload(star["Référence"], star["Nom"], star.get("Catégorie", ""))
            hist_candidates.append({
                "Référence": star["Référence"], "Nom": star["Nom"], "Catégorie": star.get("Catégorie", ""), "Classe": star.get("Classe", ""), "Famille": family, "Signal": signal,
                "Stock_Total": float(star.get("Stock_Total", 0)), "Unites_365j": float(star.get("Unites_365j", 0)), "Compatibilite": compat, "Score_Historique": hist_score,
                "Score_Heuristique": compat, "Score_Final": hist_score, "Historique": {"Fréquence": int(frequency), "Confiance": confidence, "Lift": lift},
                "Frequence_Historique": int(frequency), "Confiance_Historique": confidence, "Lift_Historique": lift, "Strategie_Base": "Données Historiques",
                "Heuristic_Reason": f"Compatibilité {_infer_product_family(boulet)} → {family}",
            })

        heur_candidates = []
        for _, star in stars[stars["Référence"] != boulet["Référence"]].iterrows():
            compat = _bundle_compatibility_score(boulet, star)
            if compat < 0.45: continue
            velocity_score = float(star.get("Unites_365j", 0)) / max_velocity
            stock_score = float(star.get("Stock_Total", 0)) / max_star_stock
            heuristic_score = 0.65 * compat + 0.25 * velocity_score + 0.10 * stock_score
            family, signal = _build_family_signal_payload(star["Référence"], star["Nom"], star.get("Catégorie", ""))
            heur_candidates.append({
                "Référence": star["Référence"], "Nom": star["Nom"], "Catégorie": star.get("Catégorie", ""), "Classe": star.get("Classe", ""), "Famille": family, "Signal": signal,
                "Stock_Total": float(star.get("Stock_Total", 0)), "Unites_365j": float(star.get("Unites_365j", 0)), "Compatibilite": compat, "Score_Historique": 0.0,
                "Score_Heuristique": heuristic_score, "Score_Final": heuristic_score, "Historique": None, "Frequence_Historique": 0, "Confiance_Historique": 0.0, "Lift_Historique": 0.0,
                "Strategie_Base": "Heuristique Métier", "Heuristic_Reason": f"Bundle métier cohérent {_infer_product_family(boulet)} + {family}",
            })

        by_ref: dict[str, dict] = {}
        for candidate in sorted(hist_candidates, key=lambda x: x["Score_Historique"], reverse=True)[:10] + sorted(heur_candidates, key=lambda x: x["Score_Heuristique"], reverse=True)[:10]:
            ref = candidate["Référence"]
            if ref not in by_ref: by_ref[ref] = candidate
            else:
                existing = by_ref[ref]
                existing["Score_Historique"] = max(existing["Score_Historique"], candidate["Score_Historique"])
                existing["Score_Heuristique"] = max(existing["Score_Heuristique"], candidate["Score_Heuristique"])
                existing["Score_Final"] = max(existing["Score_Historique"], existing["Score_Heuristique"])
                if existing.get("Historique") is None and candidate.get("Historique") is not None:
                    existing["Historique"] = candidate["Historique"]
                    existing["Frequence_Historique"] = candidate["Frequence_Historique"]
                    existing["Confiance_Historique"] = candidate["Confiance_Historique"]
                    existing["Lift_Historique"] = candidate["Lift_Historique"]
                    existing["Strategie_Base"] = "Données Historiques + Heuristique"

        merged_candidates = sorted(by_ref.values(), key=lambda x: x["Score_Final"], reverse=True)
        if not merged_candidates: continue

        _df_price = compute_remise_suggeree(pd.DataFrame([boulet]).reset_index(drop=True), config)
        remise_str = _df_price["Remise_Suggérée"].iloc[0]
        remise_val = _df_price["Remise_Suggérée_Pct"].iloc[0]
        boulet_family, boulet_signal = _build_family_signal_payload(boulet["Référence"], boulet["Nom"], boulet.get("Catégorie", ""))

        for rank, cand in enumerate(merged_candidates[:max_candidates_per_product], start=1):
            candidate_rows.append({
                "Ref_A_Liquider": boulet["Référence"], "Produit_A_Liquider": boulet["Nom"], "Categorie_A_Liquider": boulet.get("Catégorie", ""), "Classe_A_Liquider": boulet.get("Classe", ""),
                "Stock_A_Vider": float(boulet.get("Stock_Total", 0)), "Valeur_Stock_A_Vider": round(float(boulet.get("Valeur_Stock", 0)), 2), "Jours_Depuis_Vente": float(boulet.get("Jours_Depuis_Vente", 0)),
                "Unites_365j_A_Liquider": float(boulet.get("Unites_365j", 0)), "Famille_A_Liquider": boulet_family, "Signal_A_Liquider": boulet_signal,
                "Ref_Candidat": cand["Référence"], "Produit_Candidat": cand["Nom"], "Categorie_Candidat": cand.get("Catégorie", ""), "Classe_Candidat": cand.get("Classe", ""),
                "Stock_Candidat": float(cand.get("Stock_Total", 0)), "Unites_365j_Candidat": float(cand.get("Unites_365j", 0)), "Famille_Candidat": cand.get("Famille"), "Signal_Candidat": cand.get("Signal"),
                "Candidate_Rank": rank, "Strategie_Base": cand["Strategie_Base"], "Justification_Base": _format_bundle_reason(cand.get("Historique"), cand.get("Heuristic_Reason", "")),
                "Compatibilite": round(float(cand.get("Compatibilite", 0)), 4), "Score_Historique": round(float(cand.get("Score_Historique", 0)), 4), "Score_Heuristique": round(float(cand.get("Score_Heuristique", 0)), 4),
                "Score_Final": round(float(cand.get("Score_Final", 0)), 4), "Frequence_Historique": int(cand.get("Frequence_Historique", 0)), "Confiance_Historique": round(float(cand.get("Confiance_Historique", 0)), 4),
                "Lift_Historique": round(float(cand.get("Lift_Historique", 0)), 4), "Remise_Suggérée": remise_str, "Gain_Tresorerie_Estime_Fallback": _df_price["Gain_Tresorerie_Estime"].iloc[0],
            })

        eligible = [cand for cand in merged_candidates if star_usage_count.get(cand["Référence"], 0) < max_per_star]
        chosen = eligible[0] if eligible else merged_candidates[0]
        star_usage_count[chosen["Référence"]] = star_usage_count.get(chosen["Référence"], 0) + 1
        fallback_rows.append(_build_fallback_row(boulet, chosen))

    candidates_df = pd.DataFrame(candidate_rows, columns=candidate_cols)
    if not candidates_df.empty:
        candidates_df = candidates_df.sort_values(["Score_Final", "Valeur_Stock_A_Vider", "Candidate_Rank"], ascending=[False, False, True]).reset_index(drop=True)

    fallback_df = pd.DataFrame(fallback_rows, columns=fallback_cols)
    if not fallback_df.empty:
        fallback_df = fallback_df.sort_values("Gain_Tresorerie_Estime", ascending=False).head(max_bundles).reset_index(drop=True)

    meta = empty_meta | {"bundle_candidates_count": len(candidates_df), "bundles_fallback_count": len(fallback_df)}
    return candidates_df, fallback_df, meta


def _build_ai_prompt(boulet: dict[str, Any], candidate_rows: list[dict[str, Any]]) -> str:
    shortlist = []
    for row in candidate_rows:
        shortlist.append({
            "Référence": row["Ref_Candidat"], "Nom": row["Produit_Candidat"], "Catégorie": row["Categorie_Candidat"], "Famille": row["Famille_Candidat"], "Signal": row["Signal_Candidat"],
            "Unites_365j": row["Unites_365j_Candidat"], "Stock_Total": row["Stock_Candidat"], "Score_Historique": row["Score_Historique"], "Score_Heuristique": row["Score_Heuristique"],
            "Compatibilite": row["Compatibilite"], "Historique": {"Fréquence": row["Frequence_Historique"], "Confiance": row["Confiance_Historique"], "Lift": row["Lift_Historique"]},
        })
    return f"""
Tu es un expert avant-vente B2B spécialisé en vidéosurveillance, réseau et contrôle d'accès pour un distributeur au Maroc.
MISSION : Choisir UN SEUL best seller dans la shortlist à proposer en bundle avec le produit dormant ci-dessous.
Objectif commercial : accélérer l'écoulement du stock dormant grâce à une offre groupée crédible.
RÈGLES PRIORITAIRES :
1. Ne jamais mélanger analogique et IP.
2. Choisir un produit complémentaire, pas un substitut.
3. Préférer les combinaisons techniquement crédibles pour un installateur.
4. L'historique d'achat croisé est un signal important, mais pas le seul.

Produit à liquider :
{json.dumps(boulet, ensure_ascii=False, indent=2)}

Shortlist :
{json.dumps(shortlist, ensure_ascii=False, indent=2)}

Réponds UNIQUEMENT avec un JSON valide sans markdown :
{{
  "reference_choisie": "...", "raison": "...", "score_ia": 0
}}
"""

def _call_groq_llama(prompt: str, allowed_refs: set[str], config: dict | None = None) -> dict[str, Any] | None:
    api_key = _get_ai_api_key()
    if not api_key: return None
    last_error: Exception | None = None
    for model_name in _ai_model_candidates(config):
        print(f"⏳ IA en cours de réflexion avec le modèle : {model_name}...")
        payload = {
            "model": model_name, "temperature": 0.2, "max_tokens": 300, "response_format": {"type": "json_object"},
            "messages": [{"role": "system", "content": "Tu dois renvoyer uniquement du JSON valide. N'invente jamais une référence hors shortlist."}, {"role": "user", "content": prompt}],
        }
        req = _urlrequest.Request(_GROQ_URL, data=json.dumps(payload).encode("utf-8"), headers=_groq_headers(api_key), method="POST")
        try:
            with _urlrequest.urlopen(req, timeout=45) as response: raw = response.read().decode("utf-8")
            data = json.loads(raw)
            content = data["choices"][0]["message"]["content"]
            parsed = json.loads(_strip_json_fences(content))
            if parsed.get("reference_choisie") not in allowed_refs: return None
            parsed["_model_used"] = model_name
            print("✅ Réponse de l'IA reçue avec succès !")
            return parsed
        except _urlerror.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="replace") if hasattr(exc, "read") else str(exc)
            print(f"❌ ERREUR HTTP IA ({model_name}) : {exc.code} - {body}")
            retry_after = _extract_retry_after(body)
            last_error = exc
            if exc.code == 429 or "rate limit" in body.lower() or "quota" in body.lower():
                raise BundleAIQuotaExceeded(body, retry_after_seconds=retry_after) from exc
            continue
        except Exception as exc:
            print(f"❌ ERREUR TECHNIQUE IA ({model_name}) : {exc}")
            last_error = exc
            continue
    return None

def generate_bundle_for_reference(conn: sqlite3.Connection, ref_a_liquider: str, config: dict | None = None, force_refresh: bool = False, stop_on_quota: bool = False) -> dict[str, Any] | None:
    config = config or {}
    _ensure_bundle_cache_table(conn)
    ref_a_liquider = ref_a_liquider.upper()

    if not force_refresh:
        cached = _db_rows(conn, "SELECT * FROM bundles_ia_cache WHERE Ref_A_Liquider = ?", (ref_a_liquider,))
        if cached and str(cached[0].get("IA_Utilisee", "0")).strip() in {"1", "True", "true"}:
            return cached[0]

    candidate_rows = _db_rows(conn, "SELECT * FROM bundle_candidates WHERE Ref_A_Liquider = ? ORDER BY Candidate_Rank ASC, Score_Final DESC", (ref_a_liquider,))
    if not candidate_rows: return None

    top = candidate_rows[0]
    boulet = {
        "Référence": top["Ref_A_Liquider"], "Nom": top["Produit_A_Liquider"], "Catégorie": top["Categorie_A_Liquider"], "Classe": top["Classe_A_Liquider"],
        "Famille": top["Famille_A_Liquider"], "Signal": top["Signal_A_Liquider"], "Stock_Total": top["Stock_A_Vider"], "Jours_Depuis_Vente": top["Jours_Depuis_Vente"],
        "Unites_365j": top["Unites_365j_A_Liquider"], "Valeur_Stock": top["Valeur_Stock_A_Vider"],
    }

    shortlist_size = int(config.get("bundle_ai_shortlist_size", 6))
    prompt = _build_ai_prompt(boulet, candidate_rows[:shortlist_size])

    try:
        ai_result = _call_groq_llama(prompt, {row["Ref_Candidat"] for row in candidate_rows}, config)
    except BundleAIQuotaExceeded as exc:
        retry_note = f"Quota Groq/Llama atteint. Réessaie dans ~{exc.retry_after_seconds}s." if exc.retry_after_seconds else "Quota Groq/Llama atteint. Réessaie plus tard."
        fallback_row = _upsert_bundle_cache_row(conn, _fallback_from_candidates(candidate_rows, quota_message=retry_note))
        if stop_on_quota: raise BundleAIQuotaExceeded(retry_note, retry_after_seconds=exc.retry_after_seconds, fallback_row=fallback_row) from exc
        return fallback_row

    fallback = _fallback_from_candidates(candidate_rows)

    if ai_result:
        selected = next((row for row in candidate_rows if row["Ref_Candidat"] == ai_result["reference_choisie"]), None)
        if selected is not None:
            final_row = {
                "Produit_Appel": selected["Produit_Candidat"], "Ref_Appel": selected["Ref_Candidat"], "Produit_A_Liquider": selected["Produit_A_Liquider"], "Ref_A_Liquider": selected["Ref_A_Liquider"],
                "Stock_A_Vider": selected["Stock_A_Vider"], "Remise_Suggérée": selected["Remise_Suggérée"], "Gain_Tresorerie_Estime": selected["Gain_Tresorerie_Estime_Fallback"],
                "Strategie": f"IA + {selected['Strategie_Base']}", "Justification": selected.get("Justification_Base") or selected.get("Justification") or "Bundle IA généré depuis la shortlist.",
                "IA_Utilisee": 1, "Modele_IA": ai_result.get("_model_used"), "Score_IA": ai_result.get("score_ia"), "Raison_IA": ai_result.get("raison"), "Generated_At": _dt.now().strftime("%Y-%m-%d %H:%M:%S"),
            }
            return _upsert_bundle_cache_row(conn, final_row)

    return _upsert_bundle_cache_row(conn, fallback)

def _build_validation_prompt(boulet: dict, candidat_propose: dict, candidate_rows: list[dict]) -> str:
    shortlist = [
        {"Référence": r["Ref_Candidat"], "Nom": r["Produit_Candidat"], "Famille": r["Famille_Candidat"], "Signal": r["Signal_Candidat"], "Stock": r["Stock_Candidat"],
         "Ventes_365j": r["Unites_365j_Candidat"], "Compatibilite": r["Compatibilite"], "Score_Heuristique": r["Score_Heuristique"], "Score_Historique": r["Score_Historique"],
         "Score_Final": r["Score_Final"], "Frequence_Historique": r["Frequence_Historique"], "Confiance_Historique": r["Confiance_Historique"], "Lift_Historique": r["Lift_Historique"],
         "Justification_Metier": r["Justification_Base"]} for r in candidate_rows
    ]
    return f"""
Tu es un expert avant-vente B2B en vidéosurveillance, réseau et contrôle d'accès pour un distributeur au Maroc.
MISSION : Choisir le meilleur produit complémentaire pour aider à écouler le produit ci-dessous.
IMPORTANT :
- Donne une raison claire, précise et juste en 2 à 4 phrases maximum.
- Ne répète pas seulement "compatible" ou "incompatible".
- Si "compatible" est false, tu DOIS fournir une "reference_alternative" choisie EXACTEMENT parmi les attributs "Référence" de la shortlist fournie. Si aucune référence de la shortlist ne convient, mets null. N'INVENTE JAMAIS DE RÉFÉRENCE.

Produit à écouler : {json.dumps(boulet, ensure_ascii=False, indent=2)}
Bundle heuristique actuel : {json.dumps(candidat_propose, ensure_ascii=False, indent=2)}
Shortlist disponible : {json.dumps(shortlist, ensure_ascii=False, indent=2)}

Réponds UNIQUEMENT en JSON valide (sans markdown, sans backticks) :
{{
  "compatible": true, "score_ia": 8.5, "raison": "Raison claire, précise et juste en 2 à 4 phrases maximum.", "reference_alternative": null
}}
"""

def _call_groq_raw(prompt: str, config: dict | None = None) -> dict[str, Any] | None:
    api_key = _get_ai_api_key()
    if not api_key: return None
    last_error: Exception | None = None
    for model_name in _ai_model_candidates(config):
        print(f"⏳ IA en cours de validation avec le modèle : {model_name}...")
        payload = {
            "model": model_name, "temperature": 0.1, "max_tokens": 250, "response_format": {"type": "json_object"},
            "messages": [{"role": "system", "content": "Tu dois renvoyer uniquement du JSON valide."}, {"role": "user", "content": prompt}],
        }
        req = _urlrequest.Request(_GROQ_URL, data=json.dumps(payload).encode("utf-8"), headers=_groq_headers(api_key), method="POST")
        try:
            with _urlrequest.urlopen(req, timeout=45) as response: raw = response.read().decode("utf-8")
            data = json.loads(raw)
            content = data["choices"][0]["message"]["content"]
            parsed = json.loads(_strip_json_fences(content))
            parsed["_model_used"] = model_name
            print("✅ Validation IA terminée avec succès !")
            return parsed
        except _urlerror.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="replace") if hasattr(exc, "read") else str(exc)
            print(f"❌ ERREUR HTTP IA ({model_name}) : {exc.code} - {body}")
            retry_after = _extract_retry_after(body)
            last_error = exc
            if exc.code == 429 or "rate limit" in body.lower() or "quota" in body.lower():
                raise BundleAIQuotaExceeded(body, retry_after_seconds=retry_after) from exc
            continue
        except Exception as exc:
            print(f"❌ ERREUR TECHNIQUE IA ({model_name}) : {exc}")
            last_error = exc
            continue
    return None

def _normalize_score_ia(score: Any, fallback_score: float) -> float:
    score_val = _safe_float(score, 0.0)
    if score_val <= 0: score_val = fallback_score
    return round(max(1.0, min(10.0, score_val)), 1)

def _deterministic_score(candidate_row: dict[str, Any]) -> float:
    compat = _safe_float(candidate_row.get("Compatibilite"), 0.0)
    final = max(_safe_float(candidate_row.get("Score_Final"), 0.0), _safe_float(candidate_row.get("Score_Heuristique"), 0.0), _safe_float(candidate_row.get("Score_Historique"), 0.0))
    score = 4.0 + compat * 4.5 + min(final, 1.0) * 1.5
    return round(max(1.0, min(10.0, score)), 1)

def validate_bundle_fallback(conn: sqlite3.Connection, ref_a_liquider: str, config: dict | None = None, force_refresh: bool = False) -> dict[str, Any] | None:
    config = config or {}
    _ensure_bundle_cache_table(conn)
    ref_a_liquider = ref_a_liquider.upper()

    # CORRECTION : On s'assure que le cache n'est utilisé QUE si l'IA a vraiment fonctionné
    if not force_refresh:
        cached = _db_rows(conn, "SELECT * FROM bundles_ia_cache WHERE Ref_A_Liquider = ?", (ref_a_liquider,))
        if cached and str(cached[0].get("IA_Utilisee", "0")).strip() in {"1", "True", "true"}: 
            return cached[0]

    fallback_rows = _db_rows(conn, "SELECT * FROM bundles_fallback WHERE Ref_A_Liquider = ?", (ref_a_liquider,))
    if not fallback_rows: return None
    fallback = fallback_rows[0]

    candidate_rows = _db_rows(conn, "SELECT * FROM bundle_candidates WHERE Ref_A_Liquider = ? ORDER BY Candidate_Rank ASC, Score_Final DESC", (ref_a_liquider,))
    if not candidate_rows: return None

    top = candidate_rows[0]
    boulet = {
        "Référence": top["Ref_A_Liquider"], "Nom": top["Produit_A_Liquider"], "Catégorie": top["Categorie_A_Liquider"], "Famille": top["Famille_A_Liquider"],
        "Signal": top["Signal_A_Liquider"], "Stock_Total": top["Stock_A_Vider"], "Jours_Depuis_Vente": top["Jours_Depuis_Vente"], "Valeur_Stock": top.get("Valeur_Stock_A_Vider"),
    }

    # On n'envoie que les 3 meilleurs candidats pour économiser le quota Groq
    shortlist_size = int(config.get("bundle_ai_shortlist_size", 3))
    shortlist = candidate_rows[: max(shortlist_size, 3)]
    candidat_propose = {"Référence": fallback["Ref_Appel"], "Nom": fallback["Produit_Appel"], "Strategie_Heuristique": fallback["Strategie"], "Justification_Heuristique": fallback["Justification"]}

    try:
        ai_result = _call_groq_raw(_build_validation_prompt(boulet, candidat_propose, shortlist), config)
    except BundleAIQuotaExceeded:
        raise

    if not ai_result:
        fallback_row = {
            "Produit_Appel": fallback["Produit_Appel"], "Ref_Appel": fallback["Ref_Appel"], "Produit_A_Liquider": fallback["Produit_A_Liquider"], "Ref_A_Liquider": fallback["Ref_A_Liquider"],
            "Stock_A_Vider": fallback["Stock_A_Vider"], "Remise_Suggérée": fallback["Remise_Suggérée"], "Gain_Tresorerie_Estime": fallback["Gain_Tresorerie_Estime"],
            "Strategie": "Validation marché indisponible", "Justification": fallback["Justification"], "IA_Utilisee": 0, "Modele_IA": None, "Score_IA": None,
            "Raison_IA": "Validation IA indisponible. Bundle heuristique conservé temporairement.", "Generated_At": _dt.now().strftime("%Y-%m-%d %H:%M:%S"),
        }
        return _upsert_bundle_cache_row(conn, fallback_row)

    compatible = bool(ai_result.get("compatible", True))
    reason = str(ai_result.get("raison") or "").strip() or "Décision IA marché sans justification détaillée."
    model_used = ai_result.get("_model_used")
    score_ia = _normalize_score_ia(ai_result.get("score_ia"), _deterministic_score(top))
    selected = None
    ref_alt = _safe_upper(ai_result.get("reference_alternative"))
    if (not compatible) and ref_alt:
        selected = next((r for r in shortlist if _safe_upper(r.get("Ref_Candidat")) == ref_alt), None)

    if selected is None:
        final_row = {
            "Produit_Appel": fallback["Produit_Appel"], "Ref_Appel": fallback["Ref_Appel"], "Produit_A_Liquider": fallback["Produit_A_Liquider"], "Ref_A_Liquider": fallback["Ref_A_Liquider"],
            "Stock_A_Vider": fallback["Stock_A_Vider"], "Remise_Suggérée": fallback["Remise_Suggérée"], "Gain_Tresorerie_Estime": fallback["Gain_Tresorerie_Estime"],
            "Strategie": f"Validation IA marché + {fallback['Strategie']}", "Justification": fallback["Justification"], "IA_Utilisee": 1, "Modele_IA": model_used,
            "Score_IA": score_ia, "Raison_IA": reason, "Generated_At": _dt.now().strftime("%Y-%m-%d %H:%M:%S"),
        }
        return _upsert_bundle_cache_row(conn, final_row)

    final_row = {
        "Produit_Appel": selected["Produit_Candidat"], "Ref_Appel": selected["Ref_Candidat"], "Produit_A_Liquider": selected["Produit_A_Liquider"], "Ref_A_Liquider": selected["Ref_A_Liquider"],
        "Stock_A_Vider": selected["Stock_A_Vider"], "Remise_Suggérée": selected["Remise_Suggérée"], "Gain_Tresorerie_Estime": selected["Gain_Tresorerie_Estime_Fallback"],
        "Strategie": "IA Marché Correction", "Justification": selected.get("Justification_Base") or fallback.get("Justification") or "Correction IA basée sur les signaux marché.",
        "IA_Utilisee": 1, "Modele_IA": model_used, "Score_IA": _normalize_score_ia(ai_result.get("score_ia"), _deterministic_score(selected)), "Raison_IA": reason, "Generated_At": _dt.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
    return _upsert_bundle_cache_row(conn, final_row)

def validate_all_fallback_bundles(conn: sqlite3.Connection, config: dict | None = None, limit: int = 5, force_refresh: bool = False) -> dict[str, Any]:
    config = config or {}
    # On limite à 5 produits maximum par clic pour ne pas faire planter le navigateur
    rows = _db_rows(conn, f"SELECT Ref_A_Liquider, Gain_Tresorerie_Estime FROM bundles_fallback ORDER BY Gain_Tresorerie_Estime DESC LIMIT {int(limit)}")
    validated_ok, corrected = [], []
    quota_exhausted, retry_after_seconds = False, None

    print(f"\n🚀 Démarrage de la validation IA pour {len(rows)} produits...")

    for row in rows:
        try:
            result = validate_bundle_fallback(conn, row["Ref_A_Liquider"], config=config, force_refresh=force_refresh)
            if result:
                if str(result.get("IA_Utilisee", "0")).strip() in {"1", "True", "true"}:
                    if "Correction" in str(result.get("Strategie", "")): 
                        corrected.append(result)
                    else: 
                        validated_ok.append(result)
            
            # Le secret est ici : On force le script à patienter 6 secondes
            print("⏳ Pause de 6 secondes pour respecter le quota gratuit de Groq...")
            time.sleep(6)
            
        except BundleAIQuotaExceeded as exc:
            print(f"⚠️ Quota IA atteint (Erreur 429). Arrêt prématuré du traitement.")
            quota_exhausted = True
            retry_after_seconds = exc.retry_after_seconds
            break

    bundles = validated_ok + corrected
    return {"validated_total": len(bundles), "validated_ok": len(validated_ok), "corrected_by_ia": len(corrected), "quota_exhausted": quota_exhausted, "retry_after_seconds": retry_after_seconds, "bundles": bundles}