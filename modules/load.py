from __future__ import annotations

"""modules/load.py — export Excel Smart Inventory PSG."""

import os
from datetime import datetime
from typing import List, Sequence, Tuple

import pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter


def _fill(hex_color: str) -> PatternFill:
    return PatternFill(fill_type="solid", fgColor=hex_color)


def _border(style: str = "thin", color: str = "D0D0D0") -> Border:
    side = Side(style=style, color=color)
    return Border(left=side, right=side, top=side, bottom=side)


def _font(bold: bool = False, color: str = "1A1A2E", size: int = 9, name: str = "Arial") -> Font:
    return Font(name=name, bold=bold, color=color, size=size)


def _align(horizontal: str = "left", vertical: str = "center", wrap: bool = True) -> Alignment:
    return Alignment(horizontal=horizontal, vertical=vertical, wrap_text=wrap)


BORDER_THIN = _border("thin", "D0D0D0")
TITLE_FILL = _fill("1A1A2E")
HEADER_FILL = _fill("444466")
SUMMARY_FILL = _fill("E9EEF7")
CLASS_COLORS = {
    "🔥 Best Seller": "FFF3CD",
    "✅ Normal": "D4EDDA",
    "🐢 Slow Moving": "FFE5CC",
    "💤 Dormant": "F8D7DA",
}
FLAG_TRUE_FILL = _fill("FDEDEC")
FLAG_FALSE_FILL = _fill("FFFFFF")

COLS_ANALYSE = [
    ("Référence", 18, "Réf.", None),
    ("Nom", 38, "Désignation", None),
    ("Catégorie", 18, "Catégorie", None),
    ("Classe", 16, "Classe Pareto", None),
    ("Stock_Total", 12, "Stock Global", "0"),
    ("Unites_365j", 12, "Ventes 365j", "0"),
    ("Vitesse_Vente_Jour", 14, "Vitesse/Jour", "0.00"),
    ("Jours_Depuis_Vente", 14, "Jours Inactif", "0"),
    ("Jours_Couverture", 15, "Couverture (J)", "0"),
    ("Date_Commande_Ideale", 16, "Date Cmd Idéale", None),
    ("Statut_Commande", 22, "Statut Commande", None),
    ("Commande_Aujourdhui", 16, "Commande Aujourd'hui", None),
    
    # --- LES NOUVELLES COLONNES FINANCIÈRES SONT ICI ---
    ("Prix_Achat_Moyen", 14, "Coût Achat Moyen", "#,##0.00"),
    ("Prix_Achat_Dernier", 14, "Dernier Coût", "#,##0.00"),
    ("Variation_Prix_Achat_Pct", 14, "Var Achat %", "0.0%"),
    ("Tendance_Prix", 14, "Tendance Achat", None),
    ("Inflation_En_Hausse", 12, "Inflation ↑", None),
    ("Prix_Vente_Base", 16, "Prix Vente Normal", "#,##0.00"), # <-- Nouveau
    ("Remise_Suggérée", 12, "Remise", None),
    ("Remise_Suggérée_Pct", 12, "Remise %", "0.0%"),
    ("Prix_Vente_Suggere", 16, "Prix Vente Suggéré", "#,##0.00"),
    ("Marge_Suggeree_Pct", 14, "Marge Suggérée %", "0.0%"),
    ("Gain_Tresorerie_Estime", 18, "Gain Trésorerie Estimé", "#,##0.00"),
    
    # --- LES ALERTES ---
    ("Alerte_Rupture", 12, "Alerte Rupture", None),
    ("Alerte_Critique_BestSeller", 14, "Critique Best", None),
    ("Ne_Pas_Vendre_Seul", 14, "Ne pas vendre seul", None),
    ("Raison_Ne_Pas_Vendre_Seul", 24, "Motif Kitting", None),
]

COLS_FLUX_EVOLUTION = [
    ("Mois", 15, "Mois", None),
    ("Classe", 20, "Classe Pareto", None),
    ("Type de Flux", 22, "Type de Flux", None),
    ("Volume", 18, "Volume", "#,##0"),
]

COLS_PAIRES = [
    ("Référence A", 18, "Réf. A", None),
    ("Nom A", 30, "Produit A", None),
    ("Référence B", 18, "Réf. B", None),
    ("Nom B", 30, "Produit B", None),
    ("Fréquence", 12, "Fréquence", "0"),
    ("Support", 12, "Support", "0.0%"),
    ("Support A", 12, "Support A", "0.0%"),
    ("Support B", 12, "Support B", "0.0%"),
    ("Confiance A->B", 14, "Confiance A→B", "0.0%"),
    ("Confiance B->A", 14, "Confiance B→A", "0.0%"),
    ("Lift", 10, "Lift", "0.00"),
]

