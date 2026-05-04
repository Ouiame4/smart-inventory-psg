"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle, Activity, BotIcon, Boxes,
  LayoutDashboard, Menu, ShoppingCart, Tags, X,
} from "lucide-react";
import { apiGet, Kpis } from "@/lib/api";
import { fmtNumber } from "@/lib/format";
import ThemeSwitcher from "@/components/ThemeSwitcher";

/* ── Cyber-Ocean Isometric Logo ───────────────────────────── */
function LogoMark({ size = 40, glow = true }: { size?: number; glow?: boolean }) {
  const cx = size * 0.5;
  const cy = size * 0.48;
  const r  = size * 0.285;
  const h  = r * 0.577;
  const sw = size * 0.038;

  const top   = `${cx},${cy - r}`;
  const right = `${cx + r * 0.866},${cy - h}`;
  const mid   = `${cx},${cy + h}`;
  const left  = `${cx - r * 0.866},${cy - h}`;
  const br    = `${cx + r * 0.866},${cy + r * 0.997}`;
  const bot   = `${cx},${cy + r * 1.574}`;
  const bl    = `${cx - r * 0.866},${cy + r * 0.997}`;

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      width={size}
      height={size}
      style={glow ? { filter: "drop-shadow(0 0 7px rgba(10,209,200,.42))" } : undefined}
      aria-hidden="true"
    >
      <polygon points={`${top} ${right} ${mid} ${left}`}
        fill="rgba(10,209,200,.22)" stroke="#0AD1C8"
        strokeWidth={sw} strokeLinejoin="round" />
      <polygon points={`${right} ${br} ${bot} ${mid}`}
        fill="rgba(10,209,200,.08)" stroke="#0AD1C8"
        strokeWidth={sw} strokeLinejoin="round" />
      <polygon points={`${left} ${mid} ${bot} ${bl}`}
        fill="rgba(10,209,200,.14)" stroke="#0AD1C8"
        strokeWidth={sw} strokeLinejoin="round" />
      <circle cx={cx} cy={cy + h} r={size * 0.047}
        fill="#0AD1C8" opacity={0.65} />
    </svg>
  );
}

export function AppIcon({ size = 40 }: { size?: number }) {
  return (
    <div style={{
      width: size, height: size,
      borderRadius: size * 0.22,
      background: "linear-gradient(135deg, #0AD1C8 0%, #45DFB1 100%)",
      display: "flex", alignItems: "center", justifyContent: "center",
      boxShadow: "0 0 20px rgba(10,209,200,.28)",
      flexShrink: 0,
    }}>
      <svg viewBox="0 0 24 24" width={size * 0.6} height={size * 0.6} aria-hidden="true">
        <polygon points="12,3 20.5,7.5 12,12 3.5,7.5" fill="rgba(255,255,255,.9)" />
        <polygon points="20.5,7.5 20.5,16.5 12,21 12,12" fill="rgba(255,255,255,.5)" />
        <polygon points="3.5,7.5 12,12 12,21 3.5,16.5" fill="rgba(255,255,255,.7)" />
      </svg>
    </div>
  );
}

/* ── Nav items ───────────────────────────────────────────── */
const NAV = [
  { href: "/",                  label: "Vue d'ensemble",   Icon: LayoutDashboard },
  { href: "/catalogue",         label: "Catalogue",         Icon: Boxes },
  { href: "/approvisionnement", label: "Approvisionnement", Icon: AlertTriangle },
  { href: "/cross-selling",     label: "Cross-selling",     Icon: ShoppingCart },
  { href: "/bundles",           label: "Bundles",           Icon: BotIcon },
  { href: "/pricing",           label: "Pricing",           Icon: Tags },
  { href: "/pilotage",          label: "Pilotage",          Icon: Activity },
];

