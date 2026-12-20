export function formatUsdCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

export function formatSignedUsdCompact(value: number): string {
  if (value === 0) return "$0";
  const prefix = value > 0 ? "+" : "-";
  return `${prefix}${formatUsdCompact(Math.abs(value))}`;
}

export function formatFeeUsd(value: number): string {
  if (!Number.isFinite(value)) return "n/a";
  if (value >= 1) return `$${value.toFixed(2)}`;
  if (value >= 0.01) return `$${value.toFixed(3)}`;
  if (value >= 0.0001) return `$${value.toFixed(4)}`;
  if (value === 0) return "$0.0000";
  return "<$0.0001";
}

export function formatPct(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return "n/a";
  return `${value.toFixed(decimals)}%`;
}

export function formatSignedPct(value: number | null, decimals = 1): string {
  if (value === null || !Number.isFinite(value)) return "n/a";
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(decimals)}%`;
}

export function formatBps(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "n/a";
  if (value >= 100) return `${(value / 100).toFixed(2)}%`;
  if (value >= 1) return `${value.toFixed(1)} bps`;
  if (value >= 0.01) return `${value.toFixed(2)} bps`;
  return "<0.01 bps";
}

export function formatUtcTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}
