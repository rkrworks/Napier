import type { CarrierQuote } from "./api";

export type TargetPriceBadge = "ON_TARGET" | "ABOVE_TARGET" | "NO_TARGET" | "LIVE_UNAVAILABLE";

export interface TargetPriceEvaluation {
  status: TargetPriceBadge;
  cheapestFare: number | null;
  cheapestCarrier: string | null;
  targetPrice: number | null;
  deltaInr: number | null;
  deltaPct: number | null;
  label: string;
}

export function computeCheapestQuote(quotes: CarrierQuote[]): CarrierQuote | null {
  if (!quotes || quotes.length === 0) return null;
  return quotes.reduce((best, current) => (current.price < best.price ? current : best), quotes[0]);
}

export function evaluateTargetPrice(
  quotes: CarrierQuote[] | null | undefined,
  targetPrice: number | null | undefined
): TargetPriceEvaluation {
  const target = typeof targetPrice === "number" && targetPrice > 0 ? targetPrice : null;
  const cheapest = quotes && quotes.length > 0 ? computeCheapestQuote(quotes) : null;

  if (!cheapest) {
    return {
      status: "LIVE_UNAVAILABLE",
      cheapestFare: null,
      cheapestCarrier: null,
      targetPrice: target,
      deltaInr: null,
      deltaPct: null,
      label: "Live fare not loaded",
    };
  }

  if (target === null) {
    return {
      status: "NO_TARGET",
      cheapestFare: cheapest.price,
      cheapestCarrier: cheapest.name,
      targetPrice: null,
      deltaInr: null,
      deltaPct: null,
      label: "No target price set",
    };
  }

  const deltaInr = cheapest.price - target;
  const deltaPct = Math.round((deltaInr / target) * 1000) / 10;

  if (deltaInr <= 0) {
    return {
      status: "ON_TARGET",
      cheapestFare: cheapest.price,
      cheapestCarrier: cheapest.name,
      targetPrice: target,
      deltaInr,
      deltaPct,
      label:
        deltaInr === 0
          ? "Matches target fare"
          : `₹${Math.abs(deltaInr).toLocaleString("en-IN")} below target`,
    };
  }

  return {
    status: "ABOVE_TARGET",
    cheapestFare: cheapest.price,
    cheapestCarrier: cheapest.name,
    targetPrice: target,
    deltaInr,
    deltaPct,
    label: `₹${deltaInr.toLocaleString("en-IN")} above target (+${deltaPct.toFixed(1)}%)`,
  };
}
