/**
 * Checks that the history chart uses files read, not the scan percent.
 * The chart library is replaced so the series name is visible text.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReportHistory } from "./ReportHistory.jsx";

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  LineChart: ({ children }) => <div>{children}</div>,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  Line: ({ dataKey, name }) => <p>{`${dataKey}:${name}`}</p>,
}));

describe("ReportHistory", () => {
  it("plots files read instead of the completion percent", () => {
    render(
      <ReportHistory
        branch="main"
        grade="B"
        scans={[{ id: "s1", startedAt: "2026-12-15T15:00:00Z", status: "COMPLETED", filesRead: 4, percent: 90 }]}
      />,
    );
    expect(screen.getByText("filesRead:Archivos leídos")).toBeInTheDocument();
    expect(screen.queryByText(/percent/)).not.toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "4" })).toBeInTheDocument();
  });
});
