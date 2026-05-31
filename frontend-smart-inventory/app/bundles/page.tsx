"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  RefreshCcw,
  Search,
  Send,
  Sparkles,
  TrendingUp,
  Wand2,
  X,
} from "lucide-react";
import KpiCard from "@/components/KpiCard";
import StatusPill, { BoolPill } from "@/components/StatusPill";
import { BundleRow } from "@/lib/api";
import { fmtMad, fmtNumber } from "@/lib/format";

/* ══════════════════════════════════════════════════════════════
   API helpers (logique inchangée)
══════════════════════════════════════════════════════════════ */
const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "";
const IA_SELECTION_LIMIT = 5;

function getApiBases(): string[] {
  const bases: string[] = [];
  if (API_BASE) bases.push(API_BASE.replace(/\/$/, ""));
  if (typeof window !== "undefined") {
    const protocol = window.location.protocol || "http:";
    const host = window.location.hostname || "127.0.0.1";
    bases.push(`${protocol}//${host}:8000`);
    bases.push("http://127.0.0.1:8000");
    bases.push("http://localhost:8000");
  } else {
    bases.push("http://127.0.0.1:8000", "http://localhost:8000");
  }
  return Array.from(new Set(bases));
}

async function fetchJsonWithFallback<T>(path: string, init?: RequestInit): Promise<T> {
  let lastError: unknown = null;

  const sameOriginCandidates =
    typeof window !== "undefined"
      ? [`/api-proxy${path}`, `/api-proxy${path.startsWith("/") ? path : `/${path}`}`]
      : [];

  for (const url of Array.from(new Set(sameOriginCandidates))) {
    try {
      const res = await fetch(url, {
        ...init,
        cache: "no-store",
        credentials: "same-origin",
        headers: { Accept: "application/json", ...(init?.headers || {}) },
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`${res.status} ${res.statusText}${text ? ` — ${text}` : ""}`);
      }
      return (await res.json()) as T;
    } catch (err) { lastError = err; }
  }

  const bases = getApiBases();
  for (const base of bases) {
    try {
      const res = await fetch(`${base}${path}`, {
        ...init,
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        headers: { Accept: "application/json", ...(init?.headers || {}) },
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`${res.status} ${res.statusText}${text ? ` — ${text}` : ""}`);
      }
      return (await res.json()) as T;
    } catch (err) { lastError = err; }
  }

  throw new Error(
    lastError instanceof Error
      ? `Impossible de joindre l'API backend. Détail: ${lastError.message}`
      : "Impossible de joindre l'API backend."
  );
}

/* ══════════════════════════════════════════════════════════════
   Types (inchangés)
══════════════════════════════════════════════════════════════ */
type ValidationResponse = {
  validated_total: number;
  validated_ok?: number;
  corrected_by_ia?: number;
  quota_exhausted: boolean;
  retry_after_seconds: number | null;
  bundles: BundleRow[];
};

type Complementaire = {
  reference: string;
  nom: string;
  source: string;
  score_ia?: number | null;
  justification?: string | null;
  cash_estime?: number | null;
};

type ComplementairesResponse = {
  produit: Record<string, unknown>;
  complementaires: Complementaire[];
  total: number;
};

type ChatMessage = { role: "user" | "assistant"; content: string };

/* ══════════════════════════════════════════════════════════════
   Helpers métier (inchangés)
══════════════════════════════════════════════════════════════ */
function formatScore(value: unknown): string {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n.toFixed(1) : "—";
}

function isModelDecision(item: BundleRow): boolean {
  const v = String(item.IA_Utilisee ?? "").trim().toLowerCase();
  return v === "1" || v === "true";
}

function buildReason(item: BundleRow): string {
  return String(item.Raison_IA || item.Justification || "").trim();
}