COLS_BUNDLE_CANDIDATES = [
    ("Ref_A_Liquider", 18, "Réf. à Liquider", None),
    ("Produit_A_Liquider", 30, "Produit à Déstocker", None),
    ("Ref_Candidat", 18, "Réf. Candidate", None),
    ("Produit_Candidat", 30, "Produit Candidat", None),
    ("Candidate_Rank", 10, "Rang", "0"),
    ("Strategie_Base", 20, "Stratégie Base", None),
    ("Famille_A_Liquider", 16, "Famille Boulet", None),
    ("Signal_A_Liquider", 10, "Signal Boulet", None),
    ("Famille_Candidat", 16, "Famille Cand.", None),
    ("Signal_Candidat", 10, "Signal Cand.", None),
    ("Compatibilite", 12, "Compatibilité", "0.000"),
    ("Score_Historique", 12, "Score Hist.", "0.000"),
    ("Score_Heuristique", 12, "Score Heur.", "0.000"),
    ("Score_Final", 12, "Score Final", "0.000"),
    ("Frequence_Historique", 10, "Freq Hist.", "0"),
    ("Confiance_Historique", 12, "Conf Hist.", "0.0%"),
    ("Lift_Historique", 10, "Lift Hist.", "0.00"),
    ("Remise_Suggérée", 12, "Remise", None),
    ("Gain_Tresorerie_Estime_Fallback", 18, "Cash estimé", "#,##0.00"),
    ("Justification_Base", 50, "Justification Base", None),
]

COLS_BUNDLES = [
    ("Ref_Appel", 18, "Réf. Appel", None),
    ("Produit_Appel", 30, "Produit Star", None),
    ("Ref_A_Liquider", 18, "Réf. à Liquider", None),
    ("Produit_A_Liquider", 34, "Produit à Déstocker", None),
    ("Strategie", 22, "Méthode", None),
    ("IA_Utilisee", 12, "IA utilisée", None),
    ("Modele_IA", 18, "Modèle IA", None),
    ("Score_IA", 10, "Score IA", "0.0"),
    ("Raison_IA", 28, "Raison IA", None),
    ("Justification", 55, "Justification", None),
    ("Stock_A_Vider", 12, "Stock", "0"),
    ("Remise_Suggérée", 12, "Remise", None),
    ("Gain_Tresorerie_Estime", 18, "Cash Récupéré", "#,##0.00"),
]

_FLAG_COLS = {"Alerte_Rupture", "Alerte_Critique_BestSeller", "Ne_Pas_Vendre_Seul", "Inflation_En_Hausse", "Commande_Aujourdhui", "IA_Utilisee"}
_CENTER_COLS = {"Classe", "Référence", *_FLAG_COLS}


def _ensure_parent_dir(path: str) -> None:
    parent = os.path.dirname(path)
    if parent:
        os.makedirs(parent, exist_ok=True)


def _sheet_columns(df: pd.DataFrame | None, configured_columns: Sequence[Tuple[str, int, str, str | None]]) -> List[Tuple[str, int, str, str | None]]:
    if df is None:
        return list(configured_columns)
    available = set(df.columns)
    return [col for col in configured_columns if col[0] in available]


def _excel_value(value):
    if pd.isna(value):
        return ""
    if isinstance(value, (pd.Timestamp, datetime)):
        return value.to_pydatetime()
    if isinstance(value, bool):
        return "Oui" if value else "Non"
    return value


def _is_true_like(value) -> bool:
    if isinstance(value, bool):
        return value
    if pd.isna(value):
        return False
    return str(value).strip().lower() in {"1", "true", "vrai", "oui", "yes"}


def _autofit_row_fill(row_data: pd.Series) -> PatternFill:
    if _is_true_like(row_data.get("Alerte_Critique_BestSeller", False)):
        return _fill("FADBD8")
    if _is_true_like(row_data.get("Commande_Aujourdhui", False)):
        return _fill("FFF4CC")
    if _is_true_like(row_data.get("Alerte_Rupture", False)):
        return _fill("FCF3CF")
    if _is_true_like(row_data.get("Ne_Pas_Vendre_Seul", False)):
        return _fill("E8F8F5")
    return _fill(CLASS_COLORS.get(row_data.get("Classe", ""), "FFFFFF"))


