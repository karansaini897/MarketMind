export function formatINR(value: number, decimals = 2): string {
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${value < 0 ? '-' : ''}₹${formatted}`;
}

export function formatIndexValue(value: number, decimals = 2): string {
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatSignedPercent(value: number, decimals = 2): string {
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}${Math.abs(value).toFixed(decimals)}%`;
}

export function formatSignedNumber(value: number, decimals = 2): string {
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  const abs = Math.abs(value).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${sign}${abs}`;
}

export function formatCompactVolume(volume: number): string {
  if (volume >= 10_000_000) {
    return `${(volume / 10_000_000).toFixed(2)} Cr`;
  }
  if (volume >= 100_000) {
    return `${(volume / 100_000).toFixed(2)} L`;
  }
  if (volume >= 1_000) {
    return `${(volume / 1_000).toFixed(1)} K`;
  }
  return volume.toString();
}

export function formatMarketCapCr(crores: number): string {
  if (crores >= 100_000) {
    return `₹${(crores / 100_000).toFixed(2)}L Cr`;
  }
  return `₹${crores.toLocaleString('en-IN')} Cr`;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}
