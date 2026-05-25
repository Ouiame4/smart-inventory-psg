"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  PackageSearch,
  RefreshCcw,
  ShoppingCart,
  AlertTriangle,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from "recharts";
import KpiCard from "@/components/KpiCard";
import StatusPill, { BoolPill } from "@/components/StatusPill";
import { apiGet, Kpis, MetaResponse, ParetoRow, Produit, EvolutionRow } from "@/lib/api";
import { cleanClasseLabel, fmtDate, fmtNumber } from "@/lib/format";

/* ── Palette Cyber-Ocean pour les classes produit ─────────── */
const COLORS: Record<string, string> = {
  "🔥 Best Seller": "#45DFB1",
  "✅ Normal":       "#0AD1C8",
  "🐢 Slow Moving": "#f59e0b",
  "💤 Dormant":     "#14919B",
};

// Couleurs spécifiques pour le graphique de flux
const FLUX_COLORS = {
  Entrees: "#45DFB1", // Achats
  Sorties: "#f59e0b", // Ventes
};

/* ── InsightCard ──────────────────────────────────────────── */
function InsightCard({
  title,
  hint,
  href,
  children,
}: {
  title: string;
  hint: string;
  href: string;
  children: React.ReactNode;
}) {
  return (
    <div className="co-card p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight co-text-primary">{title}</h2>
          <p className="mt-1 text-xs font-medium co-text-dim">{hint}</p>
        </div>
        <Link
          href={href}
          className="group inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold co-text-subtle transition-all duration-200 hover:co-text-primary"
          style={{ background: "var(--surface-subtle)", border: "1px solid var(--border)" }}
        >
          Ouvrir
          <ArrowRight size={12} className="transition-transform duration-200 group-hover:translate-x-0.5" />
        </Link>
      </div>
      {children}
    </div>
  );
}