const TITLES: Record<string, { title: string; subtitle: string }> = {
  "/":                  { title: "Vue d'ensemble",            subtitle: "Lecture consolidée des stocks, achats, pricing et opportunités commerciales." },
  "/catalogue":         { title: "Catalogue analytique",      subtitle: "Consultez chaque référence avec ses signaux de rotation, stock et prix." },
  "/approvisionnement": { title: "Approvisionnement priorisé",subtitle: "Pilotez les ruptures, la couverture et les dates idéales de commande." },
  "/cross-selling":     { title: "Cross-selling",             subtitle: "Développez les ventes croisées et sécurisez les packs obligatoires." },
  "/bundles":           { title: "Bundles IA",                subtitle: "Validez les bundles les plus pertinents et activez les actions commerciales." },
  "/pricing":           { title: "Pricing intelligence",      subtitle: "Suivez les écarts prix, l'inflation achat et les remises suggérées." },
  "/pilotage":          { title: "Pilotage plateforme",       subtitle: "Surveillez la santé du pipeline, les tables publiées et les indicateurs clés." },
};

function getPageMeta(p: string) {
  if (p === "/") return TITLES["/"];
  const m = Object.keys(TITLES).find((k) => k !== "/" && p.startsWith(k));
  return (m && TITLES[m]) || TITLES["/"];
}

