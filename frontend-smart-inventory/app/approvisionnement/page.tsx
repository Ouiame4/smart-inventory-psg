"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BellRing, CalendarClock, ShieldAlert, PackageOpen } from "lucide-react";
import KpiCard from "@/components/KpiCard";
import StatusPill, { BoolPill } from "@/components/StatusPill";
import { apiGet, Produit } from "@/lib/api";
import { fmtNumber } from "@/lib/format";

function ActionCard({ title, subtitle, accent, children }: { title: string; subtitle: string; accent: string; children: React.ReactNode }) {
  return (
    <div className="co-card p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight co-text-primary">{title}</h2>
          <p className="mt-1 text-xs font-medium co-text-dim">{subtitle}</p>
        </div>
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border" style={{ borderColor: `${accent}30`, background: `${accent}15`, color: accent }}>
          <BellRing size={16} />
        </span>
      </div>
      {children}
    </div>
  );
}

function ProductMiniCard({ item, critical = false }: { item: Produit; critical?: boolean }) {
  return (
    <Link href={`/produits/${encodeURIComponent(item.Référence)}`} className="group block co-item p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p style={{ fontFamily: "var(--font-mono)" }} className={critical ? "text-xs font-semibold text-rose-400" : "text-xs font-semibold text-co-cyan"}>{item.Référence}</p>
          <p className="mt-1 text-sm font-semibold co-text-primary line-clamp-2">{item.Nom}</p>
        </div>
        {critical ? <BoolPill value={true} trueLabel="Critique" variant="danger" /> : <StatusPill label="Action" active variant="warning" />}
      </div>
      <div className="grid gap-2 text-xs co-text-dim md:grid-cols-3" style={{ fontFamily: "var(--font-mono)" }}>
        <span>Stock : <strong className="co-text-primary">{fmtNumber(item.Stock_Total)}</strong></span>
        <span>Couverture : <strong className="co-text-primary">{fmtNumber(item.Jours_Couverture)} j</strong></span>
        <span>Seuil : <strong className="co-text-primary">30 j</strong></span>
      </div>
    </Link>
  );
}

export default function ApprovisionnementPage() {
  const [ruptures, setRuptures] = useState<Produit[]>([]);
  const [critiques, setCritiques] = useState<Produit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiGet<Produit[]>("/api/alertes-ruptures"),
      apiGet<Produit[]>("/api/alertes-critiques-best-sellers"),
    ])
      .then(([r, c]) => {
        setRuptures(r);
        setCritiques(c);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Erreur API"))
      .finally(() => setLoading(false));
  }, []);

  const rupturesHorsBest = useMemo(
    () => ruptures.filter((item) => !critiques.some((c) => c.Référence === item.Référence)),
    [ruptures, critiques]
  );

  if (loading) return <div className="p-8 co-text-muted">Chargement du cockpit approvisionnement...</div>;
  if (error) return <div className="p-8 text-rose-400 bg-rose-500/10 rounded-2xl border border-rose-500/20">{error}</div>;

  return (
    <div className="space-y-5 p-4 lg:p-5">
      <section className="co-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="co-section-label">Approvisionnement</p>
            <h2 className="mt-1 text-xl font-bold leading-tight co-text-primary">Ruptures opérationnelles et priorités d’achat.</h2>
            <p className="mt-1 text-sm co-text-dim">La page se concentre sur les signaux fiables : stock, vitesse de vente, couverture et seuil critique de 30 jours.</p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <KpiCard title="Ruptures opérationnelles" value={fmtNumber(ruptures.length)} subtitle="Hors dormants et inactifs sans stock" color="#f43f5e" Icon={BellRing} />
        <KpiCard title="Best sellers critiques" value={fmtNumber(critiques.length)} subtitle="Priorité absolue à protéger" color="#f59e0b" Icon={ShieldAlert} />
        <KpiCard title="Autres ruptures" value={fmtNumber(rupturesHorsBest.length)} subtitle="Produits actifs sous seuil" color="#0AD1C8" Icon={PackageOpen} />
        <KpiCard title="Seuil critique" value="30 j" subtitle="Couverture minimale cible" color="#a78bfa" Icon={CalendarClock} />
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <ActionCard title="Best sellers critiques" subtitle="Rupture immédiate ou couverture inférieure au seuil" accent="#f43f5e">
          <div className="space-y-3">
            {critiques.length === 0 ? <div className="data-empty p-5 text-sm text-center">Aucune alerte critique.</div> : critiques.slice(0, 12).map((item) => <ProductMiniCard key={item.Référence} item={item} critical />)}
          </div>
        </ActionCard>

        <ActionCard title="Autres ruptures opérationnelles" subtitle="Produits actifs non dormants sous le seuil de couverture" accent="#0AD1C8">
          <div className="space-y-3">
            {rupturesHorsBest.length === 0 ? <div className="data-empty p-5 text-sm text-center">Aucune autre rupture opérationnelle.</div> : rupturesHorsBest.slice(0, 12).map((item) => <ProductMiniCard key={item.Référence} item={item} />)}
          </div>
        </ActionCard>
      </section>

      <section className="co-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-tight co-text-primary">Toutes les alertes rupture</h2>
            <p className="mt-1 text-xs font-medium co-text-dim">Triées par criticité et couverture</p>
          </div>
          <CalendarClock size={18} className="text-co-cyan" />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="co-table-head">
                {["Produit", "Classe", "Stock", "Couverture", "Seuil", "Statut"].map((h) => <th key={h} className="co-th text-left">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {ruptures.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center co-text-dim">Aucune alerte rupture.</td></tr>
              ) : (
                ruptures.map((item) => (
                  <tr key={item.Référence} className="co-table-row">
                    <td className="co-td">
                      <Link href={`/produits/${encodeURIComponent(item.Référence)}`} className="font-semibold co-text-primary hover:text-co-cyan">{item.Référence}</Link>
                      <p className="text-xs co-text-dim line-clamp-1">{item.Nom}</p>
                    </td>
                    <td className="co-td">{item.Classe}</td>
                    <td className="co-td">{fmtNumber(item.Stock_Total)}</td>
                    <td className="co-td">{fmtNumber(item.Jours_Couverture)} j</td>
                    <td className="co-td">30 j</td>
                    <td className="co-td"><StatusPill label="Action requise" active variant="warning" /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
