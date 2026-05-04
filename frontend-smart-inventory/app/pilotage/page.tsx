"use client";

import { useEffect, useState } from "react";
import { Activity, CalendarClock, Database, ShieldCheck } from "lucide-react";
import { apiGet, Kpis, MetaResponse } from "@/lib/api";
import { fmtDate, fmtNumber } from "@/lib/format";

function StatCard({
  icon,
  title,
  value,
  subtitle,
  color,
}: {
  icon: React.ReactNode;
  title: string;
  value: string;
  subtitle: string;
  color: string;
}) {
  return (
    <div className="co-card p-5 relative overflow-hidden group">
      <div
        className="pointer-events-none absolute -right-4 -top-4 h-16 w-16 rounded-full blur-2xl opacity-10 transition-opacity duration-300 group-hover:opacity-20"
        style={{ background: color }}
      />
      <div className="mb-3 flex items-center gap-2">
        {icon}
        <p className="co-section-label">{title}</p>
      </div>
      <p className="text-xl font-bold co-text-primary">{value}</p>
      <p className="mt-1 text-xs leading-5 co-text-dim">{subtitle}</p>
    </div>
  );
}

const HEALTH_METRICS = [
  { key: "total_references",       label: "Références",           color: "#0AD1C8" },
  { key: "best_sellers",           label: "Best Sellers",         color: "#80ED99" },
  { key: "alertes_rupture",        label: "Alertes rupture",      color: "#f43f5e" },
  { key: "bundles_ia",             label: "Bundles IA",           color: "#0AD1C8" },
  { key: "paires_cross_selling",   label: "Paires cross-selling", color: "#45DFB1" },
  { key: "produits_kitting",       label: "Produits kitting",     color: "#f59e0b" },
  { key: "alertes_inflation",      label: "Alertes inflation",    color: "#f43f5e" },
  { key: "dormants",               label: "Dormants",             color: "#14919B" },
] as const;

export default function PilotagePage() {
  const [meta, setMeta]       = useState<MetaResponse | null>(null);
  const [kpis, setKpis]       = useState<Kpis | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([apiGet<MetaResponse>("/api/meta"), apiGet<Kpis>("/api/kpis")])
      .then(([m, k]) => { setMeta(m); setKpis(k); })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-10 co-text-muted">Chargement du pilotage ETL...</div>;

  const latest   = meta?.latest_run;
  const pipeline = meta?.pipeline || [];

  return (
    <div className="space-y-8 p-6">
      {/* Hero */}
      <section className="co-card p-8">
        <p className="co-section-label">Pilotage technique</p>
        <h2 className="co-h2">Surveillez la santé du pipeline et la fraîcheur des données.</h2>
        <p className="co-desc">
          Ce cockpit confirme la disponibilité des tables, des runs ETL et des volumes publiés côté API.
        </p>
      </section>

      {/* Status cards */}
      <div className="grid gap-5 md:grid-cols-4">
        <StatCard
          icon={<ShieldCheck size={16} style={{ color: "#45DFB1" }} />}
          title="Statut API"
          value="Opérationnelle"
          subtitle="Connexion FastAPI / SQLite disponible"
          color="#45DFB1"
        />
        <StatCard
          icon={<Database size={16} style={{ color: "#0AD1C8" }} />}
          title="Tables publiées"
          value={fmtNumber(pipeline.length)}
          subtitle="Tables synchronisées dans SQLite"
          color="#0AD1C8"
        />
        <StatCard
          icon={<CalendarClock size={16} style={{ color: "#f59e0b" }} />}
          title="Dernier run"
          value={latest?.generated_at || "—"}
          subtitle={`Analyse ${fmtDate(latest?.analysis_date)} • Données ${fmtDate(latest?.data_max_date)}`}
          color="#f59e0b"
        />
        <StatCard
          icon={<Activity size={16} style={{ color: "#a78bfa" }} />}
          title="Références"
          value={fmtNumber(kpis?.total_references || 0)}
          subtitle="Inventaire analytique monitoré"
          color="#a78bfa"
        />
      </div>

      {/* Santé globale */}
      {kpis && (
        <section className="co-card p-6">
          <div className="mb-5">
            <h3 className="text-base font-semibold tracking-tight co-text-primary">Santé globale backend</h3>
            <p className="mt-1 text-xs font-medium co-text-dim">Vue synthétique des grands volumes métier</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {HEALTH_METRICS.map(({ key, label, color }) => (
              <div
                key={key}
                className="co-item p-4 relative overflow-hidden group"
                style={{ borderRadius: "0.75rem" }}
              >
                <div
                  className="pointer-events-none absolute -right-3 -bottom-3 h-12 w-12 rounded-full blur-xl opacity-15 group-hover:opacity-25 transition-opacity duration-300"
                  style={{ background: color }}
                />
                <p className="co-section-label">{label}</p>
                <p
                  className="mt-3 text-2xl font-bold co-text-primary"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {fmtNumber(Number(kpis[key as keyof Kpis] || 0))}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pipeline metadata table */}
      <section className="co-card overflow-hidden">
        <div className="px-6 py-4" style={{ borderBottom: "1px solid var(--border)" }}>
          <h3 className="text-base font-semibold tracking-tight co-text-primary">pipeline_metadata</h3>
          <p className="mt-1 text-xs font-medium co-text-dim">Inventaire des tables publiées pour le frontend</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="co-table-head">
                {["Table SQLite", "Source key", "Lignes", "Generated at"].map((h) => (
                  <th key={h} className="co-th">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pipeline.map((row, idx) => (
                <tr key={`${row.table_name}-${idx}`} className="co-tr">
                  <td className="co-td font-semibold text-co-cyan" style={{ fontFamily: "var(--font-mono)", fontSize: "0.75rem" }}>{row.table_name}</td>
                  <td className="co-td">{row.source_key}</td>
                  <td className="co-td font-semibold co-text-primary" style={{ fontFamily: "var(--font-mono)" }}>{fmtNumber(Number(row.row_count || 0))}</td>
                  <td className="co-td co-text-dim" style={{ fontFamily: "var(--font-mono)", fontSize: "0.75rem" }}>{row.generated_at}</td>
                </tr>
              ))}
              {pipeline.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-sm co-text-muted">Aucune métadonnée trouvée.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}