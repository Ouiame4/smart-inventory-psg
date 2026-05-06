"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Boxes,
  RefreshCcw,
  Tag,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiGet, ComplementairesResponse, Produit } from "@/lib/api";
import { fmtMad, fmtNumber } from "@/lib/format";

/* ── Types locaux ────────────────────────────────────────── */
type CashKpis = {
  total_entrees: number;
  total_sorties: number;
  rotation: number;
  nb_mois: number;
};
type CashPoint = { mois: string; entrees: number; sorties: number };
type Mouvement  = { Date: string; Quantité: number; Opération: string; Partenaire: string };
type ProduitDetailResponse = {
  produit: Pick<Produit, "Référence" | "Nom" | "Catégorie" | "Classe">;
  mouvements?: Mouvement[];
  cash_cycle?: { series: CashPoint[]; kpis: CashKpis };
};
type ChartMode = "area" | "bar";

/* ── Helpers ─────────────────────────────────────────────── */
function fmt(n: number) {
  return new Intl.NumberFormat("fr-MA", { maximumFractionDigits: 0 }).format(n || 0);
}
function formatDateLabel(v: string) {
  if (!v) return "—";
  return v.length >= 7 && v.includes("-") ? v.slice(0, 7) : v;
}
function formatMovementDate(v: string) {
  if (!v) return "—";
  return v.replace("T", " ").slice(0, 19);
}

/* ── Recharts tooltip ────────────────────────────────────── */
function CashTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: "var(--surface)", border: "1px solid var(--border-strong)",
      borderRadius: "0.75rem", padding: "0.75rem 1rem",
      boxShadow: "var(--shadow-card-hover)", backdropFilter: "blur(16px)",
    }}>
      <p className="mb-2 text-xs font-semibold co-text-primary">{label}</p>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-xs co-text-dim">{p.name} :</span>
          <span className="text-xs font-bold co-text-primary" style={{ fontFamily: "var(--font-mono)" }}>
            {fmt(p.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ── KPI tile ────────────────────────────────────────────── */
function KpiTile({ title, value, subtitle, icon, accent }: {
  title: string; value: string; subtitle: string;
  icon: React.ReactNode; accent: string;
}) {
  return (
    <div className="group relative overflow-hidden co-card p-5">
      <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full blur-3xl"
        style={{ background: accent, opacity: 0.12 }} />
      <div className="mb-3 flex items-center gap-2">
        <span style={{ color: accent }}>{icon}</span>
        <p className="co-section-label">{title}</p>
      </div>
      <p className="text-2xl font-bold tracking-tight co-text-primary"
        style={{ fontFamily: "var(--font-mono)" }}>
        {value}
      </p>
      <p className="mt-1 text-xs co-text-dim">{subtitle}</p>
    </div>
  );
}

/* ── Smart price tag ─────────────────────────────────────── */
function SmartPriceTag({ produit }: { produit: Produit }) {
  const hasPricing = produit.Prix_Vente_Suggere != null && produit.Prix_Vente_Suggere > 0;
  if (!hasPricing) return null;

  const marge     = produit.Marge_Suggeree_Pct ?? 0;
  const margePct  = Math.round(marge * 100);
  const isLoss    = margePct < 0;
  const hasDecote = produit.Remise_Suggérée && produit.Remise_Suggérée !== "0%";
  const gainTotal = produit.Gain_Tresorerie_Estime != null && produit.Stock_Total > 0
    ? produit.Gain_Tresorerie_Estime : null;

  // Sécurisation de l'affichage du prix normal (avec fallback si l'API ne le renvoie pas encore)
  const remisePctValue = Number(produit.Remise_Suggérée_Pct || 0);
  const prixNormal = produit.Prix_Vente_Base || (remisePctValue < 1 ? produit.Prix_Vente_Suggere / (1 - remisePctValue) : 0);

  return (
    <div className="relative overflow-hidden rounded-2xl p-6"
      style={{
        background: "linear-gradient(135deg, rgba(69,223,177,0.08) 0%, var(--surface-subtle) 100%)",
        border: "1px solid rgba(69,223,177,0.22)",
        boxShadow: "0 0 40px rgba(69,223,177,0.06)",
      }}>
      {/* Halos */}
      <div className="pointer-events-none absolute -right-8 -top-8 h-40 w-40 rounded-full blur-3xl"
        style={{ background: "#45DFB1", opacity: 0.07 }} />
      <div className="pointer-events-none absolute -bottom-6 -left-6 h-28 w-28 rounded-full blur-2xl"
        style={{ background: "#0AD1C8", opacity: 0.06 }} />

      {/* Header */}
      <div className="mb-4 flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl"
          style={{ background: "rgba(69,223,177,0.15)" }}>
          <Tag size={14} style={{ color: "#45DFB1" }} />
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: "rgba(69,223,177,0.7)" }}>
          Étiquette de prix suggérée
        </p>
      </div>

      {/* Main price + marge badge */}
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div>
          <p className="co-section-label">Prix de vente recommandé</p>
          <div className="flex items-baseline gap-3 mt-1">
            <p className="text-4xl font-black tracking-tight" style={{ fontFamily: "var(--font-mono)", color: "#45DFB1" }}>
              {fmtMad(produit.Prix_Vente_Suggere)}
            </p>
            {hasDecote && (
               <p className="text-sm font-semibold line-through co-text-dim" style={{ fontFamily: "var(--font-mono)" }}>
                 {fmtMad(prixNormal)}
               </p>
            )}
          </div>
        </div>
        <div className={`mb-1 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ring-1 ${
          isLoss
            ? "bg-rose-500/10 text-rose-400 ring-rose-500/20"
            : "bg-co-mint/10 text-co-mint ring-co-mint/20"
        }`}>
          {isLoss ? <TrendingDown size={13} className="shrink-0" /> : <TrendingUp size={13} className="shrink-0" />}
          {isLoss ? "" : "+"}{margePct}%{" "}
          <span className="font-normal opacity-70">{isLoss ? "perte stratégique" : "marge finale"}</span>
        </div>
      </div>

      {/* Decomposition grid */}
      <div className="grid gap-2 sm:grid-cols-3">
        {[
          { label: "Coût d'achat (moyen)", value: fmtMad(produit.Prix_Achat_Moyen), sub: "Base de calcul de marge", color: "co-text-primary" },
          { label: "Décote obsolescence",  value: hasDecote ? `− ${produit.Remise_Suggérée}` : "Aucune", sub: "Pour accélérer la rotation", color: hasDecote ? "text-amber-400" : "co-text-dim" },
          { label: "Gain tréso estimé",    value: gainTotal != null ? fmtMad(gainTotal) : "—", sub: `Stock à vider : ${fmt(produit.Stock_Total)} u`, color: "text-co-cyan" },
        ].map(({ label, value, sub, color }) => (
          <div key={label} className="rounded-xl px-4 py-3"
            style={{ background: "var(--surface-subtle)", border: "1px solid var(--border)" }}>
            <p className="co-section-label">{label}</p>
            <p className={`mt-1 text-base font-semibold ${color}`} style={{ fontFamily: "var(--font-mono)" }}>
              {value}
            </p>
            <p className="mt-0.5 text-[10px] co-text-dim">{sub}</p>
          </div>
        ))}
      </div>

      {isLoss && (
        <p className="mt-3 rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
          ⚠ La marge est négative — vente sous le coût d'achat. Acceptable uniquement comme action de déstockage stratégique.
        </p>
      )}
    </div>
  );
}

