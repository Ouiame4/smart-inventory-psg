export function fmtNumber(value: number | null | undefined): string {
  return new Intl.NumberFormat("fr-MA", { maximumFractionDigits: 0 }).format(Number(value || 0));
}

export function fmtDecimal(value: number | null | undefined, digits = 2): string {
  return new Intl.NumberFormat("fr-MA", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number(value || 0));
}

export function fmtMad(value: number | null | undefined): string {
  return `${fmtNumber(value)} MAD`;
}

export function fmtPercentFromRatio(value: number | null | undefined, digits = 0): string {
  const num = Number(value || 0);
  return `${new Intl.NumberFormat("fr-MA", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(num * 100)}%`;
}

export function fmtPercentFromValue(value: number | null | undefined, digits = 0): string {
  const num = Number(value || 0);
  return `${new Intl.NumberFormat("fr-MA", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(num * 100)}%`;
}

export function fmtProbability(value: number | null | undefined, digits = 0): string {
  return fmtPercentFromRatio(value, digits);
}

export function cleanClasseLabel(classe: string | null | undefined): string {
  if (!classe) return "Non classé";
  return classe.replace(/[^\p{L}\s]/gu, "").trim() || "Non classé";
}

export function asBool(value: unknown): boolean {
  return value === true || value === 1 || value === "1" || value === "true" || value === "True" || value === "oui" || value === "Oui";
}

export function isIsoDate(value: string | null | undefined): boolean {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}/.test(value));
}

export function fmtDate(value: string | null | undefined): string {
  if (!value) return "—";
  if (value === "Pas d'achat requis" || value === "Indisponible") return value;
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function compareIsoDates(a: string, b: string): number {
  return a.localeCompare(b);
}

export function riskColor(probability: number | null | undefined): string {
  const p = Number(probability || 0);
  if (p >= 0.75) return "#f43f5e";
  if (p >= 0.50) return "#f59e0b";
  if (p >= 0.25) return "#eab308";
  return "#45DFB1";
}

export function riskLabel(probability: number | null | undefined): string {
  const p = Number(probability || 0);
  if (p >= 0.75) return "Critique";
  if (p >= 0.50) return "Élevé";
  if (p >= 0.25) return "Moyen";
  return "Faible";
}
