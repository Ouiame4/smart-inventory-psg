# modules/transform/utils.py
from __future__ import annotations

import os
import re
import pandas as pd
import numpy as np
from typing import Any

# Imports depuis constants
from .constants import (
    TRUE_DUPLICATE_REFERENCE_ALIASES,
    BASKET_ID_COLUMNS,
    DEFAULT_BUNDLE_AI_MODEL,
    _DEFAULT_AI_MODELS
)

def _normalize_reference_text(value) -> str:
    if pd.isna(value):
        return ""
    ref = str(value).upper().strip().replace("_", " ").replace(",", ".")
    return re.sub(r"\s+", " ", ref)

def _normalize_text(value) -> str:
    if pd.isna(value):
        return ""
    return re.sub(r"\s+", " ", str(value).upper().strip())

def _build_reference_alias_map(config: dict) -> dict:
    alias_map = {_normalize_reference_text(a): _normalize_reference_text(c) for a, c in TRUE_DUPLICATE_REFERENCE_ALIASES.items()}
    for alias, canonical in (config.get("reference_aliases", {}) or {}).items():
        alias_map[_normalize_reference_text(alias)] = _normalize_reference_text(canonical)
    return alias_map

def _canonicalize_reference(value, alias_map: dict) -> str:
    return alias_map.get(_normalize_reference_text(value), _normalize_reference_text(value))

def _pick_preferred_text(series: pd.Series) -> str:
    values = [str(v).strip() for v in series if pd.notna(v) and str(v).strip()]
    if not values:
        return ""
    counts = pd.Series(values).value_counts()
    top_frequency = counts.iloc[0]
    candidates = counts[counts == top_frequency].index.tolist()
    return max(candidates, key=len)

def _pick_last_valid_numeric(series: pd.Series, default=0):
    cleaned = pd.to_numeric(series, errors="coerce").dropna()
    if cleaned.empty:
        return default
    non_zero = cleaned[cleaned != 0]
    return non_zero.iloc[-1] if not non_zero.empty else cleaned.iloc[-1]

def _stock_value(row: pd.Series) -> float:
    cost = pd.to_numeric(row.get("Coût", 0), errors="coerce")
    stock = pd.to_numeric(row.get("Stock_Total", 0), errors="coerce")
    return float(0 if pd.isna(cost) else cost) * float(0 if pd.isna(stock) else stock)

def _format_bundle_reason(historical: dict | None, heuristic_reason: str, ai_reason: str | None = None) -> str:
    parts: list[str] = []
    if historical:
        parts.append("Historique fort: freq={freq}, conf={conf:.0%}, lift={lift:.2f}".format(freq=historical.get("Fréquence", 0), conf=historical.get("Confiance", 0), lift=historical.get("Lift", 0)))
    if heuristic_reason:
        parts.append(heuristic_reason)
    if ai_reason:
        parts.append(ai_reason)
    return " | ".join(parts)[:220]

def _resolve_analysis_date(config: dict) -> pd.Timestamp:
    as_of_date = (config or {}).get("as_of_date")
    return pd.Timestamp(as_of_date).normalize() if as_of_date else pd.Timestamp.now().normalize()

def _resolve_data_max_date(df_clean: pd.DataFrame, fallback: pd.Timestamp) -> pd.Timestamp:
    if df_clean.empty or "Date" not in df_clean.columns:
        return fallback
    dt = pd.to_datetime(df_clean["Date"], errors="coerce").max()
    return pd.Timestamp(dt).normalize() if not pd.isna(dt) else fallback

def _compute_date_commande_et_statut(stock_total: float, jours_couverture: float, analysis_date: pd.Timestamp, lead_time: int) -> tuple[str, str, bool]:
    stock_total = 0.0 if pd.isna(stock_total) else float(stock_total)
    jours_couverture = 9999.0 if pd.isna(jours_couverture) else float(jours_couverture)

    if jours_couverture >= 365 or jours_couverture >= 9999:
        return ("Pas d'achat requis", "Pas d'achat requis", False)
    if stock_total <= 0:
        return (analysis_date.strftime("%Y-%m-%d"), "Rupture - commander aujourd'hui", True)
    if jours_couverture <= lead_time:
        return (analysis_date.strftime("%Y-%m-%d"), "Commander aujourd'hui", True)
    jours_avant_commande = max(0, int(round(jours_couverture - lead_time)))
    date_cmd = analysis_date + pd.Timedelta(days=jours_avant_commande)
    return (date_cmd.strftime("%Y-%m-%d"), "Commande planifiée", False)

def _safe_float(value: Any, default: float = 0.0) -> float:
    try:
        if value is None:
            return default
        return float(value)
    except Exception:
        return default

def _safe_upper(value: Any) -> str:
    return str(value or "").strip().upper()

def _build_basket_id(df: pd.DataFrame) -> pd.Series:
    date_part = df["Date"].dt.strftime("%Y-%m-%d")
    partner_part = df["Partenaire"].astype(str).str.upper().str.strip()
    for col in BASKET_ID_COLUMNS:
        if col in df.columns:
            doc = df[col].astype(str).str.strip()
            valid = doc.replace({"": np.nan, "NAN": np.nan, "NONE": np.nan}).dropna()
            if not valid.empty and valid.nunique() > 1:
                return date_part + "_" + partner_part + "_" + doc.str.upper()
    return date_part + "_" + partner_part


def _ai_is_trueish(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if value is None:
        return False
    return str(value).strip().lower() in {"1", "true", "vrai", "oui", "yes"}

def _extract_retry_after(error_text: str) -> int | None:
    patterns = [
        r"retry in\s+([0-9]+)",
        r"retrydelay['\"]?\s*[:=]\s*['\"]?([0-9]+)s",
        r"retry[_ -]?after['\"]?\s*[:=]\s*['\"]?([0-9]+)",
    ]
    lowered = (error_text or "").lower()
    for pattern in patterns:
        m = re.search(pattern, lowered, flags=re.IGNORECASE)
        if m:
            try:
                return int(m.group(1))
            except Exception:
                return None
    return None

def _strip_json_fences(text: str) -> str:
    v = (text or "").strip()
    if v.startswith("```"):
        v = re.sub(r"^```(?:json)?\s*", "", v, flags=re.IGNORECASE)
        v = re.sub(r"\s*```$", "", v) 
    return v.strip()

def _ai_model_candidates(config: dict | None = None) -> list[str]:
    config = config or {}
    requested = str(config.get("bundle_ai_model", DEFAULT_BUNDLE_AI_MODEL) or DEFAULT_BUNDLE_AI_MODEL).strip()
    env_req = (
        str(os.getenv("PSG_LLAMA_MODEL", "")).strip()
        or str(os.getenv("PSG_GROQ_MODEL", "")).strip()
        or str(os.getenv("GROQ_MODEL", "")).strip()
    )
    out: list[str] = []
    for name in [env_req, requested]:
        if name and name.lower() != "auto":
            out.append(name)
    out.extend(_DEFAULT_AI_MODELS)
    seen: set[str] = set()
    ordered: list[str] = []
    for name in out:
        if name and name not in seen:
            seen.add(name)
            ordered.append(name)
    return ordered