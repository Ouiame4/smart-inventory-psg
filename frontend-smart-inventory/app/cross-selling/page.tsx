"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PackagePlus, ShoppingCart, Sparkles } from "lucide-react";
import KpiCard from "@/components/KpiCard";
import { BoolPill } from "@/components/StatusPill";
import { apiGet, PairesRow, Produit } from "@/lib/api";
import { fmtNumber, fmtPercentFromRatio } from "@/lib/format";

export default function CrossSellingPage() {
  const [paires, setPaires]   = useState<PairesRow[]>([]);
  const [kitting, setKitting] = useState<Produit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const [pairesData, kittingData] = await Promise.all([
          apiGet<PairesRow[]>("/api/cross-selling?limite=30"),
          apiGet<Produit[]>("/api/ne-pas-vendre-seul"),
        ]);
        setPaires(pairesData);
        setKitting(kittingData);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Erreur API");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <div className="p-8 co-text-muted">Chargement du cross-selling...</div>;
  if (error)   return <div className="p-8 text-rose-400 bg-rose-500/10 rounded-2xl border border-rose-500/20">{error}</div>;

  return (
    <div className="space-y-5 p-4 lg:p-5">
      <section className="co-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="co-section-label">Cross-selling & kitting</p>
            <h2 className="mt-1 text-xl font-bold leading-tight co-text-primary">Paires fréquentes et packs obligatoires.</h2>
            <p className="mt-1 text-sm co-text-dim">Transformez les corrélations panier en actions commerciales simples.</p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <KpiCard title="Paires fréquentes"  value={fmtNumber(paires.length)}  subtitle="Associations détectées dans les paniers" color="#0AD1C8" Icon={ShoppingCart} />
        <KpiCard title="Pack obligatoire"   value={fmtNumber(kitting.length)} subtitle="Produits à vendre avec complément"        color="#f59e0b" Icon={PackagePlus}  />
      </section>

      {/* Paires fréquentes */}
      <section className="co-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-tight co-text-primary">Paires fréquentes à pousser</h2>
            <p className="mt-1 text-xs font-medium co-text-dim">Lecture commerciale des paniers les plus récurrents</p>
          </div>
          <Sparkles size={18} className="text-co-cyan" />
        </div>
        <div className="space-y-3">
          {paires.length === 0 ? (
            <div className="data-empty p-5 text-sm text-center">Aucune paire significative détectée.</div>
          ) : (
            paires.map((item, index) => (
              <div
                key={`${item["Référence A"]}-${item["Référence B"]}`}
                className="co-item co-hover-brand p-5"
              >
                <div className="mb-3 flex flex-wrap items-center gap-3 text-xs co-text-dim">
                  <span className="rounded-full px-2.5 py-1 font-semibold co-text-muted"
                    style={{ fontFamily: "var(--font-mono)", fontSize: "0.75rem", border: "1px solid var(--border)", background: "var(--surface)" }}>
                    #{index + 1}
                  </span>
                  <span>Fréquence {fmtNumber(item.Fréquence)}</span>
                  <span>Lift {item.Lift?.toFixed(2) || "0.00"}</span>
                  <span>Confiance A→B {fmtPercentFromRatio(item["Confiance A->B"])}</span>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {(["A", "B"] as const).map((side) => (
                    <Link
                      key={side}
                      href={`/produits/${encodeURIComponent(item[`Référence ${side}`])}`}
                      className="co-item co-hover-brand p-4"
                    >
                      <p className="text-xs font-semibold text-co-cyan" style={{ fontFamily: "var(--font-mono)" }}>{item[`Référence ${side}`]}</p>
                      <p className="mt-1 text-sm font-semibold co-text-primary">{item[`Nom ${side}`] || `Produit ${side}`}</p>
                    </Link>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Produits à ne pas vendre seuls */}
      <section className="co-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-tight co-text-primary">Produits à ne pas vendre seuls</h2>
            <p className="mt-1 text-xs font-medium co-text-dim">Contrôle des accessoires et éléments packagés</p>
          </div>
          <PackagePlus size={18} className="text-amber-400" />
        </div>
        <div className="space-y-3">
          {kitting.length === 0 ? (
            <div className="data-empty p-5 text-sm text-center">Aucun produit kitting détecté.</div>
          ) : (
            kitting.map((item) => (
              <Link
                href={`/produits/${encodeURIComponent(item.Référence)}`}
                key={item.Référence}
                className="block co-item co-hover-warning p-4"
              >
                <div className="mb-2 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-amber-400" style={{ fontFamily: "var(--font-mono)" }}>{item.Référence}</p>
                    <p className="mt-1 text-sm font-semibold co-text-primary">{item.Nom}</p>
                  </div>
                  <BoolPill value={true} trueLabel="Pack obligatoire" variant="warning" />
                </div>
                <div className="grid gap-2 text-xs co-text-dim md:grid-cols-2">
                  <span>{item.Raison_Ne_Pas_Vendre_Seul || "Produit accessoire"}</span>
                  <span>Remise : {item.Remise_Suggérée}</span>
                </div>
              </Link>
            ))
          )}
        </div>
      </section>
    </div>
  );
}