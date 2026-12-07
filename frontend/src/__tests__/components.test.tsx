import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import RouteSearch from "@/components/RouteSearch";
import TelemetryOverview from "@/components/TelemetryOverview";
import CarrierCards from "@/components/CarrierCards";
import ForecastPanel from "@/components/ForecastPanel";
import HistoricTrends from "@/components/HistoricTrends";
import AssistantDrawer from "@/components/AssistantDrawer";
import Watchlist from "@/components/Watchlist";
import ActivityPanel from "@/components/ActivityPanel";
import CorridorCompare from "@/components/CorridorCompare";
import CommandPalette from "@/components/CommandPalette";
import ImportExportModal from "@/components/ImportExportModal";
import ConnectionSettingsModal from "@/components/ConnectionSettingsModal";
import { subscribeToUserTelemetry } from "@/lib/supabase/realtime";
import { clearRuntimeConfig, getRuntimeApiUrl } from "@/lib/runtimeConfig";
import type { MLPrediction } from "@/lib/api";
import type { ActivityLogRow, WatchedRouteRow } from "@/lib/supabase/database.types";

const MOCK_PREDICTION: MLPrediction = {
  origin: "DEL",
  destination: "BOM",
  route_code: "DEL-BOM",
  base_fare: 4500,
  predicted_price_1h: 4509,
  predicted_price_24h: 4950,
  predicted_price_7d: 5328,
  confidence_corridors: {
    "1h": { lower: 4300, upper: 4712 },
    "24h": { lower: 4554, upper: 5346 },
    "7d": { lower: 4688, upper: 5967 },
  },
  holiday_impact_factor: "+18.4%",
  holiday_impact_pct: 18.4,
  festival_name: "Diwali",
  recommendation: "GREAT TIME TO BOOK",
  advice_text: "Prices projected to rise on festival demand.",
  status_badge: "SURGE_WARNING",
  generated_at: "2026-12-07T00:00:00Z",
  departure_date: "2027-10-29",
  google_flights_url: "https://www.google.com/travel/flights?q=del+bom",
  fetched_at: "2026-12-07T00:00:00Z",
  live_carrier_quotes: [
    {
      name: "Air India",
      code: "AI",
      price: 5200,
      stops: 0,
      duration_min: 135,
      departure_time: "2027-10-29 09:00",
      arrival_time: "2027-10-29 11:15",
      booking_url: "https://www.google.com/travel/flights?q=ai",
    },
    {
      name: "Akasa Air",
      code: "QP",
      price: 4500,
      stops: 0,
      duration_min: 125,
      departure_time: "2027-10-29 06:30",
      arrival_time: "2027-10-29 08:35",
      booking_url: "https://www.google.com/travel/flights?q=qp",
    },
  ],
};

const MOCK_WATCHED: WatchedRouteRow = {
  id: "w-1",
  user_id: "u-1",
  origin: "DEL",
  destination: "BOM",
  departure_date: "2027-10-29",
  target_price: 4800,
  notes: "Diwali corridor",
  alert_enabled: true,
  created_at: "2026-12-07T00:00:00Z",
  updated_at: "2026-12-07T00:00:00Z",
};

const MOCK_ACTIVITY: ActivityLogRow = {
  id: "act-1",
  item_id: "w-1",
  actor_id: "u-12345678-abcd",
  action: "UPDATE",
  changes: {
    target_price: { from: 5000, to: 4800 },
  },
  created_at: "2026-12-07T01:00:00Z",
};

describe("Rebuilt Core Views & Accessibility", () => {
  it("RouteSearch uses ARIA combobox and shows inline validation for identical airports", () => {
    const onSearch = vi.fn();
    render(
      <RouteSearch
        origin="DEL"
        destination="DEL"
        departureDate="2027-10-29"
        onSearch={onSearch}
      />
    );

    const comboboxes = screen.getAllByRole("combobox");
    expect(comboboxes).toHaveLength(2);
    expect(comboboxes[0]).toHaveAttribute("aria-autocomplete", "list");

    fireEvent.click(screen.getByRole("button", { name: /search fares/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/must differ/i);
    expect(onSearch).not.toHaveBeenCalled();
  });

  it("TelemetryOverview never renders synthetic fallback fares and supports retry", () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <TelemetryOverview
        routeCode="DEL-BOM"
        departureDate="2027-10-29"
        prediction={null}
        loading={false}
        error="Backend unreachable"
        onRetry={onRetry}
      />
    );

    expect(screen.queryByText("₹4,890")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /retry telemetry fetch/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <TelemetryOverview
        routeCode="DEL-BOM"
        departureDate="2027-10-29"
        prediction={MOCK_PREDICTION}
        loading={false}
        error={null}
        onRetry={onRetry}
      />
    );
    expect(screen.getByText("₹4,500")).toBeInTheDocument();
    expect(screen.getByText(/Akasa Air \(QP\)/)).toBeInTheDocument();
  });

  it("CarrierCards highlights computed cheapest carrier dynamically", () => {
    render(
      <CarrierCards
        quotes={MOCK_PREDICTION.live_carrier_quotes}
        fetchedAt={MOCK_PREDICTION.fetched_at}
        routeCode="DEL-BOM"
        loading={false}
        error={null}
        onRetry={vi.fn()}
      />
    );

    expect(screen.getByText("Akasa Air")).toBeInTheDocument();
    expect(screen.getByText("Cheapest")).toBeInTheDocument();
  });

  it("ForecastPanel renders backend horizons without fabricated multipliers", () => {
    render(
      <ForecastPanel
        prediction={MOCK_PREDICTION}
        loading={false}
        error={null}
        onRetry={vi.fn()}
      />
    );
    expect(screen.getByText(/Diwali \(\+18.4%\)/)).toBeInTheDocument();
    expect(screen.getByText("₹5,328")).toBeInTheDocument();
  });

  it("AssistantDrawer renders Markdown safely without raw ### or ** markers", () => {
    render(
      <AssistantDrawer
        open={true}
        onClose={vi.fn()}
        origin="DEL"
        destination="BOM"
        departureDate="2027-10-29"
      />
    );
    expect(screen.getByText("DEL-BOM")).toBeInTheDocument();
    expect(screen.queryByText(/\*\*DEL-BOM\*\*/)).not.toBeInTheDocument();
  });
});

