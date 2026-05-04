"use client";

import { useTheme } from "next-themes";
import { Sun, Moon } from "lucide-react";
import { useEffect, useState } from "react";

export default function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <div style={{ width: 96, height: 36 }} />;
  }

  const isDark = theme === "dark";

  return (
    <button
      onClick={() => setTheme(isDark ? "light" : "dark")}
      title={isDark ? "Passer en mode clair" : "Passer en mode sombre"}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0,
        borderRadius: 999,
        border: "1px solid var(--border-strong)",
        background: "var(--surface)",
        padding: "3px",
        cursor: "pointer",
        transition: "all 0.3s ease",
        boxShadow: "var(--shadow-card)",
        position: "relative",
        overflow: "hidden",
      }}
      aria-label={isDark ? "Activer le mode clair" : "Activer le mode sombre"}
    >
      {/* Sliding pill */}
      <span
        style={{
          position: "absolute",
          top: 3,
          left: isDark ? "calc(50% + 1px)" : 3,
          width: "calc(50% - 4px)",
          bottom: 3,
          borderRadius: 999,
          background: isDark
            ? "linear-gradient(135deg, #0B6477, #14919B)"
            : "linear-gradient(135deg, #0AD1C8, #45DFB1)",
          transition: "left 0.35s cubic-bezier(0.34,1.56,0.64,1), background 0.35s ease",
          boxShadow: isDark
            ? "0 0 12px rgba(10,209,200,0.3)"
            : "0 0 12px rgba(69,223,177,0.4)",
        }}
      />

      {/* Sun icon */}
      <span
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 42,
          height: 30,
          borderRadius: 999,
          color: isDark ? "var(--foreground-dim)" : "#213A57",
          transition: "color 0.3s ease",
        }}
      >
        <Sun size={14} strokeWidth={2} />
      </span>

      {/* Moon icon */}
      <span
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 42,
          height: 30,
          borderRadius: 999,
          color: isDark ? "#e4f4f8" : "var(--foreground-dim)",
          transition: "color 0.3s ease",
        }}
      >
        <Moon size={14} strokeWidth={2} />
      </span>
    </button>
  );
}