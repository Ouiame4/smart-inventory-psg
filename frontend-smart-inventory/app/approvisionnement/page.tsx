"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BellRing, CalendarClock, ShieldAlert, ShoppingBag } from "lucide-react";
import KpiCard from "@/components/KpiCard";
import StatusPill, { BoolPill } from "@/components/StatusPill";
import { apiGet, Produit } from "@/lib/api";
import { fmtNumber, asBool } from "@/lib/format";

function ActionCard({
  title,
  subtitle,
  accent,
  children,
}: {
  title: string;
  subtitle: string;
  accent: string;
  children: React.ReactNode;
}) {
  return (
    <div className="co-card p-6">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight co-text-primary">{title}</h2>
          <p className="mt-1 text-xs font-medium co-text-dim">{subtitle}</p>
        </div>
        <span
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors duration-200"
          style={{ borderColor: `${accent}30`, background: `${accent}15`, color: accent }}
        >
          <BellRing size={16} />
        </span>
      </div>
      {children}
    </div>
  );
}

export default function ApprovisionnementPage() {
  const [ruptures, setRuptures]   = useState<Produit[]>([]);
  const [critiques, setCritiques] = useState<Produit[]>([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiGet<Produit[]>("/api/alertes-ruptures"),
      apiGet<Produit[]>("/api/alertes-critiques-best-sellers"),
    ])
      .then(([r, c]) => { setRuptures(r); setCritiques(c); })
      .catch((e) => setError(e instanceof Error ? e.message : "Erreur API"))
      .finally(() => setLoading(false));
  }, []);

  const achatsADeclencher = useMemo(
    () => ruptures.filter((item) => asBool(item.Commande_Aujourdhui)),
    [ruptures]
  );

  if (loading) return <div className="p-8 co-text-muted">Chargement du cockpit approvisionnement...</div>;
  if (error)   return <div className="p-8 text-rose-400 bg-rose-500/10 rounded-2xl border border-rose-500/20">{error}</div>;

  return (
    <div className="space-y-8 p-6">
      <section className="co-card p-8">
        <p className="co-section-label">Cockpit approvisionnement</p>
        <h2 className="co-h2">Anticipez les ruptures avant qu'elles ne dégradent le service.</h2>
        <p className="co-desc">
          Cette vue priorise les références à réapprovisionner en combinant criticité best seller, couverture et date de commande idéale.
        </p>
      </section>

      <section className="grid gap-5 md:grid-cols-3">
        <KpiCard title="Alertes rupture"      value={fmtNumber(ruptures.length)}         subtitle="Stock nul ou couverture faible"   color="#f43f5e" Icon={BellRing}   />
        <KpiCard title="Best sellers critiques" value={fmtNumber(critiques.length)}      subtitle="Priorité absolue à protéger"      color="#f59e0b" Icon={ShieldAlert} />
        <KpiCard title="Achats à déclencher"  value={fmtNumber(achatsADeclencher.length)} subtitle="Date idéale atteinte"            color="#0AD1C8" Icon={ShoppingBag} />
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <ActionCard title="Notifications best sellers critiques" subtitle="Rupture immédiate ou couverture inférieure au seuil" accent="#f43f5e">
          <div className="space-y-3">
            {critiques.length === 0 ? (
              <div className="data-empty p-5 text-sm text-center">Aucune alerte critique.</div>
            ) : (
              critiques.map((item) => (
                <Link
                  href={`/produits/${encodeURIComponent(item.Référence)}`}
                  key={item.Référence}
                  className="group block co-item co-hover-danger p-4"
                >
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div>
                      <p style={{ fontFamily: "var(--font-mono)" }} className="text-xs font-semibold text-rose-400">{item.Référence}</p>
                      <p className="mt-1 text-sm font-semibold co-text-primary">{item.Nom}</p>
                    </div>
                    <BoolPill value={true} trueLabel="Critique" variant="danger" />
                  </div>
                  <div className="grid gap-2 text-xs co-text-dim md:grid-cols-2">
                    <span>Stock : {fmtNumber(item.Stock_Total)}</span>
                    <span>Couverture : {fmtNumber(item.Jours_Couverture)} j</span>
                    <span>Vitesse : {item.Vitesse_Vente_Jour?.toFixed(2) || "0.00"}/j</span>
                    <span>Date achat : {item.Date_Commande_Ideale}</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </ActionCard>

        <ActionCard title="Plan de commande" subtitle="Commandes à arbitrer selon la date idéale et la classe produit" accent="#f59e0b">
          <div className="space-y-3">
            {ruptures.length === 0 ? (
              <div className="data-empty p-5 text-sm text-center">Aucun besoin d'achat détecté.</div>
            ) : (
              ruptures.map((item) => (
                <Link
                  href={`/produits/${encodeURIComponent(item.Référence)}`}
                  key={item.Référence}
                  className="group block co-item co-hover-warning p-4"
                >
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div>
                      <p style={{ fontFamily: "var(--font-mono)" }} className="text-xs font-semibold text-amber-400">{item.Référence}</p>
                      <p className="mt-1 text-sm font-semibold co-text-primary">{item.Nom}</p>
                    </div>
                    {asBool(item.Commande_Aujourdhui) ? (
                      <BoolPill value={true} trueLabel={item.Statut_Commande || "Commander"} variant="warning" />
                    ) : (
                      <StatusPill classe={item.Classe} />
                    )}
                  </div>
                  <div className="grid gap-2 text-xs co-text-dim md:grid-cols-2">
                    <span>Couverture : {fmtNumber(item.Jours_Couverture)} j</span>
                    <span>Date idéale : {item.Date_Commande_Ideale}</span>
                    <span>Remise suggérée : {item.Remise_Suggérée}</span>
                    <span>Critique BS : {asBool(item.Alerte_Critique_BestSeller) ? "Oui" : "Non"}</span>
                  </div>
                  <div
                    className="mt-3 inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[11px] font-medium co-text-dim"
                    style={{ border: "1px solid var(--border)", background: "var(--surface-subtle)" }}
                  >
                    <CalendarClock size={12} />
                    {item.Statut_Commande || "Pas d'achat"}
                  </div>
                </Link>
              ))
            )}
          </div>
        </ActionCard>
      </section>
    </div>
  );
}