/* ── Barres Couverture horizontales ─────── */
function CouvertureBar({ items }: { items: { name: string; value: number; color: string }[] }) {
  const maxValue = Math.max(...items.map((i) => i.value), 1);
  return (
    <div className="space-y-4">
      {items.map((item) => {
        const pct = Math.round((item.value / maxValue) * 100);
        return (
          <div key={item.name}>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full shrink-0" style={{ background: item.color }} />
                <span className="font-medium co-text-muted">{item.name}</span>
              </div>
              <span className="font-semibold co-text-primary" style={{ fontFamily: "var(--font-mono)" }}>
                {fmtNumber(item.value)} produits
              </span>
            </div>
            <div
              className="h-2 w-full overflow-hidden rounded-full"
              style={{ background: "var(--surface-subtle)", border: "1px solid var(--border-subtle)" }}
            >
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${pct}%`,
                  background: `linear-gradient(90deg, ${item.color}bb, ${item.color})`,
                  boxShadow: `0 0 8px ${item.color}44`,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ── Main page ────────────────────────────────────────────── */
export default function HomePage() {
  const [kpis, setKpis]                   = useState<Kpis | null>(null);
  const [pareto, setPareto]               = useState<ParetoRow[]>([]);
  const [meta, setMeta]                   = useState<MetaResponse | null>(null);
  const [criticalBest, setCriticalBest]   = useState<Produit[]>([]);
  const [purchaseNeeds, setPurchaseNeeds] = useState<Produit[]>([]);
  const [kitting, setKitting]             = useState<Produit[]>([]);
  const [inactiveNoStock, setInactiveNoStock] = useState<Produit[]>([]);
  const [couvertureChart, setCouvertureChart] = useState<{name: string, value: number, color: string}[]>([]);
  
  // États Graphique de Flux
  const [evolutionFlux, setEvolutionFlux] = useState<EvolutionRow[]>([]);
  const [fluxFilterClass, setFluxFilterClass] = useState<string>("Tous");
  
  const [loading, setLoading]             = useState(true);
  const [error, setError]                 = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const [kpisData, paretoData, metaData, bestData, ruptureData, kittingData] =
          await Promise.all([
            apiGet<Kpis>("/api/kpis"),
            apiGet<ParetoRow[]>("/api/pareto"),
            apiGet<MetaResponse>("/api/meta"),
            apiGet<Produit[]>("/api/alertes-critiques-best-sellers"),
            apiGet<Produit[]>("/api/alertes-ruptures"),
            apiGet<Produit[]>("/api/ne-pas-vendre-seul"),
          ]);
          
        setKpis(kpisData);
        setPareto(paretoData);
        setMeta(metaData);
        setCriticalBest(bestData.slice(0, 6)); 
        setPurchaseNeeds(ruptureData.slice(0, 6));
        setKitting(kittingData.slice(0, 5));

        // Chargement Graphique Flux
        try {
          const fluxData = await apiGet<EvolutionRow[]>("/api/evolution-flux");
          const dataArray = Array.isArray(fluxData) ? fluxData : (fluxData as any).evolution || [];
          setEvolutionFlux(dataArray);
        } catch (fluxError) {
          console.warn("Erreur chargement /api/evolution-flux", fluxError);
        }

        // Chargement Couverture
        try {
          const allProductsRaw = await apiGet<any>("/api/produits/tous");
          const produitsListe: Produit[] = Array.isArray(allProductsRaw) 
            ? allProductsRaw 
            : (allProductsRaw.produits || []);

          // Lecture métier complémentaire : références encore actives récemment mais sans stock,
          // à revoir côté catalogue/référencement plutôt qu'à traiter comme déstockage.
          setInactiveNoStock(
            produitsListe
              .filter((p) =>
                cleanClasseLabel(p.Classe) !== "Dormant" &&
                Number(p.Stock_Total || 0) <= 0 &&
                Number(p.Unites_365j || 0) > 0 &&
                Number(p.Jours_Depuis_Vente || 0) >= 180
              )
              .sort((a, b) => Number(b.Jours_Depuis_Vente || 0) - Number(a.Jours_Depuis_Vente || 0))
          );
            
          let cMoins30 = 0, c30a90 = 0, cPlus90 = 0;
          
          // 🛠️ CORRECTION : Filtrage du "bruit" pour la couverture
          const produitsPourCouverture = produitsListe.filter(p => {
            const classe = cleanClasseLabel(p.Classe);
            
            // 1. On exclut les produits Dormants (ils relèvent du déstockage ou retrait, pas du réapprovisionnement)
            if (classe === "Dormant") return false;
            
            // 2. On exclut les références mortes (0 stock ET inactives depuis plus de 180 jours)
            const isDeadNoise = Number(p.Stock_Total || 0) <= 0 && Number(p.Jours_Depuis_Vente || 0) >= 180;
            if (isDeadNoise) return false;

            // On garde les Best Sellers, les Normaux, et les Slow Moving qui ont encore une dynamique
            return true;
          });

          // On boucle uniquement sur les produits pertinents pour l'approvisionnement
          produitsPourCouverture.forEach(p => {
            if (p.Stock_Total <= 0 || p.Jours_Couverture < 30) {
              cMoins30++;
            } else if (p.Jours_Couverture >= 30 && p.Jours_Couverture <= 90) {
              c30a90++;
            } else {
              cPlus90++; 
            }
          });

          setCouvertureChart([
            { name: "< 30 jours (Critique / Rupture)", value: cMoins30, color: "#f43f5e" },
            { name: "30 - 90 jours (Sain)", value: c30a90, color: "#0AD1C8" },
            { name: "> 90 jours (Surstock)", value: cPlus90, color: "#f59e0b" },
          ]);
        } catch (couvertureError) {
          setInactiveNoStock([]);
          console.warn("Erreur chargement /api/produits/tous", couvertureError);
        }

      } catch (e) {
        setError(e instanceof Error ? e.message : "Erreur API");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const paretoChart = useMemo(
    () =>
      pareto.map((row) => ({
        name:  cleanClasseLabel(row.Classe),
        value: row.nb_produits,
        ca:    row.total_ca,
        color: COLORS[row.Classe] || "#14919B",
      })),
    [pareto]
  );

  const fluxChartData = useMemo(() => {
    return evolutionFlux.map((row) => {
      if (fluxFilterClass === "Tous") {
        return {
          Mois: row.Mois,
          Entrees: row.Total_Entrees || 0,
          Sorties: row.Total_Sorties || 0,
        };
      } else {
        return {
          Mois: row.Mois,
          Entrees: row[`Entrees_${fluxFilterClass}`] || 0,
          Sorties: row[`Sorties_${fluxFilterClass}`] || 0,
        };
      }
    });
  }, [evolutionFlux, fluxFilterClass]);



  if (loading) {
    return (
      <div className="flex items-center gap-3 p-8 co-text-muted">
        <RefreshCcw size={16} className="animate-spin" style={{ color: "var(--brand)" }} />
        Chargement de la vue d'ensemble...
      </div>
    );
  }

  if (error || !kpis) {
    return (
      <div className="p-8 text-rose-400 bg-rose-500/10 rounded-2xl border border-rose-500/20">
        {error || "Impossible de charger le dashboard."}
      </div>
    );
  }

  return (
    <div className="space-y-5 p-4 lg:p-5">

      {/* ── Synthèse compacte ───────────────────────────── */}
      <section
        className="co-card relative overflow-hidden p-5"
        style={{
          background:
            "linear-gradient(135deg, rgba(10,209,200,0.045) 0%, var(--surface) 58%, rgba(69,223,177,0.035) 100%)",
        }}
      >
        <div
          className="pointer-events-none absolute -right-10 -top-14 h-36 w-36 rounded-full blur-3xl"
          style={{ background: "rgba(10,209,200,0.07)" }}
        />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 max-w-3xl">
            <p className="co-section-label">Synthèse exécutive</p>
            <h2 className="mt-1 text-xl font-extrabold leading-tight tracking-tight co-text-primary">
              Stocks, flux et priorités métier en un seul écran.
            </h2>
            <p className="mt-1 text-sm co-text-dim">
              Lecture opérationnelle du catalogue, des ruptures, des bundles et de la dormance métier.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <span className="metric-chip">
              Analyse : <strong>{fmtDate(meta?.latest_run?.analysis_date)}</strong>
            </span>
            <span className="metric-chip">
              Dernier flux : <strong>{fmtDate(meta?.latest_run?.data_max_date)}</strong>
            </span>
          </div>
        </div>
      </section>

      {/* ── KPI Cards ─────────────────────────────────────────── */}
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Références actives"
          value={fmtNumber(kpis.total_references)}
          subtitle="Catalogue exploitable et suivi"
          color="#0AD1C8"
          Icon={Boxes}
        />
        <KpiCard
          title="Alertes Best Sellers"
          value={fmtNumber(kpis.alertes_critiques_bestseller)}
          subtitle="Rupture imminente ou avérée"
          color="#f43f5e" 
          Icon={ShoppingCart}
        />
        <KpiCard
          title="Alertes Rupture"
          value={fmtNumber(kpis.alertes_rupture ?? 0)}
          subtitle="Produits à recommander d'urgence"
          color="#f97316" 
          Icon={AlertTriangle} 
        />
        <KpiCard
          title="Produits kitting"
          value={fmtNumber(kpis.produits_kitting)}
          subtitle="Articles à vendre en pack"
          color="#a78bfa"
          Icon={PackageSearch}
        />
      </section>

      {/* ── Pareto + Couverture ───────────────────────────────── */}
      <section className="grid gap-4 xl:grid-cols-5">
        <div className="co-card p-6 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="co-section-label">Pareto stock</p>
              <h3 className="mt-2 text-lg font-bold tracking-tight co-text-primary">
                Répartition des classes
              </h3>
            </div>
            <span className="metric-chip">4 segments</span>
          </div>
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
            <div className="h-56 w-full max-w-[240px] self-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paretoChart}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={58}
                    outerRadius={85}
                    paddingAngle={4}
                  >
                    {paretoChart.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number) => fmtNumber(value)}
                    contentStyle={{
                      background: "var(--background-warm)",
                      border: "1px solid var(--border-strong)",
                      borderRadius: "12px",
                      boxShadow: "var(--shadow-card)",
                      fontSize: "12px",
                      color: "var(--foreground)",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex-1 space-y-2.5">
              {paretoChart.map((item) => (
                <div key={item.name} className="co-item flex items-center justify-between px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: item.color }} />
                    <span className="text-sm font-medium co-text-muted">{item.name}</span>
                  </div>
                  <span className="text-sm font-bold co-text-primary" style={{ fontFamily: "var(--font-mono)" }}>
                    {fmtNumber(item.value)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="co-card p-6 xl:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="co-section-label">Santé du stock</p>
              <h3 className="mt-2 text-lg font-bold tracking-tight co-text-primary">
                Répartition par couverture
              </h3>
            </div>
            <span className="metric-chip">Hors dormants & inactifs</span>
          </div>
          {couvertureChart.length === 0 ? (
            <div className="data-empty p-6 text-center text-sm">Données non disponibles.</div>
          ) : (
            <CouvertureBar items={couvertureChart} />
          )}
          {couvertureChart.length > 0 && (
            <div
              className="mt-6 flex items-center justify-between rounded-xl px-4 py-3"
              style={{ background: "rgba(10,209,200,0.06)", border: "1px solid var(--border-strong)" }}
            >
              <span className="text-xs font-semibold co-text-subtle uppercase tracking-wider">Total Produits</span>
              <span className="text-base font-bold" style={{ fontFamily: "var(--font-mono)", color: "var(--brand)" }}>
                {fmtNumber(couvertureChart.reduce((s, r) => s + r.value, 0))}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* ── Évolution des Flux (Achats vs Ventes) ──────────────── */}
      <section className="co-card p-5">
        <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="co-section-label">Dynamique Commerciale</p>
            <h3 className="mt-2 text-lg font-bold tracking-tight co-text-primary">
              Évolution des Entrées (Achats) et Sorties (Ventes)
            </h3>
          </div>
          
          {/* Slicer Pareto */}
          <div className="flex shrink-0 gap-1 rounded-xl bg-[var(--surface-subtle)] p-1 border border-[var(--border-subtle)] overflow-x-auto hide-scrollbar">
            {["Tous", "🔥 Best Seller", "✅ Normal", "🐢 Slow Moving", "💤 Dormant"].map((classe) => (
              <button
                key={classe}
                onClick={() => setFluxFilterClass(classe)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                  fluxFilterClass === classe
                    ? "bg-white text-[var(--foreground)] shadow-sm dark:bg-neutral-800"
                    : "co-text-muted hover:co-text-primary"
                }`}
              >
                {cleanClasseLabel(classe)}
              </button>
            ))}
          </div>
        </div>

        {evolutionFlux.length === 0 ? (
          <div className="data-empty p-8 text-center text-sm">
            Données d'évolution non disponibles pour le moment.
          </div>
        ) : (
          <div className="h-80 w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              {/* On corrige les marges ici : left à 20 et bottom à 10 */}
              <LineChart data={fluxChartData} margin={{ top: 10, right: 20, left: 20, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-subtle)" />
                <XAxis 
                  dataKey="Mois" 
                  tick={{ fontSize: 12, fill: "var(--foreground-muted)" }} 
                  axisLine={false} 
                  tickLine={false} 
                  dy={10}
                />
                <YAxis 
                  width={65} /* On donne assez de largeur pour afficher les grands nombres (ex: 100 000) */
                  tickFormatter={(val) => `${fmtNumber(val)}`} 
                  tick={{ fontSize: 12, fill: "var(--foreground-muted)" }} 
                  axisLine={false} 
                  tickLine={false} 
                />
                <Tooltip
                  formatter={(value: number, name: string) => [fmtNumber(value), name === 'Entrees' ? 'Achats (Entrées)' : 'Ventes (Sorties)']}
                  labelStyle={{ fontWeight: "bold", color: "var(--foreground)", marginBottom: "4px" }}
                  contentStyle={{
                    background: "var(--background-warm)",
                    border: "1px solid var(--border-strong)",
                    borderRadius: "12px",
                    boxShadow: "var(--shadow-card)",
                    fontSize: "13px",
                  }}
                />
                <Legend 
                  verticalAlign="top" 
                  height={36} 
                  iconType="circle"
                  formatter={(value) => <span className="text-sm font-semibold co-text-muted ml-1">{value === 'Entrees' ? 'Achats (Entrées)' : 'Ventes (Sorties)'}</span>}
                />
                <Line 
                  type="monotone" 
                  dataKey="Entrees" 
                  stroke={FLUX_COLORS.Entrees} 
                  strokeWidth={3} 
                  dot={{ r: 4, strokeWidth: 2 }} 
                  activeDot={{ r: 6 }} 
                  animationDuration={1500}
                />
                <Line 
                  type="monotone" 
                  dataKey="Sorties" 
                  stroke={FLUX_COLORS.Sorties} 
                  strokeWidth={3} 
                  dot={{ r: 4, strokeWidth: 2 }} 
                  activeDot={{ r: 6 }} 
                  animationDuration={1500}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* ── Insight Cards ─────────────────────────────────────── */}
      <section className="grid gap-4 xl:grid-cols-3">
        <InsightCard
          title="Best sellers à protéger"
          hint="Rupture ou couverture sous seuil critique"
          href="/approvisionnement"
        >
          <div className="space-y-3">
            {criticalBest.length === 0 ? (
              <div className="data-empty p-5 text-sm text-center">Aucune alerte critique.</div>
            ) : (
              criticalBest.map((item) => (
                <Link
                  href={`/produits/${encodeURIComponent(item.Référence)}`}
                  key={item.Référence}
                  className="group block co-item co-hover-danger p-4"
                >
                  <div className="mb-2 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-rose-400" style={{ fontFamily: "var(--font-mono)" }}>
                        {item.Référence}
                      </p>
                      <p className="mt-1 text-sm font-semibold co-text-primary">{item.Nom}</p>
                    </div>
                    <BoolPill value={true} trueLabel="Critique" variant="danger" />
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs co-text-dim">
                    <span>Stock {fmtNumber(item.Stock_Total)}</span>
                    <span>·</span>
                    <span>Couverture {fmtNumber(item.Jours_Couverture)} j</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </InsightCard>

        <InsightCard
          title="Actions approvisionnement"
          hint="Produits sous le seuil critique de couverture"
          href="/approvisionnement"
        >
          <div className="space-y-3">
            {purchaseNeeds.length === 0 ? (
              <div className="data-empty p-5 text-sm text-center">Aucune action d'approvisionnement urgente.</div>
            ) : (
              purchaseNeeds.map((item) => (
                <Link
                  href={`/produits/${encodeURIComponent(item.Référence)}`}
                  key={item.Référence}
                  className="group block co-item co-hover-warning p-4"
                >
                  <div className="mb-2 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-amber-400" style={{ fontFamily: "var(--font-mono)" }}>
                        {item.Référence}
                      </p>
                      <p className="mt-1 text-sm font-semibold co-text-primary">{item.Nom}</p>
                    </div>
                    <StatusPill label="Action requise" active variant="warning" />
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs co-text-dim">
                    <span>Stock {fmtNumber(item.Stock_Total)}</span>
                    <span>·</span>
                    <span>Couverture {fmtNumber(item.Jours_Couverture)} j</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </InsightCard>

        <InsightCard
          title="Produits pack only"
          hint="Articles à vendre avec complément obligatoire"
          href="/cross-selling"
        >
          <div className="space-y-3">
            {kitting.length === 0 ? (
              <div className="data-empty p-5 text-sm text-center">Aucun produit kitting détecté.</div>
            ) : (
              kitting.map((item) => (
                <Link
                  href={`/produits/${encodeURIComponent(item.Référence)}`}
                  key={item.Référence}
                  className="group block co-item co-hover-success p-4"
                >
                  <div className="mb-2 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-co-mint" style={{ fontFamily: "var(--font-mono)" }}>
                        {item.Référence}
                      </p>
                      <p className="mt-1 text-sm font-semibold co-text-primary">{item.Nom}</p>
                    </div>
                    <StatusPill variant="success" active={true} label="Pack only" />
                  </div>
                  <p className="text-xs leading-6 co-text-dim">
                    {item.Raison_Ne_Pas_Vendre_Seul || "Produit accessoire"}
                  </p>
                </Link>
              ))
            )}
          </div>
        </InsightCard>
      </section>

    </div>
  );
}