def _write_title(ws, title: str, col_count: int) -> None:
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=max(1, col_count))
    cell = ws.cell(row=1, column=1, value=title)
    cell.font = _font(bold=True, size=11, color="FFFFFF")
    cell.fill = TITLE_FILL
    cell.border = BORDER_THIN
    cell.alignment = _align(horizontal="center")


def _build_sheet(ws, df: pd.DataFrame | None, columns: Sequence[Tuple[str, int, str, str | None]], title: str) -> None:
    visible_columns = _sheet_columns(df, columns)
    _write_title(ws, title, len(visible_columns) if visible_columns else 1)
    if df is None or df.empty:
        ws.cell(row=3, column=1, value="Aucune donnée disponible").font = _font(bold=True)
        return
    for col_idx, (col_id, width, label, _) in enumerate(visible_columns, start=1):
        ws.column_dimensions[get_column_letter(col_idx)].width = width
        cell = ws.cell(row=2, column=col_idx, value=label)
        cell.font = _font(bold=True, color="FFFFFF")
        cell.fill = HEADER_FILL
        cell.border = BORDER_THIN
        cell.alignment = _align(horizontal="center")
    for row_idx, (_, row_data) in enumerate(df.iterrows(), start=3):
        row_fill = _autofit_row_fill(row_data)
        for col_idx, (col_id, _, _, fmt) in enumerate(visible_columns, start=1):
            cell = ws.cell(row=row_idx, column=col_idx, value=_excel_value(row_data.get(col_id, "")))
            cell.fill = row_fill
            cell.border = BORDER_THIN
            cell.font = _font(size=9)
            cell.alignment = _align(horizontal="center" if (fmt or col_id in _CENTER_COLS) else "left")
            if fmt:
                cell.number_format = fmt
            if col_id in _FLAG_COLS:
                cell.fill = FLAG_TRUE_FILL if _is_true_like(row_data.get(col_id, False)) else FLAG_FALSE_FILL
    ws.auto_filter.ref = f"A2:{get_column_letter(len(visible_columns))}{max(2, len(df) + 2)}"
    ws.freeze_panes = "A3"


def _build_summary_sheet(ws, results: dict, config: dict) -> None:
    df_analyse = results.get("df_analyse", pd.DataFrame())
    df_bundles = results.get("df_bundles", pd.DataFrame())
    meta = results.get("meta", {}) or {}
    cash_potential = float(pd.to_numeric(df_bundles.get("Gain_Tresorerie_Estime", pd.Series(dtype=float)), errors="coerce").fillna(0).sum()) if not df_bundles.empty else 0.0
    achats_today = int(pd.to_numeric(df_analyse.get("Commande_Aujourdhui", pd.Series(dtype=float)), errors="coerce").fillna(0).astype(bool).sum()) if not df_analyse.empty else 0
    bundles_ia_count = int(pd.to_numeric(results.get("df_bundles_ia_cache", pd.DataFrame()).get("IA_Utilisee", pd.Series(dtype=float)), errors="coerce").fillna(0).astype(bool).sum()) if not results.get("df_bundles_ia_cache", pd.DataFrame()).empty else 0
    summary_rows = [
        ("Date génération", datetime.now().strftime("%Y-%m-%d %H:%M:%S")),
        ("Date réelle d'analyse", meta.get("analysis_date", "-")),
        ("Dernier mouvement CSV", meta.get("data_max_date", "-")),
        ("Total références", len(df_analyse)),
        ("Best Sellers", len(results.get("df_best_sellers", pd.DataFrame()))),
        ("Normaux", len(results.get("df_normaux", pd.DataFrame()))),
        ("Slow Moving", len(results.get("df_slow", pd.DataFrame()))),
        ("Dormants", len(results.get("df_dormants", pd.DataFrame()))),
        ("Alertes rupture", len(results.get("df_alertes_rupture", pd.DataFrame()))),
        ("Alertes critiques Best Seller", len(results.get("df_alertes_critiques_best_sellers", pd.DataFrame()))),
        ("Achats à déclencher aujourd'hui", achats_today),
        ("Produits à ne pas vendre seuls", len(results.get("df_ne_pas_vendre_seul", pd.DataFrame()))),
        ("Paires fréquentes", len(results.get("df_paires", pd.DataFrame()))),
        ("Bundles fallback ETL", len(results.get("df_bundles_fallback", pd.DataFrame()))),
        ("Candidats bundles à valider", len(results.get("df_bundle_candidates", pd.DataFrame()))),
        ("Bundles validés par IA en cache", bundles_ia_count),
        ("IA externalisée hors ETL", "Oui" if meta.get("bundle_ai_externalized", False) else "Non"),
        ("Potentiel cash recovery", cash_potential),
        ("Seuil couverture critique (jours)", config.get("critical_coverage_days", 30)),
        ("Lead time achat (jours)", config.get("procurement_lead_days", 30)),
    ]
    _write_title(ws, "Synthèse Smart Inventory", 2)
    ws.column_dimensions["A"].width = 36
    ws.column_dimensions["B"].width = 26
    for idx, (label, value) in enumerate(summary_rows, start=2):
        left = ws.cell(row=idx, column=1, value=label)
        left.font = _font(bold=True)
        left.fill = SUMMARY_FILL
        left.border = BORDER_THIN
        left.alignment = _align()
        right = ws.cell(row=idx, column=2, value=value)
        right.font = _font()
        right.border = BORDER_THIN
        right.alignment = _align(horizontal="center")
        if isinstance(value, (int, float)) and label == "Potentiel cash recovery":
            right.number_format = "#,##0.00"
    ws.freeze_panes = "A2"


