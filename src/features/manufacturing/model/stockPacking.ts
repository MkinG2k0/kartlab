export const STOCK_LENGTH_MM = 6000
export const SAW_KERF_MM = 3
const toleranceMm = 1e-8
export const fitsStock6m = (lengthMm: number) => lengthMm <= STOCK_LENGTH_MM + toleranceMm

type StockBlank = { cutLength: number; qty: number }
export type Stock6mEstimate = {
  /** Metre-only lower bound for fitting blanks, ignoring kerf and reserve. */
  lengthOnlyLowerBoundBars: number
  packedBars: number
  barsWithReserve: number
  overlength: { lengthMm: number; qty: number }[]
}

/**
 * First fit decreasing, separately per profile. The estimate assumes 3 mm
 * between adjacent blanks on a bar and no end trim. It is not an optimum or
 * a shop-floor nesting plan; check real kerf and end allowances before buying.
 */
export function estimateStock6m(blanks: StockBlank[], wastePct: number): Stock6mEstimate {
  const qtyByLength = new Map<number, number>()
  for (const { cutLength, qty } of blanks) {
    qtyByLength.set(cutLength, (qtyByLength.get(cutLength) ?? 0) + qty)
  }
  const overlength: Stock6mEstimate['overlength'] = []
  const remainingMm: number[] = []
  let fittingLengthMm = 0
  let fittingQty = 0
  // Add one kerf to the capacity as well as to each item: the first item
  // owns no inter-blank kerf. Tiny arithmetic drift is not end trim.
  const capacityMm = STOCK_LENGTH_MM + SAW_KERF_MM
  for (const [lengthMm, qty] of [...qtyByLength].sort(([a], [b]) => b - a)) {
    if (!fitsStock6m(lengthMm)) {
      overlength.push({ lengthMm, qty })
      continue
    }
    fittingLengthMm += lengthMm * qty
    fittingQty += qty
    const requiredMm = lengthMm + SAW_KERF_MM
    for (let i = 0; i < qty; i++) {
      const bin = remainingMm.findIndex((mm) => mm + toleranceMm >= requiredMm)
      if (bin === -1) remainingMm.push(capacityMm - requiredMm)
      else remainingMm[bin] -= requiredMm
    }
  }
  const packedBars = remainingMm.length
  const kerfMm = (fittingQty - packedBars) * SAW_KERF_MM
  // Reserve is free stock by total length, not a promise of long leftovers.
  // Existing leftover in the packed bars already contributes to it.
  const barsFor = (mm: number) => Math.ceil((mm - toleranceMm) / STOCK_LENGTH_MM)
  return {
    lengthOnlyLowerBoundBars: barsFor(fittingLengthMm),
    packedBars,
    barsWithReserve: Math.max(packedBars, barsFor(fittingLengthMm * (1 + wastePct / 100) + kerfMm)),
    overlength,
  }
}
