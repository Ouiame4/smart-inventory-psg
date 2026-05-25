"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, BarChart3, Target, PackagePlus, RefreshCcw, Tag } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiGet, Produit, ProduitScoringResponse } from "@/lib/api";
import { asBool, cleanClasseLabel, fmtDate, fmtMad, fmtNumber, fmtProbability, riskColor } from "@/lib/format";

type CashKpis = { total_entrees: number; total_sorties: number; rotation: number; nb_mois: number };
type CashPoint = { mois: string; entrees: number; sorties: number };
type Mouvement = { Date: string; Quantité: number; Opération: string; Partenaire: string };
type ProduitDetailResponse = { produit: Produit; mouvements?: Mouvement[]; cash_cycle?: { series: CashPoint[]; kpis: CashKpis } };

function KpiTile({ title, value, subtitle, icon, accent }: { title: string; value: string; subtitle: string; icon: React.ReactNode; accent: string }) {
  return (
    <div className="group relative overflow-hidden co-card p-5">
      <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full blur-3xl" style={{ background: accent, opacity: 0.12 }} />
      <div className="mb-3 flex items-center gap-2"><span style={{ color: accent }}>{icon}</span><p className="co-section-label">{title}</p></div>
      <p className="text-2xl font-bold tracking-tight co-text-primary" style={{ fontFamily: "var(--font-mono)" }}>{value}</p>
      <p className="mt-1 text-xs co-text-dim">{subtitle}</p>
    </div>
  );
}

function SmartPriceTag({ produit }: { produit: Produit }) {
  if (!produit.Prix_Vente_Suggere || produit.Prix_Vente_Suggere <= 0) return null;
  const margePct = Math.round(Number(produit.Marge_Suggeree_Pct || 0) * 100);
  return (
    <div className="relative overflow-hidden rounded-2xl p-6" style={{ background: "linear-gradient(135deg, rgba(69,223,177,0.08) 0%, var(--surface-subtle) 100%)", border: "1px solid rgba(69,223,177,0.22)" }}>
      <div className="mb-4 flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl" style={{ background: "rgba(69,223,177,0.15)" }}>
          <Tag size={14} style={{ color: "#45DFB1" }} />
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: "rgba(69,223,177,0.7)" }}>Étiquette de prix suggérée</p>
      </div>
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div>
          <p className="co-section-label">Prix de vente recommandé</p>
          <p className="mt-1 text-4xl font-black tracking-tight" style={{ fontFamily: "var(--font-mono)", color: "#45DFB1" }}>{fmtMad(produit.Prix_Vente_Suggere)}</p>
        </div>
        <div className="mb-1 rounded-full px-3 py-1.5 text-sm font-bold bg-co-mint/10 text-co-mint ring-1 ring-co-mint/20">
          {margePct >= 0 ? "+" : ""}{margePct}% marge finale
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-xl px-4 py-3" style={{ background: "var(--surface-subtle)", border: "1px solid var(--border)" }}>
          <p className="co-section-label">Coût achat moyen</p><p className="mt-1 text-base font-semibold co-text-primary">{fmtMad(produit.Prix_Achat_Moyen)}</p>
        </div>
        <div className="rounded-xl px-4 py-3" style={{ background: "var(--surface-subtle)", border: "1px solid var(--border)" }}>
          <p className="co-section-label">Remise</p><p className="mt-1 text-base font-semibold text-amber-400">{produit.Remise_Suggérée || "0%"}</p>
        </div>
        <div className="rounded-xl px-4 py-3" style={{ background: "var(--surface-subtle)", border: "1px solid var(--border)" }}>
          <p className="co-section-label">Gain tréso estimé</p><p className="mt-1 text-base font-semibold text-co-cyan">{fmtMad(produit.Gain_Tresorerie_Estime)}</p>
        </div>
      </div>
    </div>
  );
}


