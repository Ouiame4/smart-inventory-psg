"use client";

import type { LucideIcon } from "lucide-react";

interface KpiCardProps {
  title: string;
  value: string;
  subtitle: string;
  Icon: LucideIcon;
  color: string;
}

export default function KpiCard({ title, value, subtitle, Icon, color }: KpiCardProps) {
  return (
    <div
      className="group relative overflow-hidden co-card p-6"
      style={{ borderRadius: "1rem" }}
    >
      {/* Halo décoratif */}
      <div
        className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full blur-2xl transition-opacity duration-300"
        style={{ background: color, opacity: 0.1 }}
      />

      {/* En-tête */}
      <div className="mb-5 flex items-center justify-between">
        <p className="co-section-label">{title}</p>
        <div
          className="flex h-10 w-10 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110"
          style={{ background: `${color}1a` }}
        >
          <Icon size={18} style={{ color }} />
        </div>
      </div>

      {/* Valeur */}
      <p
        className="text-2xl font-bold tracking-tight"
        style={{ fontFamily: "var(--font-mono, monospace)", color: "var(--foreground)" }}
      >
        {value}
      </p>

      {/* Sous-titre */}
      <p className="mt-1.5 text-xs font-medium leading-relaxed co-text-dim">
        {subtitle}
      </p>
    </div>
  );
}