/* ── Main component ──────────────────────────────────────── */
export default function NavShell({ children }: { children: React.ReactNode }) {
  const pathname                    = usePathname();
  const [kpis, setKpis]             = useState<Kpis | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => { apiGet<Kpis>("/api/kpis").then(setKpis).catch(() => null); }, []);
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  const pageMeta = useMemo(() => getPageMeta(pathname), [pathname]);

  const badge = (href: string) =>
    href === "/approvisionnement"
      ? (kpis?.alertes_critiques_bestseller || 0) + (kpis?.alertes_rupture || 0)
      : href === "/cross-selling" ? kpis?.produits_kitting || 0
      : href === "/bundles"       ? kpis?.bundles_ia || 0
      : 0;

  return (
    <div className="min-h-screen" style={{ background: "transparent", color: "var(--foreground)" }}>
      {/* Mobile toggle */}
      <button
        onClick={() => setMobileOpen((v) => !v)}
        className="fixed left-4 top-4 z-50 xl:hidden flex h-10 w-10 items-center justify-center rounded-xl"
        style={{
          background: "var(--surface)",
          border: "1px solid var(--border-strong)",
          boxShadow: "var(--shadow-card)",
          backdropFilter: "blur(16px)",
        }}
        aria-label="Ouvrir la navigation"
      >
        {mobileOpen
          ? <X size={15} style={{ color: "var(--foreground-subtle)" }} />
          : <Menu size={15} style={{ color: "var(--foreground-subtle)" }} />}
      </button>

      <div className="mx-auto flex min-h-screen max-w-[1800px] gap-3 px-3 py-3 lg:px-4" style={{ position: "relative", zIndex: 1 }}>
        {/* ── SIDEBAR (always dark for brand consistency) ───── */}
        <aside
          className={`fixed inset-y-3 left-3 z-40 flex w-[268px] flex-col rounded-[1.5rem] transition-transform duration-300 xl:sticky xl:top-3 xl:h-[calc(100vh-1.5rem)] ${
            mobileOpen ? "translate-x-0" : "-translate-x-[130%] xl:translate-x-0"
          }`}
          style={{
            background: "linear-gradient(160deg, rgba(11,100,119,0.95) 0%, rgba(25,45,68,0.98) 100%)",
            border: "1px solid rgba(10,209,200,0.14)",
            borderTopColor: "rgba(10,209,200,0.2)",
            boxShadow: "0 24px 64px rgba(0,0,0,0.5), inset 0 1px 0 rgba(10,209,200,0.1)",
            backdropFilter: "blur(24px) saturate(1.6)",
          }}
        >
          {/* Brand */}
          <div className="p-5" style={{ borderBottom: "1px solid rgba(10,209,200,0.1)" }}>
            <div className="flex items-center gap-3">
              <LogoMark size={55} glow />
              <div className="min-w-0">
                <p className="text-sm font-bold leading-tight"
                  style={{ color: "#e4f4f8", fontFamily: "var(--font-outfit, Outfit)", letterSpacing: "-.03em" }}>
                  Smart Inventory
                </p>
                <p className="mt-0.5 text-[10px]"
                  style={{ color: "rgba(10,209,200,0.45)", letterSpacing: ".14em", textTransform: "uppercase" }}>
                  Prime Synergy Group
                </p>
              </div>
            </div>

            
          </div>

          {/* Nav links */}
          <nav className="flex-1 overflow-y-auto p-3">
            <p className="px-3 pb-2 pt-1"
              style={{ fontSize: "9.5px", fontWeight: 700, letterSpacing: ".2em", textTransform: "uppercase", color: "rgba(10,209,200,0.3)" }}>
              Navigation
            </p>
            <div className="space-y-0.5">
              {NAV.map(({ href, label, Icon }) => {
                const active = pathname === href || (href !== "/" && pathname.startsWith(href));
                const b      = badge(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    className="co-nav-link group flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm"
                    data-active={active ? "true" : undefined}
                    style={{
                      border: `1px solid ${active ? "rgba(10,209,200,0.22)" : "transparent"}`,
                      background: active
                        ? "linear-gradient(135deg,rgba(10,209,200,0.12),rgba(69,223,177,0.07))"
                        : "transparent",
                      color: active ? "#e4f4f8" : "rgba(128,180,200,0.6)",
                      fontWeight: active ? 600 : 500,
                      boxShadow: active ? "0 0 24px rgba(10,209,200,0.08),inset 0 1px 0 rgba(10,209,200,0.07)" : "none",
                      transition: "all 180ms ease",
                    }}
                  >
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        background: active ? "rgba(10,209,200,0.18)" : "rgba(255,255,255,0.04)",
                        color: active ? "#0AD1C8" : "rgba(10,209,200,0.35)",
                        transition: "all 180ms ease",
                      }}>
                      <Icon size={13} />
                    </div>
                    <span className="flex-1">{label}</span>
                    {b ? (
                      <span style={{
                        fontSize: "9px", fontWeight: 700,
                        padding: "2px 7px", borderRadius: "999px",
                        background: "rgba(10,209,200,0.14)",
                        color: "#0AD1C8",
                        border: "1px solid rgba(10,209,200,0.24)",
                      }}>
                        {fmtNumber(b)}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </nav>

          {/* Sidebar footer */}
          <div className="p-4" style={{ borderTop: "1px solid rgba(10,209,200,0.08)" }}>
            <div className="flex items-center gap-2.5 rounded-xl p-3"
              style={{ background: "rgba(10,209,200,0.04)", border: "1px solid rgba(10,209,200,0.08)" }}>
              <LogoMark size={22} glow={false} />
              <div>
                <p className="text-[10px] font-semibold"
                  style={{ color: "rgba(10,209,200,0.5)", letterSpacing: ".08em", textTransform: "uppercase" }}>
                  Données synchronisées
                </p>
                <p className="text-[10px] mt-0.5" style={{ color: "rgba(10,209,200,0.28)" }}>
                  Pipeline ETL opérationnel
                </p>
              </div>
            </div>
          </div>
        </aside>

        {/* ── MAIN CONTENT ──────────────────────────────────── */}
        <div className="min-w-0 flex-1">
          {/* Top header */}
          <header className="glass-panel sticky top-3 z-30 mb-4 rounded-[1.4rem] px-6 py-4 fade-up">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="section-title">{pageMeta.title}</p>
                <p className="page-subtitle mt-1 max-w-2xl">{pageMeta.subtitle}</p>
              </div>
              <div className="flex items-center gap-3">
                {/* Theme switcher */}
                <ThemeSwitcher />
                {/* Brand pill */}
                <div className="hidden xl:flex items-center gap-2">
                  <span className="text-[11px] font-semibold rounded-full px-3 py-1"
                    style={{
                      background: "rgba(10,209,200,0.08)",
                      border: "1px solid rgba(10,209,200,0.18)",
                      color: "var(--brand)",
                    }}>
                    Smart Inventory · PSG
                  </span>
                </div>
              </div>
            </div>
          </header>

          <main className="pb-4">{children}</main>
        </div>
      </div>
    </div>
  );
}