function DormanceScoringCard({ produit, scoring }: { produit: Produit; scoring: ProduitScoringResponse["scoring_dormance"] }) {
  const rawScore = scoring?.Score_Dormance_Metier ?? produit.Score_Dormance_Metier ?? 0;
  const stock = Number(produit.Stock_Total || 0);
  const isDormantAlready = cleanClasseLabel(produit.Classe) === "Dormant" || Number(produit.Unites_365j || 0) === 0;
  const isBestSellerActive = cleanClasseLabel(produit.Classe) === "Best Seller" && Number(produit.Unites_365j || 0) > 0;
  const isInactiveWithoutStock =
    !isDormantAlready &&
    stock <= 0 &&
    Number(produit.Unites_365j || 0) > 0 &&
    Number(produit.Jours_Depuis_Vente || 0) >= 180;
  const isOutOfStockActive =
    !isDormantAlready &&
    stock <= 0 &&
    !isInactiveWithoutStock;

  const p = isBestSellerActive ? 0 : rawScore;
  const scoreColor = riskColor(p);
  const readingColor = isBestSellerActive ? "#0AD1C8" : (isInactiveWithoutStock || isOutOfStockActive ? "#f59e0b" : scoreColor);
  const isSlowMovingPriority = (scoring?.Segment_Dormance_Metier || produit.Segment_Dormance_Metier) === "Slow moving à traiter" && Boolean(scoring?.Alerte_Dormance_Metier || produit.Alerte_Dormance_Metier) && stock > 0;
  const title = isBestSellerActive
    ? "Best Seller actif — hors dormance"
    : isDormantAlready
      ? "Dormance confirmée"
      : isInactiveWithoutStock
        ? "Référence inactive sans stock"
        : isOutOfStockActive
          ? "Stock épuisé — hors risque préventif"
          : isSlowMovingPriority
            ? "Slow moving prioritaire"
            : "Produit actif — hors dormance";
  const subtitle = isBestSellerActive
    ? "Ce produit est un moteur de vente : il est exclu du scoring dormance et doit être suivi côté approvisionnement si sa couverture est faible."
    : isDormantAlready
      ? "Le produit est déjà dormant : le score métier sert à prioriser l'action de déstockage."
      : isInactiveWithoutStock
        ? "Le produit a vendu sur 365 jours, mais il est sans stock et inactif depuis plusieurs mois : c'est une référence à revoir, pas un déstockage."
        : isOutOfStockActive
          ? "La règle métier exclut les produits sans stock du risque préventif : il n'y a pas de stock immobilisé à relancer."
          : isSlowMovingPriority
            ? "Le produit n’est pas dormant mais présente une faible rotation : le score métier priorise l’action commerciale."
            : "Aucune priorité dormance : le produit reste actif selon les signaux métier.";
  const readingLabel = isBestSellerActive
    ? "Hors dormance"
    : isDormantAlready
      ? "Confirmée"
      : isInactiveWithoutStock
        ? "À revoir"
        : isOutOfStockActive
          ? "Sans stock"
          : isSlowMovingPriority
            ? "Préventive"
            : "Hors dormance";
  const actionText = isBestSellerActive
    ? "Aucune action de déstockage. Produit à protéger côté approvisionnement si couverture faible."
    : isInactiveWithoutStock
      ? "Référence active historiquement mais sans stock : vérifier le besoin de réassort, remplacement ou retrait catalogue."
      : isOutOfStockActive
        ? "Hors risque préventif : vérifier l'approvisionnement ou le maintien catalogue, mais ne pas traiter comme déstockage."
        : isSlowMovingPriority
          ? (scoring?.Action_Dormance_Metier || produit.Action_Dormance_Metier || "Action commerciale ciblée.")
          : "Aucune action dormance urgente : produit actif selon les signaux métier.";

  return (
    <div className="co-card p-6 relative overflow-hidden">
      <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full blur-3xl" style={{ background: readingColor, opacity: 0.08 }} />
      <div className="mb-4 flex items-center justify-between gap-4">
        <div>
          <p className="co-section-label">Scoring métier</p>
          <h2 className="text-lg font-semibold co-text-primary">{title}</h2>
          <p className="mt-1 text-xs co-text-dim">{subtitle}</p>
        </div>
        <Target size={20} style={{ color: readingColor }} />
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <KpiTile title="Score métier" value={fmtProbability(p)} subtitle={scoring?.Niveau_Priorite_Dormance || produit.Niveau_Priorite_Dormance || "—"} icon={<Target size={15} />} accent={scoreColor} />
        <KpiTile title="Priorité" value={scoring?.Niveau_Priorite_Dormance || produit.Niveau_Priorite_Dormance || "—"} subtitle="Niveau métier" icon={<BarChart3 size={15} />} accent="#0AD1C8" />
        <KpiTile title="Stock" value={fmtNumber(produit.Stock_Total)} subtitle={stock <= 0 ? "Aucun stock disponible" : "Quantité disponible"} icon={<PackagePlus size={15} />} accent="#f59e0b" />
        <KpiTile title="Inactivité" value={`${fmtNumber(produit.Jours_Depuis_Vente)} j`} subtitle="Depuis dernière vente" icon={<Target size={15} />} accent="#a78bfa" />
      </div>

      <div className="mt-5 rounded-xl p-4" style={{ background: "var(--surface-subtle)", border: "1px solid var(--border)" }}>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <p className="co-section-label">Lecture métier</p>
          <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: `${readingColor}15`, color: readingColor, border: `1px solid ${readingColor}30` }}>
            {readingLabel}
          </span>
        </div>
        <p className="text-sm co-text-primary">{actionText}</p>
        <p className="mt-2 text-xs co-text-dim">Méthode : {scoring?.Methode_Scoring_Dormance || produit.Methode_Scoring_Dormance || "Indisponible"}</p>
      </div>
    </div>
  );
}

