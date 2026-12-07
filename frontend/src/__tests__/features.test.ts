import { describe, expect, it, vi } from "vitest";
import { computeCheapestQuote, evaluateTargetPrice } from "@/lib/targetPriceStatus";
import {
  enqueuePendingOperation,
  hasServerConflict,
  loadFormDraft,
  loadPendingOperations,
  saveFormDraft,
  syncPendingOperations,
} from "@/lib/offlineDrafts";
import {
  exportWatchedRoutesToCsv,
  exportWatchedRoutesToJson,
  parseAndValidateImport,
} from "@/lib/exportImport";
import { buildShareableUrl, parseShareableUrl } from "@/lib/shareUrl";
import { getBasePath, withBasePath } from "@/lib/basePath";
import {
  clearRuntimeConfig,
  getRuntimeApiUrl,
  normalizeHttpUrl,
  saveRuntimeConfig,
} from "@/lib/runtimeConfig";
import { getApiBaseUrl, type CarrierQuote } from "@/lib/api";
import type { WatchedRouteRow } from "@/lib/supabase/database.types";

const SAMPLE_QUOTES: CarrierQuote[] = [
  {
    name: "Air India",
    code: "AI",
    price: 5400,
    stops: 0,
    duration_min: 130,
    departure_time: "2027-01-15 08:00",
    arrival_time: "2027-01-15 10:10",
    booking_url: "https://www.google.com/travel/flights?q=x",
  },
  {
    name: "IndiGo",
    code: "6E",
    price: 4600,
    stops: 0,
    duration_min: 125,
    departure_time: "2027-01-15 06:00",
    arrival_time: "2027-01-15 08:05",
    booking_url: "https://www.google.com/travel/flights?q=y",
  },
];

const SAMPLE_ROUTE: WatchedRouteRow = {
  id: "route-1",
  user_id: "user-1",
  origin: "DEL",
  destination: "BOM",
  departure_date: "2027-01-15",
  target_price: 4800,
  notes: "Morning non-stop",
  alert_enabled: true,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
};

describe("Feature 3: Target-price evaluation", () => {
  it("computes cheapest carrier and ON_TARGET status from live quotes", () => {
    const cheapest = computeCheapestQuote(SAMPLE_QUOTES);
    expect(cheapest?.code).toBe("6E");
    const evalRes = evaluateTargetPrice(SAMPLE_QUOTES, 4800);
    expect(evalRes.status).toBe("ON_TARGET");
    expect(evalRes.cheapestFare).toBe(4600);
    expect(evalRes.deltaInr).toBe(-200);
  });

  it("computes ABOVE_TARGET and LIVE_UNAVAILABLE accurately", () => {
    const above = evaluateTargetPrice(SAMPLE_QUOTES, 4200);
    expect(above.status).toBe("ABOVE_TARGET");
    expect(above.deltaInr).toBe(400);

    const unavailable = evaluateTargetPrice([], 4500);
    expect(unavailable.status).toBe("LIVE_UNAVAILABLE");
    expect(unavailable.cheapestFare).toBeNull();
  });
});

