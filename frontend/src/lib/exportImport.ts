import type { WatchedRouteRow } from "./supabase/database.types";

export interface ImportableRoute {
  origin: string;
  destination: string;
  departure_date: string;
  target_price: number | null;
  notes: string;
  alert_enabled: boolean;
}

export interface ImportRowResult {
  rowNumber: number;
  raw: Record<string, unknown>;
  parsed: ImportableRoute | null;
  errors: string[];
  status: "new" | "duplicate" | "invalid";
}

export interface ImportPreviewSummary {
  rows: ImportRowResult[];
  validNewCount: number;
  duplicateCount: number;
  invalidCount: number;
}

const IATA_RE = /^[A-Z]{3}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === value;
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

export function exportWatchedRoutesToCsv(routes: WatchedRouteRow[]): string {
  const headers = ["origin", "destination", "departure_date", "target_price", "notes", "alert_enabled"];
  const lines = [
    headers.join(","),
    ...routes.map((r) =>
      [
        escapeCsvCell(r.origin),
        escapeCsvCell(r.destination),
        escapeCsvCell(r.departure_date),
        escapeCsvCell(r.target_price),
        escapeCsvCell(r.notes),
        escapeCsvCell(r.alert_enabled),
      ].join(",")
    ),
  ];
  return lines.join("\n");
}

export function exportWatchedRoutesToJson(routes: WatchedRouteRow[]): string {
  const clean = routes.map((r) => ({
    origin: r.origin,
    destination: r.destination,
    departure_date: r.departure_date,
    target_price: r.target_price,
    notes: r.notes,
    alert_enabled: r.alert_enabled,
  }));
  return JSON.stringify(clean, null, 2);
}

function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(current);
      current = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(current);
      rows.push(row);
      row = [];
      current = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      row.push(current);
      rows.push(row);
      row = [];
      current = "";
    } else {
      current += ch;
    }
  }
  row.push(current);
  if (row.some((cell) => cell.trim() !== "")) {
    rows.push(row);
  }
  return rows;
}

function parseBool(val: unknown): { value: boolean; valid: boolean } {
  if (val === undefined || val === null || val === "") return { value: true, valid: true };
  if (typeof val === "boolean") return { value: val, valid: true };
  const s = String(val).trim().toLowerCase();
  if (s === "true" || s === "1" || s === "yes") return { value: true, valid: true };
  if (s === "false" || s === "0" || s === "no") return { value: false, valid: true };
  return { value: true, valid: false };
}

function validateImportObject(
  obj: Record<string, unknown>,
  rowNumber: number,
  existingKeys: Set<string>,
  seenImportKeys: Set<string>
): ImportRowResult {
  const errors: string[] = [];
  const origin = String(obj.origin ?? "").trim().toUpperCase();
  const destination = String(obj.destination ?? "").trim().toUpperCase();
  const departureDate = String(obj.departure_date ?? "").trim();
  const notes = String(obj.notes ?? "").trim();

  if (!IATA_RE.test(origin)) {
    errors.push("origin must be a 3-letter IATA code");
  }
  if (!IATA_RE.test(destination)) {
    errors.push("destination must be a 3-letter IATA code");
  }
  if (origin && destination && origin === destination) {
    errors.push("origin and destination must differ");
  }
  if (!isValidIsoDate(departureDate)) {
    errors.push("departure_date must be a valid YYYY-MM-DD date");
  }

  let targetPrice: number | null = null;
  const rawPrice = obj.target_price;
  if (rawPrice !== undefined && rawPrice !== null && String(rawPrice).trim() !== "") {
    const num = Number(rawPrice);
    if (!Number.isFinite(num) || num <= 0 || !Number.isInteger(num)) {
      errors.push("target_price must be a positive whole number");
    } else {
      targetPrice = num;
    }
  }

  const boolRes = parseBool(obj.alert_enabled);
  if (!boolRes.valid) {
    errors.push("alert_enabled must be true or false");
  }

  if (errors.length > 0) {
    return { rowNumber, raw: obj, parsed: null, errors, status: "invalid" };
  }

  const key = `${origin}-${destination}:${departureDate}`;
  const isDuplicate = existingKeys.has(key) || seenImportKeys.has(key);
  seenImportKeys.add(key);

  return {
    rowNumber,
    raw: obj,
    parsed: {
      origin,
      destination,
      departure_date: departureDate,
      target_price: targetPrice,
      notes,
      alert_enabled: boolRes.value,
    },
    errors: [],
    status: isDuplicate ? "duplicate" : "new",
  };
}

export function parseAndValidateImport(
  content: string,
  format: "csv" | "json",
  existingRoutes: Pick<WatchedRouteRow, "origin" | "destination" | "departure_date">[]
): ImportPreviewSummary {
  const existingKeys = new Set(
    existingRoutes.map((r) => `${r.origin.toUpperCase()}-${r.destination.toUpperCase()}:${r.departure_date}`)
  );
  const seenKeys = new Set<string>();
  const rawRecords: { rowNumber: number; record: Record<string, unknown> }[] = [];

  if (format === "json") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      return {
        rows: [
          {
            rowNumber: 1,
            raw: {},
            parsed: null,
            errors: ["Invalid JSON syntax"],
            status: "invalid",
          },
        ],
        validNewCount: 0,
        duplicateCount: 0,
        invalidCount: 1,
      };
    }

    if (!Array.isArray(parsed)) {
      return {
        rows: [
          {
            rowNumber: 1,
            raw: {},
            parsed: null,
            errors: ["JSON root must be an array of route objects"],
            status: "invalid",
          },
        ],
        validNewCount: 0,
        duplicateCount: 0,
        invalidCount: 1,
      };
    }

    parsed.forEach((item, idx) => {
      if (item && typeof item === "object" && !Array.isArray(item)) {
        rawRecords.push({ rowNumber: idx + 1, record: item as Record<string, unknown> });
      } else {
        rawRecords.push({
          rowNumber: idx + 1,
          record: { __invalid_item: true },
        });
      }
    });
  } else {
    const table = parseCsvLines(content.trim());
    if (table.length < 2) {
      return {
        rows: [
          {
            rowNumber: 1,
            raw: {},
            parsed: null,
            errors: ["CSV must include a header row and at least one data row"],
            status: "invalid",
          },
        ],
        validNewCount: 0,
        duplicateCount: 0,
        invalidCount: 1,
      };
    }

    const headers = table[0].map((h) => h.trim().toLowerCase());
    if (!headers.includes("origin") || !headers.includes("destination") || !headers.includes("departure_date")) {
      return {
        rows: [
          {
            rowNumber: 1,
            raw: {},
            parsed: null,
            errors: ["CSV header must contain origin, destination, and departure_date columns"],
            status: "invalid",
          },
        ],
        validNewCount: 0,
        duplicateCount: 0,
        invalidCount: 1,
      };
    }

    for (let i = 1; i < table.length; i += 1) {
      const cells = table[i];
      const obj: Record<string, unknown> = {};
      headers.forEach((h, colIdx) => {
        obj[h] = cells[colIdx] ?? "";
      });
      rawRecords.push({ rowNumber: i + 1, record: obj });
    }
  }

  const rows = rawRecords.map(({ rowNumber, record }) =>
    validateImportObject(record, rowNumber, existingKeys, seenKeys)
  );

  return {
    rows,
    validNewCount: rows.filter((r) => r.status === "new").length,
    duplicateCount: rows.filter((r) => r.status === "duplicate").length,
    invalidCount: rows.filter((r) => r.status === "invalid").length,
  };
}
