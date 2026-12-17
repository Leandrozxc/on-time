/**
 * Fixed-precision hour arithmetic helpers using integer centi-hours (1/100 hr)
 * to avoid IEEE-754 floating-point drift across balances and credits.
 */

export function toCentiHours(hours: number): number {
  if (!Number.isFinite(hours)) {
    throw new RangeError(`Expected finite hours value, received ${hours}.`);
  }
  return Math.round(hours * 100 + Math.sign(hours) * 1e-9);
}

export function fromCentiHours(centis: number): number {
  if (!Number.isFinite(centis)) {
    throw new RangeError(`Expected finite centi-hours value, received ${centis}.`);
  }
  return centis === 0 ? 0 : centis / 100;
}

export function roundHours(hours: number): number {
  return fromCentiHours(toCentiHours(hours));
}

export function sumHours(values: readonly number[]): number {
  let totalCentis = 0;
  for (const value of values) {
    totalCentis += toCentiHours(value);
  }
  return fromCentiHours(totalCentis);
}

export function formatHours(hours: number): string {
  const rounded = roundHours(hours);
  return Number.isInteger(rounded) ? String(rounded) : String(Number(rounded.toFixed(2)));
}
