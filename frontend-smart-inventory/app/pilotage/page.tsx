"use client";

import { useEffect, useState } from "react";
import { Activity, Target, CalendarClock, Database, ShieldCheck } from "lucide-react";
import { apiGet, Kpis, MetaResponse, ScoringKpis, ScoringMetricRow } from "@/lib/api";
import { fmtDate, fmtNumber, fmtProbability } from "@/lib/format";

function StatCard({ icon, title, value, subtitle, color }: { icon: React.ReactNode; title: string; value: string; subtitle: string; color: string }) {
  return (
    <div className="co-card p-5 relative overflow-hidden group">
      <div className="pointer-events-none absolute -right-4 -top-4 h-16 w-16 rounded-full blur-2xl opacity-10 transition-opacity duration-300 group-hover:opacity-20" style={{ background: color }} />
      <div className="mb-3 flex items-center gap-2">{icon}<p className="co-section-label">{title}</p></div>
      <p className="text-xl font-bold co-text-primary" style={{ fontFamily: "var(--font-mono)" }}>{value}</p>
      <p className="mt-1 text-xs leading-5 co-text-dim">{subtitle}</p>
    </div>
  );
}

function metricValue(metric: ScoringMetricRow, key: "1" | "2" | "3") {
  const label = metric[`Metrique_${key}` as keyof ScoringMetricRow];
  const value = metric[`Valeur_${key}` as keyof ScoringMetricRow];
  if (!label) return null;
  const n = Number(value);
  const shown = Number.isFinite(n) ? (Number.isInteger(n) ? fmtNumber(n) : n.toFixed(3)) : String(value ?? "—");
  return <span>{String(label)} : <strong className="co-text-primary">{shown}</strong></span>;
}

const HEALTH_METRICS = [
  { key: "total_references", label: "Références", color: "#0AD1C8" },
  { key: "best_sellers", label: "Best Sellers", color: "#80ED99" },
  { key: "alertes_rupture", label: "Alertes rupture", color: "#f43f5e" },
  { key: "alertes_dormance", label: "Alertes dormance scoring", color: "#f59e0b" },
  { key: "scoring_dormance_total", label: "Références scorées dormance", color: "#45DFB1" },
  { key: "bundles_ia", label: "Bundles IA", color: "#a78bfa" },
  { key: "paires_cross_selling", label: "Paires cross-selling", color: "#45DFB1" },
  { key: "produits_kitting", label: "Produits kitting", color: "#f59e0b" },
] as const;

