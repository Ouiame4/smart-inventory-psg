"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BadgeDollarSign, Percent, TrendingUp } from "lucide-react";
import KpiCard from "@/components/KpiCard";
import StatusPill, { BoolPill } from "@/components/StatusPill";
import { apiGet, Produit } from "@/lib/api";
import { fmtMad, fmtNumber, fmtPercentFromValue } from "@/lib/format";

function buildReason(item: Produit) {
  const parts: string[] = [];
  if (item.Jours_Depuis_Vente >= 120) parts.push("Faible rotation");
  if (item.Jours_Couverture >= 90) parts.push("Surstock");
  if (item.Tendance_Prix === "Hausse ↗") parts.push("Inflation achat");
  const remise = Number(item.Remise_Suggérée_Pct || 0) * 100;
  if (!parts.length && remise > 0) parts.push("Optimisation de l'écoulement");
  return parts.join(" • ");
}

function InflationCard({ item }: { item: Produit }) {
  const variation = Number(item.Variation_Prix_Achat_Pct || 0);
  return (
    <Link href={`/produits/${encodeURIComponent(item.Référence)}`} key={item.Référence} className="block co-item p-4">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold text-rose-400" style={{ fontFamily: "var(--font-mono)" }}>{item.Référence}</p>
            <StatusPill label="Inflation achat" active variant="danger" />
          </div>
          <p className="mt-1 text-sm font-semibold co-text-primary line-clamp-2">{item.Nom}</p>
        </div>
        <p className="text-lg font-bold text-rose-400" style={{ fontFamily: "var(--font-mono)" }}>{fmtPercentFromValue(variation)}</p>
      </div>
      <div className="grid gap-2 text-xs co-text-dim md:grid-cols-3" style={{ fontFamily: "var(--font-mono)" }}>
        <span>Coût moyen : <strong className="co-text-primary">{fmtMad(item.Prix_Achat_Moyen)}</strong></span>
        <span>Dernier coût : <strong className="co-text-primary">{fmtMad(item.Prix_Achat_Dernier)}</strong></span>
        <span>Tendance : <strong className="co-text-primary">{item.Tendance_Prix || "Hausse"}</strong></span>
      </div>
    </Link>
  );
}

function RemiseCard({ item }: { item: Produit }) {
  return (
    <Link href={`/produits/${encodeURIComponent(item.Référence)}`} key={item.Référence} className="block co-item p-4">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold text-co-cyan" style={{ fontFamily: "var(--font-mono)" }}>{item.Référence}</p>
            <BoolPill value={true} trueLabel={item.Remise_Suggérée || "Remise"} variant="warning" />
          </div>
          <p className="mt-1 text-sm font-semibold co-text-primary line-clamp-2">{item.Nom}</p>
        </div>
        <p className="text-lg font-bold text-amber-400" style={{ fontFamily: "var(--font-mono)" }}>
          {fmtPercentFromValue(item.Remise_Suggérée_Pct)}
        </p>
      </div>
      <div className="grid gap-2 text-xs co-text-dim md:grid-cols-3" style={{ fontFamily: "var(--font-mono)" }}>
        <span>Prix suggéré : <strong className="co-text-primary">{fmtMad(item.Prix_Vente_Suggere)}</strong></span>
        <span>Marge : <strong className="co-text-primary">{fmtPercentFromValue(item.Marge_Suggeree_Pct)}</strong></span>
        <span>Motif : <strong className="co-text-primary">{buildReason(item) || "Optimisation"}</strong></span>
      </div>
    </Link>
  );
}

export default function PricingPage() {
  const [inflation, setInflation] = useState<Produit[]>([]);
  const [catalog, setCatalog] = useState<Produit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiGet<Produit[]>("/api/alertes-inflation"),
      apiGet<{ produits: Produit[] }>("/api/produits/tous?limite=20000&offset=0"),
    ])
      .then(([i, c]) => {
        setInflation(i);
        setCatalog(c.produits || []);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Erreur API"))
      .finally(() => setLoading(false));
  }, []);

  const remises = useMemo(
    () =>
      catalog
        .filter((item) => Number(item.Remise_Suggérée_Pct || 0) > 0)
        .sort((a, b) => Number(b.Remise_Suggérée_Pct || 0) - Number(a.Remise_Suggérée_Pct || 0)),
    [catalog]
  );

  const topRemises = remises.slice(0, 30);
  const potentiel = useMemo(
    () => remises.reduce((sum, item) => sum + Number(item.Gain_Tresorerie_Estime || 0), 0),
    [remises]
  );

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center text-sm co-text-muted" style={{ fontFamily: "var(--font-mono)" }}>
        Chargement du pricing...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 text-rose-400 bg-rose-500/10 rounded-2xl border border-rose-500/20">
        <p className="font-semibold">Erreur de chargement</p>
        <p className="mt-2 text-sm">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5 p-4 lg:p-5">
      <section className="co-card p-5">
        <p className="co-section-label">Pricing intelligence</p>
        <h2 className="mt-1 text-xl font-bold leading-tight co-text-primary">Inflation achat et remises suggérées.</h2>
        <p className="mt-1 text-sm co-text-dim">
          Cette page reste concentrée sur les décisions prix : hausse des coûts fournisseurs, prix de vente suggérés et remises Cost-Plus.
        </p>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <KpiCard title="Produits inflation achat" value={fmtNumber(inflation.length)} subtitle="Dernier coût supérieur au coût moyen" color="#f43f5e" Icon={TrendingUp} />
        <KpiCard title="Produits avec remise" value={fmtNumber(remises.length)} subtitle="Remise calculée par signaux stock" color="#0AD1C8" Icon={Percent} />
        <KpiCard title="Potentiel trésorerie" value={fmtMad(potentiel)} subtitle="Gain estimé par remises suggérées" color="#45DFB1" Icon={BadgeDollarSign} />
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <div className="co-card p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight co-text-primary">Produits inflation achat</h2>
              <p className="mt-1 text-xs font-medium co-text-dim">Références dont le dernier coût d'achat dépasse le coût moyen historique</p>
            </div>
            <TrendingUp size={18} className="text-rose-400" />
          </div>
          <div className="space-y-3">
            {inflation.length === 0 ? (
              <div className="data-empty p-5 text-sm text-center">Aucune référence en inflation achat.</div>
            ) : (
              inflation.map((item) => <InflationCard key={item.Référence} item={item} />)
            )}
          </div>
        </div>

        <div className="co-card p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight co-text-primary">Top remises suggérées</h2>
              <p className="mt-1 text-xs font-medium co-text-dim">Remises Cost-Plus les plus fortes, triées par priorité prix</p>
            </div>
            <BadgeDollarSign size={18} className="text-co-cyan" />
          </div>
          <div className="space-y-3">
            {topRemises.length === 0 ? (
              <div className="data-empty p-5 text-sm text-center">Aucune remise suggérée.</div>
            ) : (
              topRemises.map((item) => <RemiseCard key={item.Référence} item={item} />)
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
