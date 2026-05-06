"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BadgeDollarSign, TrendingUp, Percent } from "lucide-react";
import KpiCard from "@/components/KpiCard";
import StatusPill, { BoolPill } from "@/components/StatusPill";
import { apiGet, Produit } from "@/lib/api";
import { fmtMad, fmtNumber, fmtPercentFromValue } from "@/lib/format";

// Mise à jour de la fonction pour refléter les nouvelles règles
function buildReason(item: Produit) {
  const parts: string[] = [];
  if (item.Jours_Depuis_Vente >= 120) parts.push("Obsolescence / faible rotation");
  if (item.Jours_Couverture >= 90) parts.push("Surstock");
  if (item.Tendance_Prix === "Hausse ↗") parts.push("Inflation achat");
  
  const remise = Number(item.Remise_Suggérée_Pct || 0) * 100;
  if (!parts.length && remise > 0) parts.push("Optimisation de l'écoulement");
  
  return parts.join(" • ");
}

export default function PricingPage() {
  const [inflation, setInflation] = useState<Produit[]>([]);
  const [catalog, setCatalog]     = useState<Produit[]>([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiGet<Produit[]>("/api/alertes-inflation"),
      apiGet<{ produits: Produit[] }>("/api/produits/tous?limite=1000&offset=0"),
    ])
      .then(([i, c]) => { setInflation(i); setCatalog(c.produits); })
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

  const topRemises = remises.slice(0, 20);

  if (loading) return <div className="p-8 flex items-center justify-center text-sm co-text-muted" style={{ fontFamily: "var(--font-mono)" }}>Chargement du pricing...</div>;
  if (error)   return <div className="p-8 text-rose-400 bg-rose-500/10 rounded-2xl border border-rose-500/20"><p className="font-semibold">Erreur de chargement</p><p className="mt-2 text-sm">{error}</p></div>;

  return (
    <div className="space-y-8 p-6">
      {/* Hero */}
      <section className="co-card p-8">
        <p className="co-section-label">Pricing intelligence</p>
        <h2 className="co-h2">Pilotez les remises avec une logique stock et inflation.</h2>
        <p className="co-desc">
          Cette vue met en avant les hausses prix achat et les remises les plus crédibles pour accélérer la rotation tout en surveillant la marge conservée.
        </p>
      </section>

      {/* KPIs */}
      <section className="grid gap-5 md:grid-cols-2">
        <KpiCard title="Produits inflation achat" value={fmtNumber(inflation.length)} subtitle="Prix achat revus à la hausse"         color="#f43f5e" Icon={TrendingUp} />
        <KpiCard title="Produits avec remise"      value={fmtNumber(remises.length)}  subtitle="Remise calculée par signaux stock"     color="#0AD1C8" Icon={Percent}   />
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        {/* Alertes inflation */}
        <div className="co-card p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold tracking-tight co-text-primary">Alertes inflation achat</h2>
              <p className="mt-1 text-xs font-medium co-text-dim">Références à surveiller côté marge</p>
            </div>
            <TrendingUp size={18} className="text-rose-400" />
          </div>
          <div className="space-y-3">
            {inflation.length === 0 ? (
              <div className="data-empty p-5 text-sm text-center">Aucune hausse fournisseur détectée.</div>
            ) : (
              inflation.map((item) => (
                <Link
                  href={`/produits/${encodeURIComponent(item.Référence)}`}
                  key={item.Référence}
                  className="block co-item co-hover-danger p-4"
                >
                  <div className="mb-2 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-rose-400" style={{ fontFamily: "var(--font-mono)" }}>{item.Référence}</p>
                      <p className="mt-1 text-sm font-semibold co-text-primary">{item.Nom}</p>
                    </div>
                    <BoolPill value={true} trueLabel="Inflation" variant="danger" />
                  </div>
                  <div className="grid gap-2 text-xs co-text-dim md:grid-cols-2" style={{ fontFamily: "var(--font-mono)" }}>
                    <span>Achat moyen : {fmtMad(item.Prix_Achat_Moyen)}</span>
                    <span>Dernier achat : {fmtMad(item.Prix_Achat_Dernier)}</span>
                    <span>Variation : <span className="text-rose-400">{fmtPercentFromValue(item.Variation_Prix_Achat_Pct, 1)}</span></span>
                    <span>Tendance : {item.Tendance_Prix}</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

        {/* Remises suggérées */}
        <div className="co-card p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold tracking-tight co-text-primary">Remises suggérées par produit</h2>
              <p className="mt-1 text-xs font-medium co-text-dim">Actions pricing les plus prioritaires</p>
            </div>
            <BadgeDollarSign size={18} className="text-co-mint" />
          </div>
          <div className="space-y-3">
            {topRemises.length === 0 ? (
              <div className="data-empty p-5 text-sm text-center">Aucune remise calculée.</div>
            ) : (
              topRemises.map((item) => {
                const isLoss = Number(item.Marge_Suggeree_Pct) < 0;
                const remisePct = Number(item.Remise_Suggérée_Pct || 0);
                
                // LA CORRECTION EST ICI : Fallback mathématique si la donnée manque
                const prixNormal = item.Prix_Vente_Base || (remisePct < 1 ? item.Prix_Vente_Suggere / (1 - remisePct) : 0);

                return (
                  <Link
                    href={`/produits/${encodeURIComponent(item.Référence)}`}
                    key={item.Référence}
                    className="block co-item co-hover-success p-4"
                  >
                    <div className="mb-2 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-co-mint" style={{ fontFamily: "var(--font-mono)" }}>{item.Référence}</p>
                        <p className="mt-1 text-sm font-semibold co-text-primary">{item.Nom}</p>
                      </div>
                      <StatusPill label={item.Remise_Suggérée} variant="success" active={true} />
                    </div>
                    <div className="grid gap-2 text-xs co-text-dim md:grid-cols-2" style={{ fontFamily: "var(--font-mono)" }}>
                      <span>Prix Normal : <del className="text-co-muted">{fmtMad(prixNormal)}</del></span>
                      <span className="text-co-mint font-semibold">Prix Suggéré : {fmtMad(item.Prix_Vente_Suggere)}</span>
                      <span>Marge restante : <span className={isLoss ? "text-rose-400" : "text-co-mint"}>{fmtPercentFromValue(item.Marge_Suggeree_Pct, 1)}</span></span>
                      <span>Stock à vider : {fmtNumber(item.Stock_Total)} u</span>
                    </div>
                    <div
                      className="mt-3 rounded-xl px-3 py-2 text-xs co-text-dim"
                      style={{ border: "1px solid var(--border)", background: "var(--surface-subtle)" }}
                    >
                      {buildReason(item)}
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      </section>
    </div>
  );
}