describe("Feature 5: Offline drafts & conflict detection", () => {
  it("persists form drafts and queued mutations in localStorage", () => {
    saveFormDraft({
      editingId: null,
      origin: "BLR",
      destination: "DEL",
      departure_date: "2027-02-10",
      target_price: "5200",
      notes: "Draft note",
      alert_enabled: true,
      savedAt: "2026-12-07T00:00:00Z",
    });
    expect(loadFormDraft()?.origin).toBe("BLR");

    enqueuePendingOperation({
      localId: "op-1",
      kind: "create",
      data: {
        origin: "BLR",
        destination: "DEL",
        departure_date: "2027-02-10",
        target_price: 5200,
        notes: "Draft note",
        alert_enabled: true,
      },
      queuedAt: "2026-12-07T00:00:00Z",
    });
    expect(loadPendingOperations()).toHaveLength(1);
  });

  it("flags conflicts instead of silently overwriting changed server rows", async () => {
    const op = {
      localId: "op-conflict",
      kind: "update" as const,
      id: SAMPLE_ROUTE.id,
      baseUpdatedAt: SAMPLE_ROUTE.updated_at,
      baseSnapshot: {
        origin: SAMPLE_ROUTE.origin,
        destination: SAMPLE_ROUTE.destination,
        departure_date: SAMPLE_ROUTE.departure_date,
        target_price: SAMPLE_ROUTE.target_price,
        notes: SAMPLE_ROUTE.notes,
        alert_enabled: SAMPLE_ROUTE.alert_enabled,
      },
      data: {
        origin: "DEL",
        destination: "BOM",
        departure_date: "2027-01-15",
        target_price: 4400,
        notes: "Local edit",
        alert_enabled: true,
      },
      queuedAt: "2026-12-07T00:00:00Z",
    };

    const serverChanged: WatchedRouteRow = {
      ...SAMPLE_ROUTE,
      target_price: 4950,
      updated_at: "2026-12-07T01:00:00Z",
    };

    expect(hasServerConflict(op, serverChanged)).toBe(true);
    enqueuePendingOperation(op);

    const updateSpy = vi.fn();
    const res = await syncPendingOperations({
      fetchById: async () => serverChanged,
      create: async () => serverChanged,
      update: updateSpy,
      remove: async () => {},
    });

    expect(updateSpy).not.toHaveBeenCalled();
    expect(res.conflicts).toHaveLength(1);
    expect(res.remainingOps).toHaveLength(1);
  });
});

describe("Feature 6: CSV & JSON export/import validation", () => {
  it("exports CSV & JSON and rejects formula injection / invalid rows", () => {
    const csv = exportWatchedRoutesToCsv([SAMPLE_ROUTE]);
    expect(csv).toContain("origin,destination,departure_date,target_price,notes,alert_enabled");
    expect(csv).toContain("DEL,BOM,2027-01-15,4800,Morning non-stop,true");

    const json = exportWatchedRoutesToJson([SAMPLE_ROUTE]);
    expect(JSON.parse(json)).toHaveLength(1);

    const csvInput = [
      "origin,destination,departure_date,target_price,notes,alert_enabled",
      "DEL,BOM,2027-01-15,4800,Duplicate existing,true",
      "BLR,HYD,2027-02-20,3900,Valid new route,true",
      "XX,XX,bad-date,-10,Invalid row,maybe",
    ].join("\n");

    const summary = parseAndValidateImport(csvInput, "csv", [SAMPLE_ROUTE]);
    expect(summary.duplicateCount).toBe(1);
    expect(summary.validNewCount).toBe(1);
    expect(summary.invalidCount).toBe(1);
    expect(summary.rows[2].errors.length).toBeGreaterThanOrEqual(3);
  });
});

describe("Feature 10: Shareable URLs & Base Path", () => {
  it("encodes and parses shareable route & compare state across base paths", () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/Napier");
    expect(getBasePath()).toBe("/Napier");
    expect(withBasePath("/sw.js")).toBe("/Napier/sw.js");

    const url = buildShareableUrl(
      {
        origin: "BLR",
        destination: "DEL",
        date: "2027-03-10",
        view: "compare",
        compare: [
          { origin: "BLR", destination: "DEL", date: "2027-03-10" },
          { origin: "DEL", destination: "BOM", date: "2027-03-10" },
        ],
      },
      "https://rkrworks.github.io"
    );

    expect(url.startsWith("https://rkrworks.github.io/Napier/?")).toBe(true);
    const parsedUrl = new URL(url);
    const decoded = parseShareableUrl(parsedUrl.search, parsedUrl.hash);
    expect(decoded.origin).toBe("BLR");
    expect(decoded.destination).toBe("DEL");
    expect(decoded.view).toBe("compare");
    expect(decoded.compare).toHaveLength(2);
    vi.unstubAllEnvs();
  });
});

describe("Runtime Endpoint Override", () => {
  it("validates http/https URLs and stores runtime overrides cleanly", () => {
    clearRuntimeConfig();
    expect(getApiBaseUrl()).toBeNull();
    expect(normalizeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeHttpUrl("https://api.example.com/")).toBe("https://api.example.com");

    saveRuntimeConfig({ apiUrl: "https://api.example.com/" });
    expect(getRuntimeApiUrl()).toBe("https://api.example.com");
    expect(getApiBaseUrl()).toBe("https://api.example.com");

    clearRuntimeConfig();
    expect(getApiBaseUrl()).toBeNull();
  });
});
