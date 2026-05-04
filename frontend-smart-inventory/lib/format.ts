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

export function cleanClasseLabel(classe: string | null | undefined): string {
  if (!classe) return "Non classé";
  return classe.replace(/[^\p{L}\s]/gu, "").trim() || "Non classé";
}

export function asBool(value: unknown): boolean {
  return value === true || value === 1 || value === "1" || value === "true" || value === "True";
}

export function isIsoDate(value: string | null | undefined): boolean {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}/.test(value));
}

export function fmtDate(value: string | null | undefined): string {
  if (!value) return "—";
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function compareIsoDates(a: string, b: string): number {
  return a.localeCompare(b);
}