export default function PilotagePage() {
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [kpis, setKpis] = useState<Kpis | null>(null);
  const [scoringKpis, setScoringKpis] = useState<ScoringKpis | null>(null);
  const [metrics, setMetrics] = useState<ScoringMetricRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiGet<MetaResponse>("/api/meta"),
      apiGet<Kpis>("/api/kpis"),
      apiGet<ScoringKpis>("/api/scoring/kpis"),
      apiGet<ScoringMetricRow[]>("/api/scoring/metrics"),
    ])
      .then(([m, k, scoring, met]) => {
        setMeta(m);
        setKpis(k);
        setScoringKpis(scoring);
        setMetrics(met);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-10 co-text-muted">Chargement du pilotage ETL...</div>;

  const latest = meta?.latest_run;
  const pipeline = meta?.pipeline || [];

  return (
    <div className="space-y-5 p-4 lg:p-5">
      <section className="co-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="co-section-label">Pilotage technique</p>
            <h2 className="mt-1 text-xl font-bold leading-tight co-text-primary">Santé du pipeline, API et scoring métier.</h2>
            <p className="mt-1 text-sm co-text-dim">Suivi compact des tables SQLite, des runs ETL et des indicateurs opérationnels.</p>
          </div>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard icon={<ShieldCheck size={16} style={{ color: "#45DFB1" }} />} title="Statut API" value="Opérationnelle" subtitle="Connexion FastAPI / SQLite disponible" color="#45DFB1" />
        <StatCard icon={<Database size={16} style={{ color: "#0AD1C8" }} />} title="Tables publiées" value={fmtNumber(pipeline.length)} subtitle="Tables synchronisées dans SQLite" color="#0AD1C8" />
        <StatCard icon={<CalendarClock size={16} style={{ color: "#f59e0b" }} />} title="Dernier run" value={latest?.generated_at || "—"} subtitle={`Analyse ${fmtDate(latest?.analysis_date)} • Données ${fmtDate(latest?.data_max_date)}`} color="#f59e0b" />
        <StatCard icon={<Activity size={16} style={{ color: "#a78bfa" }} />} title="Références" value={fmtNumber(kpis?.total_references || 0)} subtitle="Inventaire analytique monitoré" color="#a78bfa" />
      </div>

      <section className="grid gap-4 md:grid-cols-4">
        <StatCard icon={<Target size={16} style={{ color: "#0AD1C8" }} />} title="Scoring" value={scoringKpis?.methode || "Règles"} subtitle="Priorité dormance et déstockage" color="#0AD1C8" />
        <StatCard icon={<Target size={16} style={{ color: "#45DFB1" }} />} title="Références scorées" value={fmtNumber(scoringKpis?.total_scored || 0)} subtitle="Références évaluées par règles métier" color="#45DFB1" />
        <StatCard icon={<Target size={16} style={{ color: "#f59e0b" }} />} title="Alertes dormance" value={fmtNumber(scoringKpis?.alertes_dormance || 0)} subtitle="Produits à traiter commercialement" color="#f59e0b" />
        <StatCard icon={<Target size={16} style={{ color: "#a78bfa" }} />} title="Score moyen" value={fmtProbability(scoringKpis?.score_dormance_moyen || 0)} subtitle="Priorité moyenne du catalogue" color="#a78bfa" />
      </section>

      {kpis && (
        <section className="co-card p-5">
          <div className="mb-4">
            <h3 className="text-base font-semibold tracking-tight co-text-primary">Santé globale backend</h3>
            <p className="mt-1 text-xs font-medium co-text-dim">Volumes principaux exposés côté API</p>
          </div>
          <div className="grid gap-3 md:grid-cols-4">
            {HEALTH_METRICS.map((metric) => (
              <div key={metric.key} className="rounded-xl p-4" style={{ border: "1px solid var(--border)", background: "var(--surface-subtle)" }}>
                <p className="text-xs co-text-dim">{metric.label}</p>
                <p className="mt-1 text-xl font-bold co-text-primary" style={{ fontFamily: "var(--font-mono)", color: metric.color }}>
                  {fmtNumber(Number(kpis[metric.key] || 0))}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="co-card p-5">
        <div className="mb-4">
          <h3 className="text-base font-semibold tracking-tight co-text-primary">Paramètres du scoring dormance</h3>
          <p className="mt-1 text-xs font-medium co-text-dim">Règles métier explicables : seuil, volume scoré et alertes actionnables.</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="co-table-head">
                {["Cible", "Méthode", "Paramètres", "Produits"].map((h) => <th key={h} className="co-th text-left">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {metrics.length === 0 ? (
                <tr><td colSpan={4} className="p-8 text-center co-text-dim">Aucune métrique disponible.</td></tr>
              ) : (
                metrics.map((m) => (
                  <tr key={`${m.Cible}-${m.Methode}`} className="co-table-row">
                    <td className="co-td font-semibold co-text-primary">{m.Cible}</td>
                    <td className="co-td">{m.Methode}</td>
                    <td className="co-td text-xs co-text-dim">
                      <div className="flex flex-wrap gap-3">{metricValue(m, "1")}{metricValue(m, "2")}{metricValue(m, "3")}</div>
                    </td>
                    <td className="co-td">{fmtNumber(m.Nb_Produits || 0)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <p className="mt-4 text-xs co-text-dim">
          Le scoring priorise les actions de déstockage avec des règles métier lisibles et contrôlables.
        </p>
      </section>
    </div>
  );
}
