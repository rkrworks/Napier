"use client";

import { useId, useState } from "react";
import { Check, Download, FileSpreadsheet, FileText, Upload, X } from "lucide-react";
import type { WatchedRouteRow } from "@/lib/supabase/database.types";
import {
  exportWatchedRoutesToCsv,
  exportWatchedRoutesToJson,
  parseAndValidateImport,
  type ImportableRoute,
  type ImportPreviewSummary,
} from "@/lib/exportImport";
import { inr } from "@/lib/format";

interface ImportExportModalProps {
  open: boolean;
  onClose: () => void;
  existingRoutes: WatchedRouteRow[];
  onConfirmImport: (routes: ImportableRoute[]) => Promise<void>;
}

export default function ImportExportModal({
  open,
  onClose,
  existingRoutes,
  onConfirmImport,
}: ImportExportModalProps) {
  const [format, setFormat] = useState<"csv" | "json">("csv");
  const [rawText, setRawText] = useState("");
  const [preview, setPreview] = useState<ImportPreviewSummary | null>(null);
  const [importing, setImporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const fileInputId = useId();
  const textAreaId = useId();

  if (!open) return null;

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const detectedFormat = file.name.toLowerCase().endsWith(".json") ? "json" : "csv";
    setFormat(detectedFormat);
    const text = await file.text();
    setRawText(text);
    setPreview(parseAndValidateImport(text, detectedFormat, existingRoutes));
    setStatusMsg(null);
  };

  const handleValidatePreview = () => {
    setPreview(parseAndValidateImport(rawText, format, existingRoutes));
    setStatusMsg(null);
  };

  const handleConfirm = async () => {
    if (!preview) return;
    const validNew = preview.rows
      .filter((r) => r.status === "new" && r.parsed !== null)
      .map((r) => r.parsed!);
    if (validNew.length === 0) return;
    setImporting(true);
    try {
      await onConfirmImport(validNew);
      setStatusMsg(`Imported ${validNew.length} route(s).`);
      setRawText("");
      setPreview(null);
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-export-title"
        className="surface-card w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3" style={{ borderBottom: "1px solid var(--border)" }}>
          <div>
            <h3 id="import-export-title" className="type-20 font-bold" style={{ color: "var(--text-primary)" }}>
              Export &amp; Import Watchlist
            </h3>
            <p className="type-14" style={{ color: "var(--text-muted)" }}>
              Download CSV/JSON or validate and preview routes before importing
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close import and export modal" className="interactive-icon-btn">
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Export Controls */}
        <div className="surface-raised p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="type-14 font-semibold" style={{ color: "var(--text-primary)" }}>
              Export Current Watchlist ({existingRoutes.length})
            </p>
            <p className="type-12" style={{ color: "var(--text-muted)" }}>
              Includes origin, destination, departure date, target price, and notes
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={existingRoutes.length === 0}
              onClick={() =>
                downloadFile(
                  exportWatchedRoutesToCsv(existingRoutes),
                  "napier-watchlist.csv",
                  "text/csv;charset=utf-8"
                )
              }
              className="secondary-action-btn px-3"
            >
              <FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              disabled={existingRoutes.length === 0}
              onClick={() =>
                downloadFile(
                  exportWatchedRoutesToJson(existingRoutes),
                  "napier-watchlist.json",
                  "application/json"
                )
              }
              className="secondary-action-btn px-3"
            >
              <FileText className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Export JSON</span>
            </button>
          </div>
        </div>

        {/* Import Section */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-pressed={format === "csv"}
                onClick={() => setFormat("csv")}
                className="secondary-action-btn px-3"
                style={{
                  borderColor: format === "csv" ? "var(--accent)" : "var(--border)",
                  color: format === "csv" ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                CSV Input
              </button>
              <button
                type="button"
                aria-pressed={format === "json"}
                onClick={() => setFormat("json")}
                className="secondary-action-btn px-3"
                style={{
                  borderColor: format === "json" ? "var(--accent)" : "var(--border)",
                  color: format === "json" ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                JSON Input
              </button>
            </div>

            <label htmlFor={fileInputId} className="secondary-action-btn px-3 cursor-pointer">
              <Upload className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Choose File</span>
              <input
                id={fileInputId}
                type="file"
                accept=".csv,.json,text/csv,application/json"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>

          <div>
            <label htmlFor={textAreaId} className="block type-12 font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
              Paste {format.toUpperCase()} data
            </label>
            <textarea
              id={textAreaId}
              rows={5}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                format === "csv"
                  ? "origin,destination,departure_date,target_price,notes,alert_enabled\nDEL,BOM,2027-01-15,4500,Morning flight,true"
                  : '[{"origin":"DEL","destination":"BOM","departure_date":"2027-01-15","target_price":4500,"notes":"Morning flight"}]'
              }
              className="napier-input font-mono-data min-h-[110px] py-2"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={!rawText.trim()}
              onClick={handleValidatePreview}
              className="secondary-action-btn"
            >
              <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Validate &amp; Preview Diff</span>
            </button>
          </div>
        </div>

        {/* Preview Summary & Table */}
        {preview ? (
          <div className="space-y-3 pt-2" style={{ borderTop: "1px solid var(--border)" }}>
            <div className="flex flex-wrap items-center gap-3 type-12 font-semibold">
              <span style={{ color: "var(--success)" }}>New: {preview.validNewCount}</span>
              <span style={{ color: "var(--warning)" }}>Duplicate: {preview.duplicateCount}</span>
              <span style={{ color: "var(--danger)" }}>Invalid: {preview.invalidCount}</span>
            </div>

            <div className="max-h-56 overflow-y-auto rounded-lg" style={{ border: "1px solid var(--border)" }}>
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr style={{ backgroundColor: "var(--surface-raised)", borderBottom: "1px solid var(--border)" }}>
                    <th className="p-2.5 type-12 font-semibold">Row</th>
                    <th className="p-2.5 type-12 font-semibold">Status</th>
                    <th className="p-2.5 type-12 font-semibold">Route &amp; Target</th>
                    <th className="p-2.5 type-12 font-semibold">Notes / Errors</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row) => (
                    <tr key={row.rowNumber} style={{ borderBottom: "1px solid var(--border)" }}>
                      <td className="p-2.5 font-mono-data type-12">#{row.rowNumber}</td>
                      <td className="p-2.5 type-12 font-semibold">
                        <span
                          style={{
                            color:
                              row.status === "new"
                                ? "var(--success)"
                                : row.status === "duplicate"
                                ? "var(--warning)"
                                : "var(--danger)",
                          }}
                        >
                          {row.status.toUpperCase()}
                        </span>
                      </td>
                      <td className="p-2.5 font-mono-data type-12">
                        {row.parsed
                          ? `${row.parsed.origin}-${row.parsed.destination} (${row.parsed.departure_date}) ${
                              row.parsed.target_price ? inr(row.parsed.target_price) : ""
                            }`
                          : "—"}
                      </td>
                      <td className="p-2.5 type-12" style={{ color: row.errors.length > 0 ? "var(--danger)" : "var(--text-muted)" }}>
                        {row.errors.length > 0 ? row.errors.join("; ") : row.parsed?.notes || "Ready to import"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={importing || preview.validNewCount === 0}
                onClick={handleConfirm}
                className="primary-action-btn"
              >
                <Check className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {importing
                    ? "Importing..."
                    : `Confirm Import (${preview.validNewCount} new route${preview.validNewCount === 1 ? "" : "s"})`}
                </span>
              </button>
            </div>
          </div>
        ) : null}

        {statusMsg ? (
          <p className="type-14 font-medium" style={{ color: "var(--accent)" }} role="status">
            {statusMsg}
          </p>
        ) : null}
      </div>
    </div>
  );
}
