"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, ChevronRight, Filter, PackageOpen, TrendingUp, TrendingDown } from "lucide-react";
import StatusPill, { BoolPill } from "@/components/StatusPill";
import { apiGet, Produit, ProduitsResponse } from "@/lib/api";
import { cleanClasseLabel, fmtMad, fmtNumber, fmtPercentFromValue, asBool } from "@/lib/format";

const CLASSES = ["Tous", "Best Seller", "Normal", "Slow Moving", "Dormant"];

function MargeBadge({ marge }: { marge: number | undefined | null }) {
  if (marge == null || isNaN(marge)) return null;
  const pct    = Math.round(marge * 100);
  const isLoss = pct < 0;
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
      isLoss
        ? "bg-rose-500/10 text-rose-400 ring-1 ring-rose-500/20"
        : "bg-co-mint/10 text-co-mint ring-1 ring-co-mint/20"
    }`} style={{ fontFamily: "var(--font-mono)" }}>
      {isLoss ? <TrendingDown size={9} className="shrink-0" /> : <TrendingUp size={9} className="shrink-0" />}
      {isLoss ? "" : "+"}{pct}% marge
    </span>
  );
}

function formatDate(dateStr: string | undefined | null) {
  if (!dateStr) return "—";
  return String(dateStr).split(" ")[0].split("T")[0];
}

export default function CataloguePage() {
  const router = useRouter();
  const [items, setItems]     = useState<Produit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);
  const [search, setSearch]   = useState("");
  const [classe, setClasse]   = useState("Tous");

  useEffect(() => {
    apiGet<ProduitsResponse>("/api/produits/tous?limite=1500&offset=0")
      .then((data) => setItems(data.produits))
      .catch((e) => setError(e instanceof Error ? e.message : "Erreur API"))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(
    () => items.filter((item) => {
      const term = search.trim().toLowerCase();
      const matchSearch = !term || item.Référence.toLowerCase().includes(term) || item.Nom.toLowerCase().includes(term);
      const matchClasse = classe === "Tous" || cleanClasseLabel(item.Classe) === classe;
      return matchSearch && matchClasse;
    }),
    [items, search, classe]
  );

  if (loading) return (
    <div className="flex h-64 items-center justify-center text-sm co-text-muted" style={{ fontFamily: "var(--font-mono)" }}>
      Chargement du catalogue...
    </div>
  );

  if (error) return (
    <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 p-6 text-rose-400">
      <p className="font-semibold">Erreur de chargement</p>
      <p className="mt-2 text-sm">{error}</p>
    </div>
  );

  return (
    <div className="space-y-8 p-6">
      {/* Hero */}
      <section className="co-card p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="co-section-label">Catalogue intelligent</p>
            <h2 className="co-h2">Explorez chaque référence avec ses signaux stock, ventes et pricing.</h2>
            <p className="co-desc">
              La lecture catalogue devient une expérience analytique : rotation, couverture, statut commande et{" "}
              <span className="text-co-cyan font-semibold">prix de vente suggéré</span> sont visibles en un coup d'œil.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="metric-chip">
              <PackageOpen size={13} className="text-co-cyan" />
              {fmtNumber(filtered.length)} produit(s) visibles
            </span>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-6 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="relative w-full xl:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 co-text-dim" size={16} />
            <input
              type="text"
              placeholder="Rechercher une référence ou un nom..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="co-input w-full pl-9 pr-4 py-3"
            />
          </div>
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-xl px-3 py-3 text-sm co-text-dim"
              style={{ border: "1px solid var(--border)", background: "var(--surface)" }}>
              <Filter size={15} />
              Filtre classe
            </div>
            <select
              value={classe}
              onChange={(e) => setClasse(e.target.value)}
              className="co-select px-4 py-3"
            >
              {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
      </section>

      {/* Table */}
      <div className="co-table-shell co-card rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="co-table-head">
                {[
                  ["Produit",          "left"],
                  ["Catégorie",        "left"],
                  ["Dernière vente",   "left"],
                  ["Ventes / vitesse", "left"],
                  ["Stock / couverture","left"],
                  ["Commande idéale",  "left"],
                  ["Statut achat",     "left"],
                  ["Tendance prix",    "left"],
                  ["Pricing suggéré",  "right"],
                  ["",                 "left"],
                ].map(([h, align]) => (
                  <th key={h} className={`co-th ${align === "right" ? "co-th-right" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-10 text-center text-sm co-text-muted">
                    Aucun produit ne correspond à votre recherche.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr
                    key={item.Référence}
                    onClick={() => router.push(`/produits/${encodeURIComponent(item.Référence)}`)}
                    className="co-tr cursor-pointer"
                  >
                    <td className="co-td">
                      <div className="text-xs font-semibold text-co-cyan" style={{ fontFamily: "var(--font-mono)" }}>{item.Référence}</div>
                      <div className="mt-1 max-w-[240px] truncate text-sm font-semibold co-text-primary" title={item.Nom}>{item.Nom}</div>
                    </td>
                    <td className="co-td">
                      <div className="text-xs co-text-dim">{item.Catégorie}</div>
                      <div className="mt-2"><StatusPill classe={item.Classe} /></div>
                    </td>
                    
                    {/* Colonne Dernière vente */}
                    <td className="co-td">
                      <div className="font-medium co-text-primary" style={{ fontFamily: "var(--font-mono)" }}>
                        {formatDate(item.Derniere_Vente)}
                      </div>
                      <div className="mt-1 text-xs co-text-dim">
                        Inactif : {fmtNumber(item.Jours_Depuis_Vente)} j
                      </div>
                    </td>

                    <td className="co-td">
                      <div className="font-medium co-text-primary" style={{ fontFamily: "var(--font-mono)" }}>{fmtNumber(item.Unites_365j)}</div>
                      <div className="mt-1 text-xs co-text-dim">Vitesse {item.Vitesse_Vente_Jour?.toFixed(2) || "0.00"}/j</div>
                    </td>
                    <td className="co-td">
                      <div className="font-medium co-text-primary" style={{ fontFamily: "var(--font-mono)" }}>{fmtNumber(item.Stock_Total)} u</div>
                      <div className="mt-1 text-xs co-text-dim">Couverture {fmtNumber(item.Jours_Couverture)} j</div>
                    </td>
                    <td className="co-td">{item.Date_Commande_Ideale || "—"}</td>
                    <td className="co-td">
                      {asBool(item.Commande_Aujourdhui) ? (
                        <BoolPill value={true} trueLabel={item.Statut_Commande || "Commander"} variant="warning" />
                      ) : (
                        <StatusPill label={item.Statut_Commande || "Pas d'achat"} active={item.Statut_Commande !== "Pas d'achat requis"} variant="neutral" />
                      )}
                    </td>
                    <td className="co-td">
                      <div>{item.Tendance_Prix || "Stable"}</div>
                      <div className="mt-1 text-xs co-text-dim">{fmtPercentFromValue(item.Variation_Prix_Achat_Pct, 1)}</div>
                    </td>
                    <td className="co-td text-right">
                      {item.Prix_Vente_Suggere ? (
                        <div className="space-y-1.5">
                          <div className="font-bold text-co-mint" style={{ fontFamily: "var(--font-mono)", fontSize: "0.875rem" }}>{fmtMad(item.Prix_Vente_Suggere)}</div>
                          <div className="flex justify-end"><MargeBadge marge={item.Marge_Suggeree_Pct} /></div>
                          <div className="text-[10px] co-text-dim" style={{ fontFamily: "var(--font-mono)" }}>
                            coût {fmtMad(item.Prix_Achat_Moyen || 0)}
                            {item.Remise_Suggérée && item.Remise_Suggérée !== "0%" && (
                              <span className="ml-1 text-amber-400 font-medium">−{item.Remise_Suggérée}</span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="text-right">
                          <div className="font-medium co-text-muted" style={{ fontFamily: "var(--font-mono)", fontSize: "0.875rem" }}>
                            {fmtMad(item.Prix_Vente_Base || item.Prix_Achat_Moyen || 0)}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="co-td co-text-dim text-right">
                      <ChevronRight size={18} className="inline transition-transform duration-200 group-hover:translate-x-1" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 text-xs co-text-dim" style={{ borderTop: "1px solid var(--border-subtle)", background: "var(--surface-subtle)" }}>
          <span className="text-co-cyan font-semibold">Prix suggéré</span> = Coût × (1 + marge cible) × (1 − remise d'obsolescence) · Cliquez sur une ligne pour l'analyse détaillée.
        </div>
      </div>
    </div>
  );
}