export default function ProduitDetailPage() {
  const params = useParams<{ reference: string }>();
  const reference = decodeURIComponent(params?.reference ?? "");

  const [data, setData] = useState<ProduitDetailResponse | null>(null);
  const [scoring, setScoring] = useState<ProduitScoringResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!reference) {
      setError("Référence produit introuvable.");
      setLoading(false);
      return;
    }

    const enc = encodeURIComponent(reference);
    Promise.all([
      apiGet<ProduitDetailResponse>(`/api/produits/${enc}`),
      apiGet<ProduitScoringResponse>(`/api/produits/${enc}/scoring`).catch(() => null),
    ])
      .then(([detailData, scoringData]) => {
        setData(detailData);
        setScoring(scoringData);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Erreur API"))
      .finally(() => setLoading(false));
  }, [reference]);

  const produit = data?.produit;
  const series = data?.cash_cycle?.series ?? [];
  const mouvements = data?.mouvements ?? [];
  const recentMovements = useMemo(() => [...mouvements].slice(-12).reverse(), [mouvements]);

  if (loading) return <div className="flex h-64 items-center justify-center gap-3 co-text-dim"><RefreshCcw size={16} className="animate-spin" />Chargement fiche produit...</div>;
  if (error || !produit) return <div className="p-8 text-rose-400 bg-rose-500/10 rounded-2xl border border-rose-500/20">{error || "Produit introuvable."}</div>;

  const isDormantAlready = cleanClasseLabel(produit.Classe) === "Dormant" || Number(produit.Unites_365j || 0) === 0;
  const isBestSellerActive = cleanClasseLabel(produit.Classe) === "Best Seller" && Number(produit.Unites_365j || 0) > 0;
  const isInactiveWithoutStock =
    !isDormantAlready &&
    Number(produit.Stock_Total || 0) <= 0 &&
    Number(produit.Unites_365j || 0) > 0 &&
    Number(produit.Jours_Depuis_Vente || 0) >= 180;

  return (
    <div className="space-y-5 p-4 lg:p-5">
      <Link href="/catalogue" className="inline-flex items-center gap-2 text-sm co-text-muted hover:co-text-primary">
        <ArrowLeft size={15} /> Retour catalogue
      </Link>

      <section className="co-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="co-section-label">Fiche produit</p>
            <h1 className="mt-1 text-2xl font-black leading-tight tracking-tight co-text-primary">{produit.Nom}</h1>
            <div className="mt-2 flex flex-wrap gap-2 text-sm co-text-dim">
              <span style={{ fontFamily: "var(--font-mono)" }}>{produit.Référence}</span>
              <span>{produit.Catégorie}</span>
              <span>{produit.Classe}</span>
              {isInactiveWithoutStock ? (
                <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-amber-400" style={{ border: "1px solid rgba(245,158,11,0.25)", background: "rgba(245,158,11,0.10)" }}>
                  À revoir catalogue
                </span>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="metric-chip">Stock : <strong>{fmtNumber(produit.Stock_Total)}</strong></span>
            <span className="metric-chip">Ventes 365j : <strong>{fmtNumber(produit.Unites_365j)}</strong></span>
          </div>
        </div>
      </section>

      <DormanceScoringCard produit={produit} scoring={scoring?.scoring_dormance || null} />

      <section className="grid gap-4 md:grid-cols-4">
        <KpiTile title="Stock global" value={fmtNumber(produit.Stock_Total)} subtitle="WH + MBTEK" icon={<PackagePlus size={15} />} accent="#0AD1C8" />
        <KpiTile title="Ventes 365j" value={fmtNumber(produit.Unites_365j)} subtitle="Sorties historiques" icon={<BarChart3 size={15} />} accent="#45DFB1" />
        <KpiTile title="Couverture" value={`${fmtNumber(produit.Jours_Couverture)} j`} subtitle="Baseline métier" icon={<BarChart3 size={15} />} accent="#f59e0b" />
        <KpiTile title="Dernière vente" value={fmtDate(produit.Derniere_Vente)} subtitle="Activité commerciale" icon={<BarChart3 size={15} />} accent="#a78bfa" />
      </section>

      <SmartPriceTag produit={produit} />

      <section className="grid gap-4 xl:grid-cols-2">
        <div className="co-card p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold tracking-tight co-text-primary">Cash cycle produit</h2>
            <p className="mt-1 text-xs font-medium co-text-dim">Entrées / sorties mensuelles</p>
          </div>
          {series.length === 0 ? (
            <div className="data-empty p-8 text-center">Aucune série mensuelle disponible.</div>
          ) : (
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} margin={{ top: 10, right: 18, left: 10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="cashEntrees" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0AD1C8" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#0AD1C8" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="cashSorties" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.30} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="mois" stroke="var(--text-dim)" fontSize={11} />
                  <YAxis stroke="var(--text-dim)" fontSize={11} />
                  <Tooltip />
                  <Area type="monotone" dataKey="entrees" name="Entrées" stroke="#0AD1C8" strokeWidth={2.5} fill="url(#cashEntrees)" activeDot={{ r: 5 }} />
                  <Area type="monotone" dataKey="sorties" name="Sorties" stroke="#f59e0b" strokeWidth={2.5} fill="url(#cashSorties)" activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="co-card p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold tracking-tight co-text-primary">Derniers mouvements</h2>
            <p className="mt-1 text-xs font-medium co-text-dim">Historique ERP récent</p>
          </div>
          <div className="space-y-2">
            {recentMovements.length === 0 ? (
              <div className="data-empty p-6 text-center">Aucun mouvement disponible.</div>
            ) : (
              recentMovements.map((m, idx) => (
                <div key={`${m.Date}-${idx}`} className="rounded-xl px-4 py-3" style={{ border: "1px solid var(--border)", background: "var(--surface-subtle)" }}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="co-text-primary">{fmtDate(m.Date)}</span>
                    <span className={Number(m.Quantité) < 0 ? "text-amber-400" : "text-co-cyan"} style={{ fontFamily: "var(--font-mono)" }}>{fmtNumber(m.Quantité)}</span>
                  </div>
                  <p className="mt-1 text-xs co-text-dim">{m.Opération} • {m.Partenaire}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
