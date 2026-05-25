"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Target, ChevronRight, Filter, PackageOpen, Search, TrendingDown, TrendingUp } from "lucide-react";
import StatusPill, { BoolPill } from "@/components/StatusPill";
import { apiGet, Produit, ProduitsResponse, DormanceScoringRow } from "@/lib/api";
import { asBool, cleanClasseLabel, fmtMad, fmtNumber, fmtProbability, fmtPercentFromValue, riskColor } from "@/lib/format";

const CLASSES = ["Tous", "Best Seller", "Normal", "Slow Moving", "Dormant"];
const RISK_FILTERS = ["Tous", "Slow moving prioritaire", "Dormance confirmée", "Inactifs sans stock"];

function MargeBadge({ marge }: { marge: number | undefined | null }) {
  if (marge == null || isNaN(marge)) return null;
  const pct = Math.round(marge * 100);
  const isLoss = pct < 0;
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${isLoss ? "bg-rose-500/10 text-rose-400 ring-1 ring-rose-500/20" : "bg-co-mint/10 text-co-mint ring-1 ring-co-mint/20"}`} style={{ fontFamily: "var(--font-mono)" }}>
      {isLoss ? <TrendingDown size={9} className="shrink-0" /> : <TrendingUp size={9} className="shrink-0" />}
      {isLoss ? "" : "+"}{pct}% marge
    </span>
  );
}

function mergeDormanceData(products: Produit[], dormances: DormanceScoringRow[]): Produit[] {
  const dMap = new Map(dormances.map((d) => [d.Référence, d]));
  return products.map((item) => ({ ...item, ...(dMap.get(item.Référence) || {}) }));
}


function isDormantAlready(item: Produit): boolean {
  return cleanClasseLabel(item.Classe) === "Dormant" || Number(item.Unites_365j || 0) === 0;
}

function isBestSellerActive(item: Produit): boolean {
  return cleanClasseLabel(item.Classe) === "Best Seller" && Number(item.Unites_365j || 0) > 0;
}

function isPreventiveDormanceRisk(item: Produit): boolean {
  return (
    asBool(item.Alerte_Dormance_Metier) &&
    item.Segment_Dormance_Metier === "Slow moving à traiter" &&
    !isBestSellerActive(item) &&
    Number(item.Stock_Total || 0) > 0
  );
}

function isConfirmedDormance(item: Produit): boolean {
  return asBool(item.Alerte_Dormance_Metier) && item.Segment_Dormance_Metier === "Dormance confirmée";
}

function isInactiveNoStock(item: Produit): boolean {
  return (
    !isDormantAlready(item) &&
    Number(item.Stock_Total || 0) <= 0 &&
    Number(item.Unites_365j || 0) > 0 &&
    Number(item.Jours_Depuis_Vente || 0) >= 180
  );
}

function productHref(reference: string): string {
  return `/produits/${encodeURIComponent(reference)}`;
}

function buildActionLabel(item: Produit): string {
  if (isInactiveNoStock(item)) {
    return "Référence inactive sans stock : vérifier réapprovisionnement, remplacement ou désactivation catalogue.";
  }
  return item.Action_Dormance_Metier || "—";
}

export default function CataloguePage() {
  const router = useRouter();
  const [items, setItems] = useState<Produit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [classe, setClasse] = useState("Tous");
  const [riskFilter, setRiskFilter] = useState("Tous");

  useEffect(() => {
    async function load() {
      try {
        const [catalog, dormances] = await Promise.all([
          apiGet<ProduitsResponse>("/api/produits/tous?limite=20000&offset=0"),
          apiGet<DormanceScoringRow[]>("/api/scoring/dormance?limite=20000"),
        ]);
        setItems(mergeDormanceData(catalog.produits, dormances));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Erreur API");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const filtered = useMemo(() =>
    items.filter((item) => {
      const term = search.trim().toLowerCase();
      const matchSearch = !term || item.Référence.toLowerCase().includes(term) || item.Nom.toLowerCase().includes(term);
      const matchClasse = classe === "Tous" || cleanClasseLabel(item.Classe) === classe;
      const matchRisk =
        riskFilter === "Tous" ||
        (riskFilter === "Slow moving prioritaire" && isPreventiveDormanceRisk(item)) ||
        (riskFilter === "Dormance confirmée" && isConfirmedDormance(item)) ||
        (riskFilter === "Inactifs sans stock" && isInactiveNoStock(item));
      return matchSearch && matchClasse && matchRisk;
    }),
    [items, search, classe, riskFilter]
  );

  if (loading) return <div className="flex h-64 items-center justify-center text-sm co-text-muted" style={{ fontFamily: "var(--font-mono)" }}>Chargement du catalogue...</div>;
  if (error) return <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 p-6 text-rose-400"><p className="font-semibold">Erreur de chargement</p><p className="mt-2 text-sm">{error}</p></div>;

  return (
    <div className="space-y-5 p-4 lg:p-5">
      <section className="co-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-2xl">
            <p className="co-section-label">Catalogue intelligent</p>
            <h2 className="mt-1 text-xl font-bold leading-tight co-text-primary">Catalogue, stock, pricing et dormance.</h2>
            <p className="mt-1 text-sm co-text-dim">Filtres rapides par classe, scoring métier et statut catalogue.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="metric-chip"><PackageOpen size={13} className="text-co-cyan" />{fmtNumber(filtered.length)} produit(s) visibles</span>
            <span className="metric-chip"><Target size={13} className="text-amber-400" />{fmtNumber(items.filter(isPreventiveDormanceRisk).length)} risques préventifs</span>
            <span className="metric-chip"><Target size={13} className="text-rose-400" />{fmtNumber(items.filter(isConfirmedDormance).length)} dormances confirmées</span>
            <span className="metric-chip"><PackageOpen size={13} className="text-co-cyan" />{fmtNumber(items.filter(isInactiveNoStock).length)} inactifs sans stock</span>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="relative w-full xl:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 co-text-dim" size={16} />
            <input type="text" placeholder="Rechercher une référence ou un nom..." value={search} onChange={(e) => setSearch(e.target.value)} className="co-input w-full pl-9 pr-4 py-3" />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-xl px-3 py-3 text-sm co-text-dim" style={{ border: "1px solid var(--border)", background: "var(--surface)" }}>
              <Filter size={15} /> Filtres
            </div>
            <select value={classe} onChange={(e) => setClasse(e.target.value)} className="co-select px-4 py-3">
              {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={riskFilter} onChange={(e) => setRiskFilter(e.target.value)} className="co-select px-4 py-3">
              {RISK_FILTERS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
      </section>

      <div className="co-table-shell co-card rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="co-table-head">
                {["Produit", "Catégorie", "Ventes / Stock", "Score", "Lecture / Action", "Pricing", ""].map((h) => (
                  <th key={h} className="co-th text-left">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="p-10 text-center co-text-dim">Aucun produit ne correspond aux filtres.</td></tr>
              ) : (
                filtered.map((item) => {
                  const color = riskColor(item.Score_Dormance_Metier);
                  return (
                    <tr key={item.Référence} className="co-table-row cursor-pointer" onClick={() => router.push(productHref(item.Référence))}>
                      <td className="co-td">
                        <p className="font-semibold co-text-primary" style={{ fontFamily: "var(--font-mono)" }}>{item.Référence}</p>
                        <p className="mt-1 max-w-[360px] text-xs co-text-dim line-clamp-2">{item.Nom}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {isPreventiveDormanceRisk(item) ? (
                            <StatusPill label="Slow moving prioritaire" active variant="warning" />
                          ) : isConfirmedDormance(item) ? (
                            <BoolPill value trueLabel="Dormance confirmée" variant="danger" />
                          ) : isInactiveNoStock(item) ? (
                            <StatusPill label="Inactif sans stock" active variant="warning" />
                          ) : (
                            <StatusPill label={cleanClasseLabel(item.Classe)} active variant="success" />
                          )}
                          {item.Classe_ABC ? (
                            <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold co-text-dim" style={{ border: "1px solid var(--border)", background: "var(--surface-subtle)", fontFamily: "var(--font-mono)" }}>
                              ABC {item.Classe_ABC}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="co-td">{item.Catégorie}</td>
                      <td className="co-td text-xs co-text-dim" style={{ fontFamily: "var(--font-mono)" }}>
                        <p>Ventes 365j : <strong className="co-text-primary">{fmtNumber(item.Unites_365j)}</strong></p>
                        <p>Stock : <strong className="co-text-primary">{fmtNumber(item.Stock_Total)}</strong></p>
                        <p>Inactivité : <strong className="co-text-primary">{fmtNumber(item.Jours_Depuis_Vente)} j</strong></p>
                      </td>
                      <td className="co-td">
                        <p className="text-lg font-bold" style={{ color, fontFamily: "var(--font-mono)" }}>{fmtProbability(item.Score_Dormance_Metier)}</p>
                        <p className="text-xs co-text-dim">{item.Niveau_Risque_Dormance || "—"}</p>
                        <p className="text-[11px] co-text-dim">{item.Niveau_Priorite_Dormance || "—"}</p>
                      </td>
                      <td className="co-td max-w-[280px] text-sm co-text-muted">{buildActionLabel(item)}</td>
                      <td className="co-td text-right">
                        <p className="font-semibold co-text-primary">{fmtMad(item.Prix_Vente_Suggere)}</p>
                        <div className="mt-1 flex justify-end"><MargeBadge marge={item.Marge_Suggeree_Pct} /></div>
                        <p className="mt-1 text-xs co-text-dim">Remise {fmtPercentFromValue(item.Remise_Suggérée_Pct)}</p>
                      </td>
                      <td className="co-td"><ChevronRight size={16} className="co-text-dim" /></td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