/* ── Main page ───────────────────────────────────────────── */
export default function ProduitDetailPage() {
  const params    = useParams<{ reference: string }>();
  const reference = decodeURIComponent(params?.reference ?? "");

  const [data, setData]             = useState<ProduitDetailResponse | null>(null);
  const [fullProduit, setFullProduit] = useState<Produit | null>(null);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState<string | null>(null);
  const [chartMode, setChartMode]   = useState<ChartMode>("area");
  
  // Astuce pour Recharts (Hydration mismatch)
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    if (!reference) { setError("Référence produit introuvable."); setLoading(false); return; }
    const enc = encodeURIComponent(reference);
    Promise.all([
      apiGet<ProduitDetailResponse>(`/api/produits/${enc}`),
      apiGet<ComplementairesResponse>(`/api/complementaires/${enc}`).catch(() => null),
    ])
      .then(([detailData, compData]) => {
        setData(detailData);
        if (compData?.produit) setFullProduit(compData.produit);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Erreur API"))
      .finally(() => setLoading(false));
  }, [reference]);

  const produit        = data?.produit;
  const cashCycle      = data?.cash_cycle;
  const mouvements     = data?.mouvements ?? [];
  const series         = cashCycle?.series ?? [];
  const kpis           = cashCycle?.kpis;
  const hasData        = series.length > 0;
  const recentMovements = useMemo(() => [...mouvements].slice(-12).reverse(), [mouvements]);

  /* ── Loading ──────────────────────────────────────────── */
  if (loading || !isMounted) return (
    <div className="flex h-64 items-center justify-center gap-3 co-text-dim">
      <RefreshCcw size={16} className="animate-spin" style={{ color: "#0AD1C8" }} />
      <span className="text-sm">Chargement de la fiche produit…</span>
    </div>
  );

  /* ── Error ────────────────────────────────────────────── */
  if (error || !produit) return (
    <div className="m-6 rounded-2xl border border-rose-500/20 bg-rose-500/10 p-6 text-rose-400">
      {error || "Produit introuvable"}
    </div>
  );

  /* ── Recharts gradients ───────────────────────────────── */
  const gradId = {
    entrees: "gradEntrees",
    sorties: "gradSorties",
  };

  return (
    <div className="space-y-8 p-6">

      {/* ── En-tête produit ──────────────────────────── */}
      <section className="co-card p-8">
        <Link
          href="/catalogue"
          className="inline-flex items-center gap-1.5 text-sm font-semibold transition-colors duration-200"
          style={{ color: "#0AD1C8" }}
        >
          <ArrowLeft size={14} />
          Retour catalogue
        </Link>

        <div className="mt-5 flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold" style={{ color: "#45DFB1", fontFamily: "var(--font-mono)" }}>
              {produit.Référence}
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight co-text-primary">
              {produit.Nom}
            </h2>
            <p className="mt-2 text-sm co-text-dim">{produit.Catégorie}</p>
          </div>

          <div className="rounded-xl px-4 py-3 text-right"
            style={{ background: "var(--surface-subtle)", border: "1px solid var(--border)" }}>
            <p className="co-section-label">Analyse affichée</p>
            <p className="mt-1 text-sm font-semibold co-text-primary">Comparatif Achats / Ventes</p>
          </div>
        </div>

        {fullProduit && (
          <div className="mt-6">
            <SmartPriceTag produit={fullProduit} />
          </div>
        )}
      </section>

      {/* ── KPIs cash cycle ──────────────────────────── */}
      {kpis && (
        <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <KpiTile
            title="Total entrées"
            value={fmt(kpis.total_entrees)}
            subtitle="Quantités positives (achats / réceptions)"
            icon={<ArrowDownLeft size={16} />}
            accent="#45DFB1"
          />
          <KpiTile
            title="Total sorties"
            value={fmt(kpis.total_sorties)}
            subtitle="Quantités négatives en valeur absolue"
            icon={<ArrowUpRight size={16} />}
            accent="#0AD1C8"
          />
          <KpiTile
            title="Rotation"
            value={`${(kpis.rotation * 100).toFixed(1)} %`}
            subtitle={`${kpis.nb_mois} mois analysés`}
            icon={<TrendingUp size={16} />}
            accent="#f59e0b"
          />
        </section>
      )}

      {/* ── Graphique cash cycle ──────────────────── */}
      <section className="co-card p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl"
              style={{ background: "rgba(10,209,200,0.12)" }}>
              <BarChart3 size={18} style={{ color: "#0AD1C8" }} />
            </div>
            <div>
              <h3 className="text-base font-semibold tracking-tight co-text-primary">
                Cycle de vie du cash
              </h3>
              <p className="text-xs co-text-dim">
                Entrées = achats/réceptions · Sorties = ventes/expéditions
              </p>
            </div>
          </div>

          {hasData && (
            <div className="flex overflow-hidden rounded-xl" style={{ border: "1px solid var(--border)", background: "var(--surface-subtle)" }}>
              {(["area", "bar"] as ChartMode[]).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setChartMode(mode)}
                  className="px-4 py-2 text-xs font-semibold transition-all duration-200"
                  style={chartMode === mode ? {
                    background: "rgba(10,209,200,0.14)",
                    color: "#0AD1C8",
                    borderRight: "1px solid rgba(10,209,200,0.18)",
                  } : { color: "var(--foreground-dim)" }}
                >
                  {mode === "area" ? "Aires" : "Barres"}
                </button>
              ))}
            </div>
          )}
        </div>

        {!hasData ? (
          <div className="flex h-72 items-center justify-center rounded-xl"
            style={{ border: "1px dashed var(--border)", background: "var(--surface-subtle)" }}>
            <div className="text-center">
              <Boxes size={18} className="mx-auto co-text-dim" />
              <p className="mt-3 text-sm co-text-dim">
                Aucun mouvement disponible pour cette référence.
              </p>
            </div>
          </div>
        ) : chartMode === "area" ? (
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id={gradId.entrees} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#45DFB1" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#45DFB1" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id={gradId.sorties} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#0AD1C8" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0AD1C8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="mois"
                  tick={{ fill: "var(--foreground-dim)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                  axisLine={false} tickLine={false} tickFormatter={formatDateLabel} />
                <YAxis
                  tick={{ fill: "var(--foreground-dim)", fontSize: 11 }}
                  axisLine={false} tickLine={false} width={52}
                  tickFormatter={(v) => fmt(v)} />
                <ReferenceLine y={0} stroke="var(--border-strong)" strokeDasharray="4 2" />
                <Tooltip content={<CashTooltip />} />
                <Legend wrapperStyle={{ fontSize: 11, color: "var(--foreground-dim)", paddingTop: 12 }} />
                <Area type="monotone" dataKey="entrees" name="Entrées"
                  stroke="#45DFB1" strokeWidth={2} fill={`url(#${gradId.entrees})`}
                  dot={false} activeDot={{ r: 4, fill: "#45DFB1", stroke: "var(--surface)", strokeWidth: 2 }} />
                <Area type="monotone" dataKey="sorties" name="Sorties"
                  stroke="#0AD1C8" strokeWidth={2} fill={`url(#${gradId.sorties})`}
                  dot={false} activeDot={{ r: 4, fill: "#0AD1C8", stroke: "var(--surface)", strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="mois"
                  tick={{ fill: "var(--foreground-dim)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                  axisLine={false} tickLine={false} tickFormatter={formatDateLabel} />
                <YAxis
                  tick={{ fill: "var(--foreground-dim)", fontSize: 11 }}
                  axisLine={false} tickLine={false} width={52} tickFormatter={(v) => fmt(v)} />
                <ReferenceLine y={0} stroke="var(--border-strong)" />
                <Tooltip content={<CashTooltip />} />
                <Legend wrapperStyle={{ fontSize: 11, color: "var(--foreground-dim)", paddingTop: 12 }} />
                <Bar dataKey="entrees" name="Entrées" fill="#45DFB1" radius={[6, 6, 0, 0]} />
                <Bar dataKey="sorties" name="Sorties" fill="#0AD1C8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {hasData && (
          <div className="mt-4 flex flex-wrap gap-4 rounded-xl px-4 py-3 text-xs"
            style={{ background: "var(--surface-subtle)", border: "1px solid var(--border)" }}>
            <span>
              <span className="font-semibold" style={{ color: "#45DFB1" }}>Entrées</span>
              <span className="co-text-dim"> : quantités positives</span>
            </span>
            <span>
              <span className="font-semibold" style={{ color: "#0AD1C8" }}>Sorties</span>
              <span className="co-text-dim"> : quantités négatives en absolu</span>
            </span>
          </div>
        )}
      </section>

      {/* ── Derniers mouvements ───────────────────── */}
      <section className="co-card p-6">
        <div className="mb-5">
          <p className="co-section-label">Historique</p>
          <h3 className="mt-1 text-base font-semibold tracking-tight co-text-primary">
            Derniers mouvements
          </h3>
          <p className="mt-1 text-xs co-text-dim">Historique chronologique du produit</p>
        </div>

        {recentMovements.length === 0 ? (
          <div className="data-empty p-5 text-sm text-center">
            Aucun mouvement disponible.
          </div>
        ) : (
          <div className="co-table-shell rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="co-table-head">
                    <th className="co-th">Date</th>
                    <th className="co-th">Opération</th>
                    <th className="co-th">Partenaire</th>
                    <th className="co-th co-th-right">Quantité</th>
                  </tr>
                </thead>
                <tbody>
                  {recentMovements.map((m, idx) => {
                    const qty      = Number(m.Quantité || 0);
                    const positive = qty > 0;
                    return (
                      <tr key={`${m.Date}-${idx}`} className="co-tr">
                        <td className="co-td" style={{ fontFamily: "var(--font-mono)", fontSize: "0.75rem" }}>
                          {formatMovementDate(m.Date)}
                        </td>
                        <td className="co-td co-text-primary font-medium">{m.Opération || "—"}</td>
                        <td className="co-td co-text-dim">{m.Partenaire || "—"}</td>
                        <td className="co-td text-right font-bold"
                          style={{
                            fontFamily: "var(--font-mono)",
                            color: positive ? "#45DFB1" : "#0AD1C8",
                          }}>
                          {positive ? "+" : ""}{fmt(qty)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

    </div>
  );
}