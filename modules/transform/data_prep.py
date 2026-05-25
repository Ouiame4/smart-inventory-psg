# modules/transform/data_prep.py
from __future__ import annotations

import re
import unicodedata

import pandas as pd
from .utils import (
    _normalize_reference_text,
    _build_reference_alias_map,
    _canonicalize_reference,
    _pick_preferred_text,
    _pick_last_valid_numeric,
)


def _normalize_for_category(value) -> str:
    """Normalisation légère pour matcher les familles produit sans dépendre des accents."""
    if pd.isna(value):
        return ""
    text = str(value).upper().strip()
    text = unicodedata.normalize("NFKD", text)
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    text = text.replace("_", " ").replace("-", " ").replace("/", " ")
    return re.sub(r"\s+", " ", text)


# Règles métier haute confiance pour corriger les catégories ERP manifestement fausses.
# Exemple corrigé : EAP100-BRIDGE-KIT / TPLINK OMADA CPE 5GHZ... ne doit pas rester en "Caméras".
_CATEGORY_RULES: list[tuple[str, list[str]]] = [
    (
        "Enregistreurs",
        [
            r"\bDVR\b", r"\bXVR\b", r"\bNVR\b", r"ENREGISTREUR", r"VIDEO RECORDER",
            r"\bDS 76", r"\bDS 77", r"\bDH XVR", r"\bNVR\d*", r"\bDVR\d*",
        ],
    ),
    (
        "Caméras",
        [
            r"CAMERA", r"CAMERAS", r"CAM\b", r"DOME", r"BULLET", r"PTZ", r"FISHEYE", r"COLORVU",
            r"\bDS 2CE", r"\bDS 2CD", r"\bDS 2DE", r"\bDH HAC", r"\bDH IPC", r"\bIPC\b",
            r"HAC HDW", r"HAC HFW", r"ANALOG", r"HDCVI", r"\bTVI\b", r"\bCVI\b",
        ],
    ),
    (
        "Câblage",
        [
            r"\bCAT\s*5", r"\bCAT\s*6", r"\bCAT\s*7", r"\bRJ\s*45", r"\bPLUG\s*CAT",
            r"\bRG\s*59", r"\bCOAX", r"\bBNC\b", r"\bUTP\b", r"\bFTP\b", r"CABLE", r"CABLAGE",
            r"\bHDMI\b", r"\bVGA\b", r"\bUSB\b", r"CORDON",
        ],
    ),
    (
        "Réseaux",
        [
            r"\bEAP\b", r"\bEAP\d+", r"\bCPE\b", r"OMADA", r"TP\s*LINK", r"TPLINK", r"ARCHER",
            r"ROUTER", r"ROUTEUR", r"SWITCH", r"\bPOE\b", r"ACCESS\s*POINT", r"POINT\s*D\s*ACCES",
            r"\bAP\b", r"WI\s*FI", r"WIFI", r"BRIDGE", r"PONT\s*WIFI", r"MESH", r"DECO",
            r"\bRG\s*RAP", r"\bRAP\b", r"EW300", r"INJECTEUR", r"RESEAU", r"NETWORK",
        ],
    ),
    (
        "Stockage",
        [r"DISQUE", r"\bHDD\b", r"\bSSD\b", r"MEMOIRE", r"MEMORY", r"CARTE\s*SD", r"\bSD\s*CARD"],
    ),
    (
        "Alimentation",
        [r"\b12\s*V\b", r"ADAPTATEUR", r"ADAPTER", r"ALIMENTATION", r"\bPOWER\b", r"BLOC", r"TRANSFO", r"UPS", r"BATTERIE"],
    ),
    (
        "Supports & accessoires",
        [r"SUPPORT", r"BRACKET", r"BOITE", r"BOX", r"MURAL", r"JUNCTION", r"BASE", r"FIXATION"],
    ),
    (
        "Contrôle d'accès",
        [r"CONTROLE\s*D\s*ACCES", r"CONTROL\s*ACCESS", r"ACCESS\s*CONTROL", r"LECTEUR", r"BADGE", r"SERRURE", r"LOCK", r"INTERPHONE", r"VIDEOPHONE", r"DOORBELL"],
    ),
]


def _infer_business_category(reference: str, name: str, current_category: str = "") -> str | None:
    payload = " ".join(
        [
            _normalize_for_category(reference),
            _normalize_for_category(name),
            _normalize_for_category(current_category),
        ]
    )
    if not payload.strip():
        return None

    for category, patterns in _CATEGORY_RULES:
        if any(re.search(pattern, payload, flags=re.IGNORECASE) for pattern in patterns):
            return category
    return None


def _apply_category_corrections(catalog: pd.DataFrame, config: dict | None = None) -> pd.DataFrame:
    """
    Corrige les catégories ERP incohérentes à partir de la référence et du nom produit.

    Pourquoi : certaines fiches ERP peuvent porter une catégorie incorrecte. Si on garde cette
    catégorie, l'interface, le ML et les analyses par famille deviennent trompeurs.
    """
    config = config or {}
    if not bool(config.get("category_auto_correction_enabled", True)) or catalog.empty:
        return catalog

    out = catalog.copy()
    out["Catégorie_ERP"] = out.get("Catégorie", pd.Series("", index=out.index)).fillna("").astype(str)

    manual_overrides = {
        _normalize_reference_text(ref): str(category).strip()
        for ref, category in (config.get("category_overrides", {}) or {}).items()
        if str(ref).strip() and str(category).strip()
    }

    def correct(row: pd.Series) -> str:
        ref = _normalize_reference_text(row.get("Référence", ""))
        current = str(row.get("Catégorie_ERP", "") or "").strip()
        if ref in manual_overrides:
            return manual_overrides[ref]

        inferred = _infer_business_category(row.get("Référence", ""), row.get("Nom", ""), current)
        if inferred:
            return inferred
        return current or "Autres"

    out["Catégorie"] = out.apply(correct, axis=1)
    out["Categorie_Correction_Appliquee"] = out["Catégorie"].fillna("").astype(str) != out["Catégorie_ERP"].fillna("").astype(str)
    corrected_count = int(out["Categorie_Correction_Appliquee"].sum())
    if corrected_count:
        print(f"[TRANSFORM – Étape 2B] Catégories corrigées automatiquement: {corrected_count}")
    return out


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


def build_catalog(df: pd.DataFrame, config: dict | None = None) -> pd.DataFrame:
    print("[TRANSFORM – Étape 2] Calcul du Stock Global PSG...")
    catalog = (
        df.groupby("Référence", as_index=False)
        .agg(Nom=("Nom", _pick_preferred_text), Catégorie=("Catégorie", _pick_preferred_text), Coût=("Coût", _pick_last_valid_numeric))
    )

    catalog = _apply_category_corrections(catalog, config)

    df_sorted = df.sort_values(["Référence", "Date"] if "Date" in df.columns else ["Référence"])
    stock_wh = df_sorted[df_sorted["Dépôt"] == "WAREHOUSE"].groupby("Référence")["Stock"].last()
    stock_mb = df_sorted[df_sorted["Dépôt"] == "MBTEK"].groupby("Référence")["Stock"].last()

    catalog = catalog.merge(stock_wh.rename("Stock_WH"), on="Référence", how="left")
    catalog = catalog.merge(stock_mb.rename("Stock_MB"), on="Référence", how="left")
    catalog["Stock_Total"] = catalog["Stock_WH"].fillna(0) + catalog["Stock_MB"].fillna(0)
    return catalog