def load_to_excel(results: dict, config: dict) -> str:
    print("\n[LOAD] Génération du rapport Excel stratégique...")
    output_path = config.get("output_excel", "Smart_Inventory_Report.xlsx")
    _ensure_parent_dir(output_path)
    wb = Workbook()
    ws_summary = wb.active
    ws_summary.title = "Synthèse"
    _build_summary_sheet(ws_summary, results, config)

    sheet_specs = [
        ("Analyse Produits", results.get("df_analyse"), COLS_ANALYSE, "Inventaire consolidé + alertes + remises"),
        ("Évolution Flux", results.get("df_evolution_flux"), COLS_FLUX_EVOLUTION, "Entrées et Sorties mensuelles"),
        ("🔥 Best Sellers", results.get("df_best_sellers"), COLS_ANALYSE, "Top 80% du volume"),
        ("✅ Normaux", results.get("df_normaux"), COLS_ANALYSE, "Rotation 80-95%"),
        ("🐢 Slow Moving", results.get("df_slow"), COLS_ANALYSE, "Produits à faible rotation"),
        ("💤 Dormants", results.get("df_dormants"), COLS_ANALYSE, "Aucune vente sur 365 jours"),
        ("⚠️ Alertes Rupture", results.get("df_alertes_rupture"), COLS_ANALYSE, "Produits en rupture ou couverture <= seuil"),
        ("🚨 Best Critiques", results.get("df_alertes_critiques_best_sellers"), COLS_ANALYSE, "Best Sellers en tension critique"),
        ("🚫 Ne Pas Vendre Seul", results.get("df_ne_pas_vendre_seul"), COLS_ANALYSE, "Produits à vendre en bundle / kit"),
        ("Paires fréquentes", results.get("df_paires"), COLS_PAIRES, "Market Basket Analysis"),
        ("Candidats Bundles IA", results.get("df_bundle_candidates"), COLS_BUNDLE_CANDIDATES, "Shortlist heuristique à valider par Llama"),
        ("Bundles Fallback", results.get("df_bundles_fallback"), COLS_BUNDLES, "Fallback métier calculé par ETL"),
        ("Bundles IA Cache", results.get("df_bundles_ia_cache"), COLS_BUNDLES, "Bundles heuristiques validés / corrigés par Llama"),
    ]

    for title, df, columns, desc in sheet_specs:
        ws = wb.create_sheet(title)
        if df is not None and not df.empty:
            if title in {"⚠️ Alertes Rupture", "🚨 Best Critiques"} and "Commande_Aujourdhui" in df.columns:
                df = df.sort_values(["Commande_Aujourdhui", "Alerte_Critique_BestSeller", "Jours_Couverture"], ascending=[False, False, True])
            elif title == "🚫 Ne Pas Vendre Seul" and "Prix_Reference" in df.columns:
                df = df.sort_values(["Ne_Pas_Vendre_Seul", "Prix_Reference"], ascending=[False, True])
            elif title in {"Bundles Fallback", "Bundles IA Cache"} and "Gain_Tresorerie_Estime" in df.columns:
                sort_cols = [col for col in ["IA_Utilisee", "Gain_Tresorerie_Estime"] if col in df.columns]
                ascending = [False] * len(sort_cols)
                df = df.sort_values(sort_cols, ascending=ascending)
            elif title == "Candidats Bundles IA" and "Score_Final" in df.columns:
                df = df.sort_values(["Score_Final", "Candidate_Rank"], ascending=[False, True])
        _build_sheet(ws, df, columns, f"{title} : {desc}")

    wb.save(output_path)
    print(f"  → Rapport généré : {os.path.basename(output_path)}")
    return output_path