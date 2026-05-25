"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Target, Database, PackagePlus, ShieldAlert } from "lucide-react";
import KpiCard from "@/components/KpiCard";
import StatusPill, { BoolPill } from "@/components/StatusPill";
import { apiGet, ScoringKpis, DormanceScoringRow } from "@/lib/api";
import { asBool, cleanClasseLabel, fmtNumber, fmtProbability, riskColor } from "@/lib/format";

function isDormantAlready(item: DormanceScoringRow): boolean {
  return cleanClasseLabel(item.Classe) === "Dormant" || Number(item.Unites_365j || 0) === 0;
}

function isBestSellerActive(item: DormanceScoringRow): boolean {
  return cleanClasseLabel(item.Classe) === "Best Seller" && Number(item.Unites_365j || 0) > 0;
}

function isPreventiveDormanceRisk(item: DormanceScoringRow): boolean {
  return (
    asBool(item.Alerte_Dormance_Metier) &&
    item.Segment_Dormance_Metier === "Slow moving à traiter" &&
    !isBestSellerActive(item) &&
    Number(item.Stock_Total || 0) > 0
  );
}

function formatScoringMetricValue(label: unknown, value: unknown): string {
  const labelText = String(label || "").toLowerCase();
  const n = Number(value || 0);

  if (labelText.includes("référence") || labelText.includes("reference") || labelText.includes("alerte") || labelText.includes("produit")) {
    return fmtNumber(n);
  }

  if (labelText.includes("score") || labelText.includes("seuil") || labelText.includes("taux")) {
    return fmtProbability(n);
  }

  return Number.isFinite(n) ? n.toFixed(3) : String(value ?? "—");
}

function DormanceRiskRow({ item, mode }: { item: DormanceScoringRow; mode: "preventive" | "confirmed" }) {
  const color = riskColor(item.Score_Dormance_Metier);
  const label = mode === "preventive" ? "Slow moving prioritaire" : "Dormance confirmée";

  return (
    <Link key={item.Référence} href={`/produits/${encodeURIComponent(item.Référence)}`} className="block co-item p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold" style={{ color, fontFamily: "var(--font-mono)" }}>{item.Référence}</p>
            {mode === "preventive" ? (
              <StatusPill label={label} active variant="warning" />
            ) : (
              <BoolPill value trueLabel={label} variant="danger" />
            )}
          </div>
          <p className="text-sm font-semibold co-text-primary line-clamp-2">{item.Nom}</p>
          <p className="mt-2 text-xs co-text-dim">{item.Action_Dormance_Metier}</p>
          <p className="mt-1 text-[11px] co-text-dim">
            Classe actuelle : <strong>{cleanClasseLabel(item.Classe)}</strong> • Stock : <strong>{fmtNumber(item.Stock_Total)}</strong> • Inactivité : <strong>{fmtNumber(item.Jours_Depuis_Vente)} j</strong>
          </p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold" style={{ color, fontFamily: "var(--font-mono)" }}>{fmtProbability(item.Score_Dormance_Metier)}</p>
          <p className="text-xs co-text-dim">{item.Niveau_Priorite_Dormance}</p>
          <p className="text-[11px] co-text-dim">Score {fmtProbability(item.Score_Dormance_Metier)}</p>
          {asBool(item.Alerte_Dormance_Metier) && <p className="mt-1 text-[11px] font-semibold text-amber-400">Alerte active</p>}
        </div>
      </div>
    </Link>
  );
}

export default function ScoringPage() {
  const [kpis, setKpis] = useState<ScoringKpis | null>(null);
  const [dormances, setDormances] = useState<DormanceScoringRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiGet<ScoringKpis>("/api/scoring/kpis"),
      apiGet<DormanceScoringRow[]>("/api/scoring/dormance?limite=20000"),
    ])
      .then(([k, d]) => {
        setKpis(k);
        setDormances(d);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Erreur API"))
      .finally(() => setLoading(false));
  }, []);

  const alertes = useMemo(
    () => dormances.filter((item) => asBool(item.Alerte_Dormance_Metier)),
    [dormances]
  );

  const slowPrioritaires = useMemo(
    () => alertes.filter(isPreventiveDormanceRisk),
    [alertes]
  );

  const dormancesConfirmees = useMemo(
    () => alertes.filter((item) => item.Segment_Dormance_Metier === "Dormance confirmée"),
    [alertes]
  );

  if (loading) return <div className="p-8 co-text-muted">Chargement du cockpit scoring...</div>;
  if (error) return <div className="p-8 text-rose-400 bg-rose-500/10 rounded-2xl border border-rose-500/20">{error}</div>;

  const metric = kpis?.scoring_metrics?.[0];

  return (
    <div className="space-y-5 p-4 lg:p-5">
      <section className="co-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="co-section-label">Scoring dormance</p>
            <h2 className="mt-1 text-xl font-bold leading-tight co-text-primary">Dormance, slow moving et priorités de déstockage.</h2>
            <p className="mt-1 text-sm co-text-dim">Une méthode métier explicable : stock, inactivité, classe Pareto et valeur immobilisée.</p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <KpiCard title="Références scorées" value={fmtNumber(kpis?.total_scored || 0)} subtitle="Catalogue évalué par règles métier" color="#0AD1C8" Icon={Target} />
        <KpiCard title="Slow moving prioritaire" value={fmtNumber(slowPrioritaires.length)} subtitle="Non dormants avec stock" color="#f59e0b" Icon={ShieldAlert} />
        <KpiCard title="Dormance confirmée" value={fmtNumber(dormancesConfirmees.length)} subtitle="Déjà dormants, à prioriser" color="#f43f5e" Icon={PackagePlus} />
        <KpiCard title="Score moyen" value={fmtProbability(kpis?.score_dormance_moyen || 0)} subtitle="Priorité moyenne du catalogue" color="#a78bfa" Icon={Database} />
      </section>


      <section className="grid gap-4 xl:grid-cols-2">
        <div className="co-card p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold tracking-tight co-text-primary">Slow moving prioritaire</h2>
            <p className="mt-1 text-xs font-medium co-text-dim">Produits non dormants avec stock disponible à traiter avant dormance complète</p>
          </div>
          <div className="space-y-3">
            {slowPrioritaires.length === 0 ? (
              <div className="data-empty p-5 text-sm text-center">Aucune priorité slow moving détectée.</div>
            ) : (
              slowPrioritaires.slice(0, 15).map((item) => <DormanceRiskRow key={item.Référence} item={item} mode="preventive" />)
            )}
          </div>
        </div>

        <div className="co-card p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold tracking-tight co-text-primary">Dormance confirmée</h2>
            <p className="mt-1 text-xs font-medium co-text-dim">Produits déjà dormants, priorisés par le score métier</p>
          </div>
          <div className="space-y-3">
            {dormancesConfirmees.length === 0 ? (
              <div className="data-empty p-5 text-sm text-center">Aucune dormance confirmée dans les alertes métier.</div>
            ) : (
              dormancesConfirmees.slice(0, 15).map((item) => <DormanceRiskRow key={item.Référence} item={item} mode="confirmed" />)
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