/* ══════════════════════════════════════════════════════════════
   BundleCard — design Cyber-Ocean
══════════════════════════════════════════════════════════════ */
function BundleCard({ item, validated }: { item: BundleRow; validated: boolean }) {
  const withModel = isModelDecision(item);
  const reason    = buildReason(item);

  return (
    <div className="co-card p-5 group">
      {/* Header row */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {validated ? (
            withModel ? (
              <BoolPill value={true} trueLabel="Sélection IA" variant="success" />
            ) : (
              <StatusPill variant="success" active={true} label="Fallback métier" />
            )
          ) : (
            <StatusPill variant="warning" active={true} label="À sélectionner" />
          )}

          {item.Modele_IA ? (
            <span
              className="rounded-full px-2.5 py-1 text-xs font-semibold co-text-dim"
              style={{ border: "1px solid var(--border)", background: "var(--surface-subtle)" }}
            >
              {item.Modele_IA}
            </span>
          ) : null}
        </div>

        {/* Cash estimé — accent co-mint */}
        <p
          className="text-lg font-bold"
          style={{ color: "var(--co-mint, #45DFB1)", fontFamily: "var(--font-mono)" }}
        >
          {fmtMad(item.Gain_Tresorerie_Estime)}
        </p>
      </div>

      {/* Produits */}
      <div className="grid gap-4 md:grid-cols-2">
        <Link
          href={`/produits/${encodeURIComponent(item.Ref_Appel)}`}
          className="co-item co-hover-success p-4 block"
        >
          <p className="text-xs font-semibold text-co-mint">Produit complémentaire</p>
          <p
            className="mt-1 text-xs co-text-dim"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {item.Ref_Appel}
          </p>
          <p className="text-sm font-semibold co-text-primary">{item.Produit_Appel}</p>
        </Link>

        <Link
          href={`/produits/${encodeURIComponent(item.Ref_A_Liquider)}`}
          className="co-item co-hover-warning p-4 block"
          style={{ "--hover-accent": "#f59e0b" } as React.CSSProperties}
        >
          <p className="text-xs font-semibold text-amber-400">Produit à écouler</p>
          <p
            className="mt-1 text-xs co-text-dim"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {item.Ref_A_Liquider}
          </p>
          <p className="text-sm font-semibold co-text-primary">{item.Produit_A_Liquider}</p>
        </Link>
      </div>

      {/* Métriques rapides */}
      <div className="mt-4 grid gap-2 text-xs co-text-dim md:grid-cols-3">
        <span>Stock à vider : <span className="co-text-muted font-medium">{fmtNumber(item.Stock_A_Vider)}</span></span>
        <span>Remise : <span className="text-amber-400 font-semibold">{item.Remise_Suggérée}</span></span>
        <span>Score : <span className="co-text-primary font-mono font-semibold">{formatScore(item.Score_IA)}</span></span>
      </div>

      {/* Justification IA */}
      {reason ? (
        <div
          className="mt-4 rounded-xl p-4"
          style={{ border: "1px solid var(--border)", background: "var(--surface-subtle)" }}
        >
          <p className="text-xs font-semibold co-text-subtle">{withModel ? "Pourquoi l’IA a retenu ce bundle ?" : "Pourquoi ce bundle ?"}</p>
          <p className="mt-1 text-sm co-text-muted leading-relaxed">{reason}</p>
        </div>
      ) : null}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   ChatWidget — design Cyber-Ocean
══════════════════════════════════════════════════════════════ */
function ChatWidget() {
  const [open, setOpen]       = useState(false);
  const [input, setInput]     = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "Entrez une référence ou un nom produit. Je vais proposer les meilleurs complémentaires selon la compatibilité technique, les signaux marché et le potentiel commercial.",
    },
  ]);
  const [loading, setLoading] = useState(false);
  const bottomRef             = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  async function handleSend() {
    const query = input.trim();
    if (!query || loading) return;
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: query }]);
    setLoading(true);

    try {
      const payload = await fetchJsonWithFallback<ComplementairesResponse>(
        `/api/complementaires/${encodeURIComponent(query)}`
      );
      const produit = payload.produit;
      const ref     = String(produit["Référence"] ?? "");
      const nom     = String(produit["Nom"] ?? "");
      let reply     = `**${nom}** (${ref})\n\n`;

      if (!payload.complementaires.length) {
        reply += "Aucun complémentaire détecté.";
      } else {
        payload.complementaires.slice(0, 5).forEach((c) => {
          const scoreTxt =
            typeof c.score_ia === "number" && c.score_ia > 0
              ? ` · Score ${c.score_ia.toFixed(1)}`
              : "";
          const cashTxt =
            typeof c.cash_estime === "number" ? ` · ${fmtMad(c.cash_estime)}` : "";
          reply += `• **${c.nom}** (${c.reference}) — ${c.source}${scoreTxt}${cashTxt}\n`;
          if (c.justification) reply += `  ${c.justification}\n`;
        });
      }

      setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `Erreur : ${String(err)}` },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function renderContent(text: string) {
    return text.split("\n").map((line, i, arr) => {
      const html = line
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/_(.+?)_/g, "<em>$1</em>");
      return (
        <span key={i}>
          <span dangerouslySetInnerHTML={{ __html: html }} />
          {i < arr.length - 1 && <br />}
        </span>
      );
    });
  }

  return (
    <>
      {/* FAB */}
      <button
        onClick={() => setOpen((o) => !o)}
        title="Trouver un complémentaire"
        className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full transition-all duration-300 hover:scale-105"
        style={{
          background: "linear-gradient(135deg, #0AD1C8, #45DFB1)",
          boxShadow: "0 8px 28px rgba(10,209,200,0.45)",
        }}
      >
        {open
          ? <X size={22} className="text-white" />
          : <MessageCircle size={22} className="text-white" />}
      </button>

      {/* Chat panel */}
      {open && (
        <div
          className="fixed bottom-24 right-6 z-50 flex w-[500px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden"
          style={{
            borderRadius: "1.25rem",
            border: "1px solid var(--border-strong)",
            background: "var(--surface)",
            backdropFilter: "blur(24px)",
            boxShadow: "0 24px 64px rgba(0,0,0,0.5), 0 0 0 1px rgba(10,209,200,0.08)",
          }}
        >
          {/* Panel header */}
          <div
            className="flex items-center gap-3 px-4 py-3"
            style={{ borderBottom: "1px solid var(--border)", background: "var(--surface-subtle)" }}
          >
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{ background: "rgba(10,209,200,0.15)" }}
            >
              <Search size={15} style={{ color: "#0AD1C8" }} />
            </div>
            <div>
              <p className="text-sm font-semibold co-text-primary">Assistant Bundle</p>
              <p className="text-xs co-text-dim">Référence ou nom produit</p>
            </div>
          </div>

          {/* Messages */}
          <div className="flex max-h-[500px] min-h-[300px] flex-col gap-3 overflow-y-auto p-4">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`max-w-[90%] rounded-xl px-3 py-2 text-sm leading-relaxed ${
                  msg.role === "user" ? "ml-auto" : ""
                }`}
                style={
                  msg.role === "user"
                    ? {
                        border: "1px solid rgba(10,209,200,0.22)",
                        background: "rgba(10,209,200,0.1)",
                        color: "#0AD1C8",
                      }
                    : {
                        border: "1px solid var(--border)",
                        background: "var(--surface-subtle)",
                        color: "var(--foreground-muted)",
                      }
                }
              >
                {renderContent(msg.content)}
              </div>
            ))}

            {loading && (
              <div
                className="max-w-[90%] rounded-xl px-3 py-2 text-sm"
                style={{ border: "1px solid var(--border)", background: "var(--surface-subtle)" }}
              >
                <span className="animate-pulse co-text-dim">Recherche en cours…</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input bar */}
          <div
            className="flex gap-2 p-3"
            style={{ borderTop: "1px solid var(--border)", background: "var(--surface-subtle)" }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSend()}
              placeholder="Ex : PLUG-CAT6"
              className="co-input flex-1 px-3 py-2"
            />
            <button
              onClick={handleSend}
              disabled={loading || !input.trim()}
              className="flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 disabled:opacity-50"
              style={{ background: "linear-gradient(135deg, #0AD1C8, #45DFB1)" }}
            >
              <Send size={15} className="text-white" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/* ══════════════════════════════════════════════════════════════
   Page principale — design Cyber-Ocean
══════════════════════════════════════════════════════════════ */
export default function BundlesIAPage() {
  const [validatedBundles, setValidatedBundles] = useState<BundleRow[]>([]);
  const [bundlesFallback, setBundlesFallback]   = useState<BundleRow[]>([]);
  const [loading, setLoading]                   = useState(true);
  const [generating, setGenerating]             = useState(false);
  const [error, setError]                       = useState<string | null>(null);
  const [info, setInfo]                         = useState<string | null>(null);
  const [showFallback, setShowFallback]         = useState(false);

  /* ── Chargement (logique inchangée) ─ */
  const loadAll = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError(null);
    try {
      const [validatedData, fallbackData] = await Promise.all([
        fetchJsonWithFallback<BundleRow[]>(`/api/bundles-ia?limite=${IA_SELECTION_LIMIT}&only_ia=false`),
        fetchJsonWithFallback<BundleRow[]>("/api/bundles-fallback?limite=15"),
      ]);

      const filtered = validatedData.filter((b) => {
        const refAppel    = String(b.Ref_Appel ?? "").trim();
        const refLiquider = String(b.Ref_A_Liquider ?? "").trim();
        return refAppel.length > 0 && refLiquider.length > 0 && refAppel !== refLiquider;
      });

      const dedup = new Map<string, BundleRow>();
      filtered.forEach((b) => {
        const key = String(b.Ref_A_Liquider);
        if (!dedup.has(key)) dedup.set(key, b);
      });

      const validated     = Array.from(dedup.values()).slice(0, IA_SELECTION_LIMIT);
      const validatedRefs = new Set(validated.map((b) => String(b.Ref_A_Liquider)));
      const pendingFallback = fallbackData.filter(
        (b) => !validatedRefs.has(String(b.Ref_A_Liquider))
      );

      setValidatedBundles(validated);
      setBundlesFallback(pendingFallback);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Erreur API. Vérifie que le backend FastAPI tourne sur le port 8000."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(true); }, [loadAll]);

  /* ── Sélection IA limitée au Top 5 pour la démo ─ */
  async function selectTopBundlesWithAI() {
    setGenerating(true);
    setInfo(null);
    setError(null);
    try {
      const payload = await fetchJsonWithFallback<ValidationResponse>(
        `/api/bundles-fallback/validate?force_refresh=true&limit=${IA_SELECTION_LIMIT}`,
        { method: "POST" }
      );
      const retry    = payload.retry_after_seconds
        ? ` Réessaie dans ~${payload.retry_after_seconds}s.`
        : "";
      const quotaMsg = payload.quota_exhausted
        ? ` ⚠️ Quota Groq atteint après ${payload.validated_total} bundle(s) traité(s).${retry}`
        : "";
      setInfo(`✅ Top ${IA_SELECTION_LIMIT} : ${payload.validated_total} bundle(s) sélectionné(s) par l’IA.${payload.corrected_by_ia ? ` ${payload.corrected_by_ia} correction(s) IA.` : ""}${quotaMsg}`);
      await loadAll();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Erreur validation IA. Vérifie que le backend FastAPI tourne sur le port 8000."
      );
    } finally {
      setGenerating(false);
    }
  }

  /* ── Métriques dérivées (logique inchangée) ─ */
  const cashValidated = useMemo(
    () => validatedBundles.reduce((s, b) => s + Number(b.Gain_Tresorerie_Estime || 0), 0),
    [validatedBundles]
  );

  const avgScore = useMemo(() => {
    const scored = validatedBundles
      .map((b) => Number(b.Score_IA))
      .filter((v) => Number.isFinite(v) && v > 0);
    return scored.length ? scored.reduce((a, b) => a + b, 0) / scored.length : 0;
  }, [validatedBundles]);

  /* ── États de chargement / erreur ─ */
  if (loading) return <div className="p-8 co-text-muted">Chargement des bundles…</div>;
  if (error && !validatedBundles.length && !bundlesFallback.length) {
    return (
      <div className="p-8 text-rose-400 bg-rose-500/10 rounded-2xl border border-rose-500/20">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-5 p-4 lg:p-5">

      {/* ── Hero / header ────────────────────────────────── */}
      <header className="co-card p-5 relative overflow-hidden">
        {/* Glow décoratif */}
        <div
          className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full blur-3xl opacity-[0.06]"
          style={{ background: "#0AD1C8" }}
        />
        <div
          className="pointer-events-none absolute right-32 bottom-0 h-20 w-20 rounded-full blur-2xl opacity-[0.04]"
          style={{ background: "#45DFB1" }}
        />

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="co-section-label">Bundles IA</p>
            <h1 className="co-h2 text-[1.35rem] leading-tight">Activez le Top 5 des bundles sélectionnés intelligemment par l’IA.</h1>
            <p className="mt-1 text-sm co-text-dim">
              L’IA compare plusieurs candidats et sélectionne uniquement les 5 opportunités les plus prioritaires pour la démo, tout en conservant les 15 opportunités métier dans le pipeline.
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => loadAll(true)}
              disabled={generating || loading}
              className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-200 co-text-muted"
              style={{
                border: "1px solid var(--border)",
                background: "var(--surface-subtle)",
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--border-strong)";
                (e.currentTarget as HTMLButtonElement).style.color = "var(--foreground)";
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--border)";
                (e.currentTarget as HTMLButtonElement).style.color = "var(--foreground-muted)";
              }}
            >
              <RefreshCcw size={16} />
              Rafraîchir
            </button>

            <button
              onClick={selectTopBundlesWithAI}
              disabled={generating}
              className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-all duration-200 disabled:opacity-60"
              style={{
                border: "1px solid rgba(10,209,200,0.22)",
                background: "rgba(10,209,200,0.1)",
                color: "#0AD1C8",
              }}
              onMouseEnter={(e) => {
                if (!generating) {
                  (e.currentTarget as HTMLButtonElement).style.background = "rgba(10,209,200,0.18)";
                  (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 0 22px rgba(10,209,200,0.2)";
                }
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.background = "rgba(10,209,200,0.1)";
                (e.currentTarget as HTMLButtonElement).style.boxShadow = "none";
              }}
            >
              <Wand2 size={16} />
              {generating ? "Sélection Top 5…" : "Sélectionner le Top 5 par IA"}
            </button>
          </div>
        </div>

        {/* Feedback messages */}
        {error && (
          <p className="mt-3 text-sm text-amber-400 flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            {error}
          </p>
        )}
        {info && (
          <p className="mt-3 text-sm flex items-center gap-2" style={{ color: "#0AD1C8" }}>
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: "#0AD1C8" }} />
            {info}
          </p>
        )}
      </header>

      {/* ── KPIs ─────────────────────────────────────────── */}
      <section className="grid gap-4 md:grid-cols-3">
        <KpiCard
          title="Bundles sélectionnés"
          value={fmtNumber(validatedBundles.length)}
          subtitle="Top 5 prioritaire"
          color="#45DFB1"
          Icon={CheckCircle2}
        />
        <KpiCard
          title="Score IA moyen"
          value={avgScore ? avgScore.toFixed(1) : "—"}
          subtitle="Qualité de sélection"
          color="#0AD1C8"
          Icon={Bot}
        />
        <KpiCard
          title="Cash validé"
          value={fmtMad(cashValidated)}
          subtitle="Cash récupérable Top 5"
          color="#f59e0b"
          Icon={TrendingUp}
        />
      </section>

      {/* ── Méthode IA ───────────────────────────────────── */}
      <section className="co-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="co-section-label">Méthode de sélection IA</p>
            <h2 className="mt-1 text-base font-semibold co-text-primary">L’IA agit comme un sélecteur, pas seulement comme un validateur.</h2>
            <p className="mt-1 text-sm co-text-dim">
              Le pipeline garde 15 opportunités, mais l’action IA en temps réel est limitée au Top 5 pour rester rapide, stable et défendable en démonstration.
            </p>
          </div>
          <div className="grid gap-2 text-xs co-text-muted md:grid-cols-4">
            <span className="co-item px-3 py-2">40% compatibilité technique</span>
            <span className="co-item px-3 py-2">25% complémentarité commerciale</span>
            <span className="co-item px-3 py-2">20% potentiel de déstockage</span>
            <span className="co-item px-3 py-2">15% facilité de vente</span>
          </div>
        </div>
      </section>

      {/* ── Bundles sélectionnés ───────────────────────────── */}
      <section className="space-y-3">
        <div className="flex items-center gap-3">
          <Sparkles size={16} style={{ color: "#0AD1C8" }} />
          <h2 className="text-sm font-semibold co-text-primary">
            Top 5 bundles sélectionnés par IA{" "}
            <span className="ml-2 co-text-dim">({validatedBundles.length})</span>
          </h2>
        </div>

        {validatedBundles.length === 0 ? (
          <div className="data-empty p-6 text-sm text-center">
            Aucun bundle du Top 5 sélectionné pour l'instant.
          </div>
        ) : (
          validatedBundles.map((item) => (
            <BundleCard
              key={`valid-${item.Ref_A_Liquider}-${item.Ref_Appel}`}
              item={item}
              validated={true}
            />
          ))
        )}
      </section>

      {/* ── Heuristiques restantes ───────────────────────── */}
      {bundlesFallback.length > 0 && (
        <section className="space-y-3">
          <button
            onClick={() => setShowFallback((v) => !v)}
            className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium transition-all duration-200 co-text-dim"
            style={{ border: "1px solid var(--border)", background: "var(--surface-subtle)" }}
          >
            {showFallback ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            {showFallback
              ? "Masquer les opportunités restantes"
              : `Afficher les opportunités restantes (${bundlesFallback.length})`}
          </button>

          {showFallback && (
            <div className="space-y-3">
              {bundlesFallback.map((item) => (
                <BundleCard
                  key={`fb-${item.Ref_A_Liquider}-${item.Ref_Appel}`}
                  item={item}
                  validated={false}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── Chat widget flottant ─────────────────────────── */}
      <ChatWidget />
    </div>
  );
}
