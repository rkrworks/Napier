import { getBasePath } from "./basePath";

export type AppSection = "overview" | "carriers" | "forecast" | "trends" | "compare" | "watchlist";

export interface CorridorSpec {
  origin: string;
  destination: string;
  date: string;
}

export interface ShareableState {
  origin?: string;
  destination?: string;
  date?: string;
  view?: AppSection;
  compare?: CorridorSpec[];
}

const VALID_SECTIONS: ReadonlySet<AppSection> = new Set([
  "overview",
  "carriers",
  "forecast",
  "trends",
  "compare",
  "watchlist",
]);

const IATA_RE = /^[A-Z]{3}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseCompareParam(raw: string | null): CorridorSpec[] {
  if (!raw) return [];
  const items: CorridorSpec[] = [];
  for (const part of raw.split(",")) {
    const [route, date] = part.trim().split("@");
    if (!route) continue;
    const [originRaw, destRaw] = route.split("-");
    const origin = (originRaw ?? "").toUpperCase();
    const destination = (destRaw ?? "").toUpperCase();
    if (!IATA_RE.test(origin) || !IATA_RE.test(destination) || origin === destination) continue;
    if (date && !DATE_RE.test(date)) continue;
    items.push({ origin, destination, date: date || "" });
    if (items.length >= 3) break;
  }
  return items;
}

export function encodeCompareParam(corridors: CorridorSpec[]): string {
  return corridors
    .slice(0, 3)
    .filter((c) => IATA_RE.test(c.origin) && IATA_RE.test(c.destination) && c.origin !== c.destination)
    .map((c) => (c.date ? `${c.origin}-${c.destination}@${c.date}` : `${c.origin}-${c.destination}`))
    .join(",");
}

export function parseShareableUrl(search: string, hash: string): ShareableState {
  const params = new URLSearchParams(search.startsWith("?") ? search : `?${search}`);
  const state: ShareableState = {};

  const origin = params.get("origin")?.trim().toUpperCase();
  const dest = params.get("dest")?.trim().toUpperCase();
  const date = params.get("date")?.trim();
  const view = params.get("view")?.trim() as AppSection | undefined;
  const compareRaw = params.get("compare");

  if (origin && IATA_RE.test(origin)) state.origin = origin;
  if (dest && IATA_RE.test(dest)) state.destination = dest;
  if (date && DATE_RE.test(date)) state.date = date;
  if (view && VALID_SECTIONS.has(view)) state.view = view;
  if (compareRaw) state.compare = parseCompareParam(compareRaw);

  // Also support hash-based section routing (e.g. #watchlist or #compare)
  const cleanHash = hash.replace(/^#/, "").trim() as AppSection;
  if (!state.view && VALID_SECTIONS.has(cleanHash)) {
    state.view = cleanHash;
  }

  return state;
}

export function buildShareableUrl(
  state: ShareableState,
  originUrl?: string
): string {
  const params = new URLSearchParams();
  if (state.origin && IATA_RE.test(state.origin)) params.set("origin", state.origin);
  if (state.destination && IATA_RE.test(state.destination)) params.set("dest", state.destination);
  if (state.date && DATE_RE.test(state.date)) params.set("date", state.date);
  if (state.view && VALID_SECTIONS.has(state.view)) params.set("view", state.view);
  if (state.compare && state.compare.length > 0) {
    const encoded = encodeCompareParam(state.compare);
    if (encoded) params.set("compare", encoded);
  }

  const base = getBasePath();
  const path = base ? `${base}/` : "/";
  const query = params.toString();
  const hash = state.view ? `#${state.view}` : "";
  const relative = `${path}${query ? `?${query}` : ""}${hash}`;

  if (originUrl) {
    return `${originUrl.replace(/\/+$/, "")}${relative}`;
  }
  if (typeof window !== "undefined") {
    return `${window.location.origin}${relative}`;
  }
  return relative;
}