describe("10 Features Component & Integration Coverage", () => {
  it("Feature 1: CommandPalette searches and invokes selection via keyboard", () => {
    const onSelectRoute = vi.fn();
    const onClose = vi.fn();
    render(
      <CommandPalette
        open={true}
        onClose={onClose}
        watchedRoutes={[MOCK_WATCHED]}
        onNavigate={vi.fn()}
        onSelectRoute={onSelectRoute}
        onToggleTheme={vi.fn()}
        onOpenAssistant={vi.fn()}
        onOpenImportExport={vi.fn()}
      />
    );

    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "Diwali" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelectRoute).toHaveBeenCalledWith("DEL", "BOM", "2027-10-29");
    expect(onClose).toHaveBeenCalled();
  });

  it("Feature 2, 3, 5: Watchlist shows target-price status, inline validation, and unconfigured state", async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    render(
      <Watchlist
        routes={[MOCK_WATCHED]}
        loading={false}
        error={null}
        supabaseConfigured={false}
        isOnline={false}
        pendingOps={[]}
        syncing={false}
        selectedActivityItemId={null}
        liveQuotesByRouteKey={{ "DEL-BOM:2027-10-29": MOCK_PREDICTION }}
        onRetryLoad={vi.fn()}
        onCreateRoute={onCreate}
        onUpdateRoute={vi.fn()}
        onDeleteRoute={vi.fn()}
        onSyncPending={vi.fn()}
        onSelectActivityItem={vi.fn()}
        onInspectLiveRoute={vi.fn()}
        onOpenImportExport={vi.fn()}
      />
    );

    expect(screen.getByText(/₹300 below target/i)).toBeInTheDocument();
    expect(screen.getByText(/Offline mode/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Origin"), { target: { value: "BLR" } });
    fireEvent.change(screen.getByLabelText("Destination"), { target: { value: "BLR" } });
    fireEvent.click(screen.getByRole("button", { name: /watch/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/must differ/i);
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("Feature 4: Realtime reports UNCONFIGURED cleanly when Supabase env is missing", () => {
    const statuses: string[] = [];
    const unsub = subscribeToUserTelemetry({
      userId: "u-1",
      onStatusChange: (s) => statuses.push(s),
    });
    expect(statuses).toEqual(["UNCONFIGURED"]);
    unsub();
  });

  it("Feature 6: ImportExportModal validates JSON, previews diff, and confirms", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(
      <ImportExportModal
        open={true}
        onClose={vi.fn()}
        existingRoutes={[MOCK_WATCHED]}
        onConfirmImport={onConfirm}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /json input/i }));
    fireEvent.change(screen.getByLabelText(/paste json data/i), {
      target: {
        value: JSON.stringify([
          { origin: "BLR", destination: "DEL", departure_date: "2027-03-01", target_price: 5100 },
        ]),
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /validate & preview diff/i }));
    expect(screen.getByText("New: 1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /confirm import \(1 new route\)/i }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
  });

  it("Feature 7: ActivityPanel renders trigger-verified field diffs", () => {
    render(
      <ActivityPanel
        selectedRouteLabel="DEL-BOM (2027-10-29)"
        logs={[MOCK_ACTIVITY]}
        loading={false}
        error={null}
        supabaseConfigured={true}
        onRetry={vi.fn()}
      />
    );
    expect(screen.getByText("UPDATE")).toBeInTheDocument();
    expect(screen.getByText("5000")).toBeInTheDocument();
    expect(screen.getByText("4800")).toBeInTheDocument();
  });

  it("Feature 8: CorridorCompare handles unconfigured backend gracefully", async () => {
    render(
      <CorridorCompare
        corridors={[
          { origin: "DEL", destination: "BOM", date: "2027-10-29" },
          { origin: "BLR", destination: "DEL", date: "2027-10-29" },
        ]}
        onChangeCorridors={vi.fn()}
      />
    );
    expect(await screen.findByText("DEL-BOM unavailable")).toBeInTheDocument();
  });

  it("Feature 9: HistoricTrends switches to Lead-Time Curve mode and handles unconfigured state", async () => {
    render(<HistoricTrends route="DEL-BOM" />);
    expect(await screen.findByText("Archive query failed")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /lead-time curve/i }));
    expect(screen.getByRole("button", { name: /lead-time curve/i })).toHaveAttribute("aria-pressed", "true");
  });

  it("ConnectionSettingsModal saves runtime backend override cleanly", () => {
    clearRuntimeConfig();
    const onApplied = vi.fn();
    const onClose = vi.fn();
    render(
      <ConnectionSettingsModal open={true} onClose={onClose} onApplied={onApplied} />
    );

    const apiInput = screen.getByLabelText(/fastapi backend url/i);
    fireEvent.change(apiInput, { target: { value: "https://custom-api.example.com/" } });
    fireEvent.click(screen.getByRole("button", { name: /save & reconnect/i }));

    expect(getRuntimeApiUrl()).toBe("https://custom-api.example.com");
    expect(onApplied).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    clearRuntimeConfig();
  });
});
