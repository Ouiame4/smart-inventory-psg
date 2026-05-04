import { asBool, cleanClasseLabel } from "@/lib/format";

const CLASS_VARIANTS: Record<string, string> = {
  "🔥 Best Seller": "border-amber-500/30 bg-amber-500/10 text-amber-500 ring-1 ring-amber-500/20",
  "✅ Normal":       "border-co-mint/30 bg-co-mint/10 text-co-mint ring-1 ring-co-mint/20",
  "🐢 Slow Moving": "border-orange-500/30 bg-orange-500/10 text-orange-400 ring-1 ring-orange-500/20",
  "💤 Dormant":     "border-co-ocean/30 bg-co-ocean/10 text-co-ocean ring-1 ring-co-ocean/20",
};

const VARIANT_MAP: Record<string, string> = {
  success: "border-co-mint/30 bg-co-mint/10 text-co-mint ring-1 ring-co-mint/20",
  danger:  "border-rose-500/30 bg-rose-500/10 text-rose-400 ring-1 ring-rose-500/20",
  warning: "border-amber-500/30 bg-amber-500/10 text-amber-400 ring-1 ring-amber-500/20",
  neutral: "border-co-ocean/25 bg-co-ocean/8 text-co-ocean ring-1 ring-co-ocean/15",
};

export default function StatusPill({
  classe,
  label,
  active = true,
  variant = "neutral",
}: {
  classe?: string;
  label?: string;
  active?: boolean;
  variant?: "success" | "danger" | "warning" | "neutral";
}) {
  if (classe) {
    const tone = CLASS_VARIANTS[classe] || CLASS_VARIANTS["💤 Dormant"];
    return (
      <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold backdrop-blur-sm ${tone}`}>
        {cleanClasseLabel(classe)}
      </span>
    );
  }

  const tone = active ? VARIANT_MAP[variant] : VARIANT_MAP.neutral;
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold backdrop-blur-sm ${tone}`}>
      {label}
    </span>
  );
}

export function BoolPill({
  value,
  trueLabel,
  falseLabel = "Non",
  variant = "success",
}: {
  value: unknown;
  trueLabel: string;
  falseLabel?: string;
  variant?: "success" | "danger" | "warning" | "neutral";
}) {
  const boolValue = asBool(value);
  return (
    <StatusPill
      label={boolValue ? trueLabel : falseLabel}
      active={boolValue}
      variant={boolValue ? variant : "neutral"}
    />
  );
}